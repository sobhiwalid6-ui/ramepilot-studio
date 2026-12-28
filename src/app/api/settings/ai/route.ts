import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAISettings } from "@/lib/ai/settings";
import { getProviderStatus } from "@/lib/ai/registry";

export const dynamic = "force-dynamic";

const schema = z.object({
  textProvider: z.enum(["gemini", "openai", "anthropic"]),
  imageProvider: z.enum(["pollinations", "gemini"]),
  audioProvider: z.enum(["hakim", "manus"]),
});

const fixedModels = {
  text: { gemini: "gemini-3.5-flash-lite", openai: "gpt-4.1-mini", anthropic: "claude-3-5-sonnet-latest" },
  image: { pollinations: "flux", gemini: "gemini-2.5-flash-image" },
  audio: { hakim: "hakim-fast-v1", manus: "manus-agent-v2" },
} as const;

export async function GET() {
  const [settings, providers] = await Promise.all([getAISettings(), Promise.resolve(getProviderStatus())]);
  return NextResponse.json({ settings, providers, geminiKeys: { primary: !!process.env.GEMINI_API_KEY, secondary: !!process.env.GEMINI_API_KEY_2 }, manusConfigured: !!process.env.MANUS_API_KEY });
}

export async function PATCH(req: Request) {
  try {
    const input = schema.parse(await req.json());
    const configured = new Set(getProviderStatus().filter((p) => p.configured).map((p) => p.name));
    if (!configured.has(input.textProvider)) {
      return NextResponse.json({ error: "المزوّد المختار للنصوص مازال ما عندوش API Key مهيأ." }, { status: 400 });
    }
    if (!configured.has(input.imageProvider)) {
      return NextResponse.json({ error: "المزوّد المختار للصور مازال ما عندوش API Key مهيأ." }, { status: 400 });
    }
    if (!configured.has(input.audioProvider)) {
      return NextResponse.json({ error: "المزوّد المختار للصوت مازال ما عندوش API Key مهيأ." }, { status: 400 });
    }
    const data = {
      ...input,
      textModel: fixedModels.text[input.textProvider],
      imageModel: fixedModels.image[input.imageProvider],
      audioModel: fixedModels.audio[input.audioProvider],
    };
    const settings = await prisma.aISettings.upsert({
      where: { id: "global" },
      create: { id: "global", ...data },
      update: data,
    });
    return NextResponse.json({ ok: true, settings });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: "الإعدادات المرسلة غير صالحة." }, { status: 400 });
    console.error("AI settings save error", error);
    return NextResponse.json({ error: "تعذر حفظ إعدادات الذكاء الاصطناعي." }, { status: 500 });
  }
}
