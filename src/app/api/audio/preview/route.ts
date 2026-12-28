import { NextResponse } from "next/server";
import { z } from "zod";
import { getAISettings } from "@/lib/ai/settings";
import { createManusAudioTask, MANUS_NARRATOR_PROMPT, SHARED_NARRATOR_PROMPT } from "@/lib/ai/manus-audio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  voiceId: z.string().trim().min(1).max(200),
  voiceProfile: z.string().trim().max(4000).optional(),
  text: z.string().trim().min(1).max(700),
});

export async function POST(req: Request) {
  const aiSettings = await getAISettings();
  const apiKey = aiSettings.audioProvider === "hakim" ? process.env.HAKIM_API_KEY : undefined;

  try {
    const body = schema.parse(await req.json());
    if (aiSettings.audioProvider === "manus") {
      const task = await createManusAudioTask(body.text, body.voiceProfile || MANUS_NARRATOR_PROMPT);
      return NextResponse.json({ ok: true, pending: true, provider: "manus", ...task });
    }
    if (!apiKey) return NextResponse.json({ error: "خاصك تضيف HAKIM_API_KEY فـ Vercel Environment Variables." }, { status: 503 });
    const model = aiSettings.audioModel;
    const payload: Record<string, string> = {
      model,
      voice: body.voiceId,
      input: body.text,
      response_format: "mp3",
    };

    // Hakim only supports delivery prompting on Mulhim v3.
    if (model === "hakim-v3") {
      payload.voice_prompt = SHARED_NARRATOR_PROMPT;
    }

    const response = await fetch("https://api.tryhakim.ai/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg, application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });

    if (!response.ok) {
      const raw = await response.text();
      let message = raw;
      try {
        const parsed = JSON.parse(raw);
        message = parsed?.error?.message || parsed?.message || raw;
      } catch {}
      return NextResponse.json(
        { error: "Hakim رفض العينة (" + response.status + "): " + message.slice(0, 400) },
        { status: 502 },
      );
    }

    const contentType = response.headers.get("content-type") || "audio/mpeg";
    if (!contentType.includes("audio") && !contentType.includes("octet-stream")) {
      const raw = await response.text();
      return NextResponse.json(
        { error: "Hakim رجّع استجابة غير صوتية: " + raw.slice(0, 300) },
        { status: 502 },
      );
    }

    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length || bytes.length > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "حجم العينة الصوتية غير صالح." }, { status: 502 });
    }

    return NextResponse.json({
      ok: true,
      audioUrl: "data:audio/mpeg;base64," + bytes.toString("base64"),
      bytes: bytes.length,
      model,
      warning: response.headers.get("x-hakim-warnings") || "",
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "بيانات العينة غير صالحة." }, { status: 400 });
    }
    console.error("FramePilot Hakim preview error", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "وقع خطأ أثناء تجربة الصوت." },
      { status: 500 },
    );
  }
}
