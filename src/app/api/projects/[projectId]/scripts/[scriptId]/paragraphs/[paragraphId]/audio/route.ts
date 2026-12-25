import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type Context = { params: Promise<{ projectId: string; scriptId: string; paragraphId: string }> };

export async function POST(_req: Request, { params }: Context) {
  const { projectId, scriptId, paragraphId } = await params;
  const apiKey = process.env.HAKIM_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "خاصك HAKIM_API_KEY فـ Vercel Environment Variables." }, { status: 503 });
  try {
    const paragraph = await prisma.scriptParagraph.findFirst({
      where: { id: paragraphId, scriptId, script: { projectId } },
      include: { script: { include: { project: true } } },
    });
    if (!paragraph) return NextResponse.json({ error: "الفقرة غير موجودة." }, { status: 404 });
    const input = paragraph.text.trim();
    if (!input) return NextResponse.json({ error: "الفقرة خاوية." }, { status: 400 });
    if (input.length > 5000) return NextResponse.json({ error: "هاد الفقرة طويلة بزاف للتجربة. قسمها لفقرات أقل من 5000 حرف." }, { status: 400 });
    const voice = paragraph.script.project.narratorVoiceId;
    if (!voice) return NextResponse.json({ error: "اختار صوت الراوي من استوديو الصوت وحفظو أولاً." }, { status: 400 });

    const model = process.env.HAKIM_TTS_MODEL || "hakim-fast-v1";
    const payload: Record<string, string> = { model, voice, input, response_format: "mp3" };
    if (model === "hakim-v3" && paragraph.script.project.narratorVoiceProfile) {
      payload.voice_prompt = paragraph.script.project.narratorVoiceProfile;
    }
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
    return NextResponse.json({ ok: true, audioUrl, bytes: bytes.length, model, warning: response.headers.get("x-hakim-warnings") || "" });
  } catch (error) {
    console.error("FramePilot Hakim TTS error", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "وقع خطأ أثناء توليد الصوت." }, { status: 500 });
  }
}
