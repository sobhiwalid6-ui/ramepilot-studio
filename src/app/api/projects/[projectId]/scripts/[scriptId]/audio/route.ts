import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAISettings } from "@/lib/ai/settings";
import { createManusAudioTask, getManusAudioTaskResult, MANUS_NARRATOR_PROMPT, SHARED_NARRATOR_PROMPT } from "@/lib/ai/manus-audio";
import { ensureFullStoryAudioColumns } from "@/lib/full-story-audio-schema";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ projectId: string; scriptId: string }> };
const AUDIO_TYPES = new Set(["audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav"]);
const MAX_AUDIO_BYTES = 30 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

async function saveMediaCopy(projectId: string, name: string, mimeType: string, dataUrl: string, sizeBytes: number) {
  try {
    const existing = await prisma.mediaAsset.findFirst({ where: { projectId, name }, select: { id: true } });
    if (!existing) await prisma.mediaAsset.create({ data: { projectId, kind: "audio", name, mimeType, dataUrl, sizeBytes } });
    return true;
  } catch (error) {
    // Script is the source of truth. A missing MediaAsset table must not lose the story recording.
    console.error("Full-story audio saved on script; media library sync failed", error);
    return false;
  }
}

export async function GET(req: Request, { params }: Context) {
  const { projectId, scriptId } = await params;
  const taskId = new URL(req.url).searchParams.get("taskId") || "";
  try {
    await ensureFullStoryAudioColumns();
    const script = await prisma.script.findFirst({
      where: { id: scriptId, projectId },
      include: { project: { select: { id: true } } },
    });
    if (!script) return NextResponse.json({ error: "السكريبت غير موجود." }, { status: 404 });
    if (!taskId) return NextResponse.json({ ok: true, audioUrl: script.fullAudioUrl, mimeType: script.fullAudioMimeType, name: script.fullAudioName, source: script.fullAudioSource, status: script.fullAudioStatus });
    if (script.fullAudioStatus === "ready" && script.fullAudioUrl) {
      return NextResponse.json({ ok: true, status: "completed", audioUrl: script.fullAudioUrl, mimeType: script.fullAudioMimeType, alreadySaved: true });
    }
    if (script.fullAudioStatus !== "manus_pending:" + taskId) {
      return NextResponse.json({ error: "مهمة الصوت ما كتطابقش هاد السكريبت." }, { status: 409 });
    }
    const result = await getManusAudioTaskResult(taskId, MAX_AUDIO_BYTES);
    if (result.status !== "completed") return NextResponse.json({ ok: true, ...result, taskUrl: "https://manus.im/app/" + taskId });
    const name = "Full story · " + scriptId + " · Manus · " + taskId + (result.mimeType === "audio/mpeg" ? ".mp3" : ".wav");
    await prisma.script.update({ where: { id: scriptId }, data: { fullAudioUrl: result.audioUrl, fullAudioMimeType: result.mimeType, fullAudioName: name, fullAudioSource: "manus", fullAudioStatus: "ready" } });
    const mediaLibrarySaved = await saveMediaCopy(projectId, name, result.mimeType, result.audioUrl, result.bytes);
    return NextResponse.json({ ok: true, status: "completed", audioUrl: result.audioUrl, mimeType: result.mimeType, bytes: result.bytes, mediaLibrarySaved });
  } catch (error) {
    console.error("Full-story Manus audio status error", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر جلب صوت القصة." }, { status: 502 });
  }
}

export async function POST(req: Request, { params }: Context) {
  const { projectId, scriptId } = await params;
  try {
    await ensureFullStoryAudioColumns();
    const script = await prisma.script.findFirst({
      where: { id: scriptId, projectId },
      include: { project: true, paragraphs: { orderBy: { order: "asc" } } },
    });
    if (!script) return NextResponse.json({ error: "السكريبت غير موجود." }, { status: 404 });

    if ((req.headers.get("content-type") || "").includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return NextResponse.json({ error: "اختار ملفاً صوتياً أولاً." }, { status: 400 });
      if (!AUDIO_TYPES.has(file.type)) return NextResponse.json({ error: "الصيغ المدعومة هي MP3 وWAV فقط." }, { status: 415 });
      if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) return NextResponse.json({ error: "حجم الملف المرفوع خاصو ما يفوتش 4MB حالياً." }, { status: 413 });
      const bytes = Buffer.from(await file.arrayBuffer());
      const dataUrl = "data:" + file.type + ";base64," + bytes.toString("base64");
      const name = "Full story · " + scriptId + " · Upload · " + file.name.slice(0, 140);
      await prisma.script.update({ where: { id: scriptId }, data: { fullAudioUrl: dataUrl, fullAudioMimeType: file.type, fullAudioName: name, fullAudioSource: "upload", fullAudioStatus: "ready" } });
      const mediaLibrarySaved = await saveMediaCopy(projectId, name, file.type, dataUrl, file.size);
      return NextResponse.json({ ok: true, status: "completed", audioUrl: dataUrl, mimeType: file.type, name, source: "upload", bytes: file.size, mediaLibrarySaved }, { status: 201 });
    }

    const aiSettings = await getAISettings();
    const input = (script.content?.trim() || script.paragraphs.map((p) => p.text.trim()).filter(Boolean).join("\n\n")).trim();
    if (!input) return NextResponse.json({ error: "السكريبت خاوي. كتب القصة كاملة وحفظها أولاً." }, { status: 400 });
    if (input.length > 5000 && aiSettings.audioProvider !== "manus") {
      return NextResponse.json({ error: "المزوّد الصوتي الحالي كيدعم 5000 حرف فطلب واحد. قسم القصة أو استعمل Manus لتوليد النص الطويل دفعة واحدة." }, { status: 413 });
    }
    if (aiSettings.audioProvider === "manus") {
      if (script.fullAudioStatus.startsWith("manus_pending:")) {
        const existingTaskId = script.fullAudioStatus.slice("manus_pending:".length);
        return NextResponse.json({ ok: true, pending: true, taskId: existingTaskId, taskUrl: "https://manus.im/app/" + existingTaskId, resumed: true });
      }
      const task = await createManusAudioTask(input, script.project.narratorVoiceProfile || MANUS_NARRATOR_PROMPT);
      await prisma.script.update({ where: { id: scriptId }, data: { fullAudioStatus: "manus_pending:" + task.taskId, fullAudioSource: "manus" } });
      return NextResponse.json({ ok: true, pending: true, provider: "manus", ...task });
    }

    const apiKey = process.env.HAKIM_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "خاصك تضيف HAKIM_API_KEY فـ Vercel Environment Variables." }, { status: 503 });
    const voice = script.project.narratorVoiceId;
    if (!voice) return NextResponse.json({ error: "اختار صوت الراوي وحفظو فإعدادات استوديو الصوت أولاً." }, { status: 400 });
    const model = aiSettings.audioModel;
    const payload: Record<string, string> = { model, voice, input, response_format: "mp3" };
    if (model === "hakim-v3") payload.voice_prompt = SHARED_NARRATOR_PROMPT;
    const response = await fetch("https://api.tryhakim.ai/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json", Accept: "audio/mpeg, application/json" },
      body: JSON.stringify(payload), cache: "no-store", signal: AbortSignal.timeout(50000),
    });
    if (!response.ok) {
      const raw = await response.text();
      let message = raw;
      try { const parsed = JSON.parse(raw); message = parsed?.error?.message || parsed?.message || raw; } catch {}
      return NextResponse.json({ error: "Hakim رفض توليد صوت القصة (" + response.status + "): " + message.slice(0, 500) }, { status: 502 });
    }
    const mimeType = (response.headers.get("content-type") || "audio/mpeg").split(";")[0];
    if (!mimeType.startsWith("audio/")) return NextResponse.json({ error: "Hakim رجّع استجابة ماشي ملفاً صوتياً." }, { status: 502 });
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_AUDIO_BYTES) return NextResponse.json({ error: "حجم الصوت فارغ أو تجاوز 30MB." }, { status: 502 });
    const dataUrl = "data:" + mimeType + ";base64," + bytes.toString("base64");
    const name = "Full story · " + scriptId + " · Hakim.mp3";
    await prisma.script.update({ where: { id: scriptId }, data: { fullAudioUrl: dataUrl, fullAudioMimeType: mimeType, fullAudioName: name, fullAudioSource: "hakim", fullAudioStatus: "ready" } });
    const mediaLibrarySaved = await saveMediaCopy(projectId, name, mimeType, dataUrl, bytes.length);
    return NextResponse.json({ ok: true, status: "completed", audioUrl: dataUrl, mimeType, name, source: "hakim", bytes: bytes.length, mediaLibrarySaved }, { status: 201 });
  } catch (error) {
    console.error("FramePilot full-story audio error", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر تجهيز صوت القصة." }, { status: 500 });
  }
}
