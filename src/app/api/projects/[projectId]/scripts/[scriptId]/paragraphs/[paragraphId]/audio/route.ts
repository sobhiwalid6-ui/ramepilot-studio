import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAISettings } from "@/lib/ai/settings";
import { createManusAudioTask, MANUS_NARRATOR_PROMPT } from "@/lib/ai/manus-audio";

type Context = { params: Promise<{ projectId: string; scriptId: string; paragraphId: string }> };

export async function POST(_req: Request, { params }: Context) {
  const { projectId, scriptId, paragraphId } = await params;
  const aiSettings = await getAISettings();
  const apiKey = aiSettings.audioProvider === "hakim" ? process.env.HAKIM_API_KEY : undefined;
  try {
    const paragraph = await prisma.scriptParagraph.findFirst({
      where: { id: paragraphId, scriptId, script: { projectId } },
      include: { script: { include: { project: true } } },
    });
    if (!paragraph) return NextResponse.json({ error: "الفقرة غير موجودة." }, { status: 404 });
    if (aiSettings.audioProvider === "manus" && paragraph.status?.startsWith("manus_pending:")) {
      const existingTaskId = paragraph.status.slice("manus_pending:".length);
      return NextResponse.json({ ok: true, pending: true, provider: "manus", taskId: existingTaskId, taskUrl: "https://manus.im/app/" + existingTaskId, resumed: true });
    }
    const input = paragraph.text.trim();
    if (!input) return NextResponse.json({ error: "الفقرة خاوية." }, { status: 400 });
    if (input.length > 5000) return NextResponse.json({ error: "هاد الفقرة طويلة بزاف للتجربة. قسمها لفقرات أقل من 5000 حرف." }, { status: 400 });
    const project = paragraph.script.project;
    if (aiSettings.audioProvider === "manus") {
      const task = await createManusAudioTask(input, project.narratorVoiceProfile || MANUS_NARRATOR_PROMPT);
      await prisma.scriptParagraph.update({ where: { id: paragraphId }, data: { status: "manus_pending:" + task.taskId } });
      return NextResponse.json({ ok: true, pending: true, provider: "manus", ...task });
    }
    if (!apiKey) return NextResponse.json({ error: "خاصك تضيف HAKIM_API_KEY فـ Vercel Environment Variables." }, { status: 503 });
    const voiceMode = project.voiceMode || "single";
    let voice = project.narratorVoiceId;
    let voicePrompt = project.narratorVoiceProfile || "";
    let voiceLabel = "الراوي";
    if (voiceMode === "per_character" && paragraph.characterId) {
      const character = await prisma.character.findFirst({ where: { id: paragraph.characterId, projectId } });
      if (!character) return NextResponse.json({ error: "الشخصية المرتبطة بالفقرة غير موجودة." }, { status: 400 });
      if (!character.voiceId) return NextResponse.json({ error: "خاصك تختار صوت الشخصية «" + character.name + "» من استوديو الصوت قبل التوليد." }, { status: 400 });
      voice = character.voiceId;
      voicePrompt = character.voiceProfile || "";
      voiceLabel = character.name;
    }
    if (!voice) return NextResponse.json({ error: "اختار صوت الراوي من استوديو الصوت وحفظو أولاً." }, { status: 400 });

    const model = aiSettings.audioModel;
    const payload: Record<string, string> = { model, voice, input, response_format: "mp3" };
    if (model === "hakim-v3" && voicePrompt) payload.voice_prompt = voicePrompt;
    const response = await fetch("https://api.tryhakim.ai/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json", Accept: "audio/mpeg, application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
    if (!response.ok) {
      const raw = await response.text();
      let message = raw;
      try { const parsed = JSON.parse(raw); message = parsed?.error?.message || parsed?.message || raw; } catch {}
      return NextResponse.json({ error: "Hakim رفض توليد الصوت (" + response.status + "): " + message.slice(0, 500) }, { status: 502 });
    }
    const contentType = response.headers.get("content-type") || "audio/mpeg";
    if (!contentType.includes("audio") && !contentType.includes("octet-stream")) return NextResponse.json({ error: "Hakim رجّع استجابة ماشي ملف صوتي." }, { status: 502 });
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length || bytes.length > 12 * 1024 * 1024) return NextResponse.json({ error: "حجم الملف الصوتي غير صالح أو كبير بزاف." }, { status: 502 });
    const audioUrl = "data:audio/mpeg;base64," + bytes.toString("base64");
    await prisma.scriptParagraph.update({ where: { id: paragraphId }, data: { audioUrl, status: "recorded" } });
    return NextResponse.json({ ok: true, audioUrl, bytes: bytes.length, model, voiceMode, voiceLabel, warning: response.headers.get("x-hakim-warnings") || "" });
  } catch (error) {
    console.error("FramePilot Hakim TTS error", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "وقع خطأ أثناء توليد الصوت." }, { status: 500 });
  }
}
