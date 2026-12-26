import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAISettings } from "@/lib/ai/settings";
import { getProviderStatus } from "@/lib/ai/registry";

export const dynamic = "force-dynamic";

const schema = z.object({
  textProvider: z.enum(["gemini", "openai", "anthropic"]),
  textModel: z.string().trim().min(1).max(120),
  imageProvider: z.enum(["pollinations", "gemini"]),
  imageModel: z.string().trim().min(1).max(120),
  audioProvider: z.literal("hakim"),
  audioModel: z.string().trim().min(1).max(120),
});

export async function GET() {
  const [settings, providers] = await Promise.all([getAISettings(), Promise.resolve(getProviderStatus())]);
  return NextResponse.json({ settings, providers });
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
    const settings = await prisma.aISettings.upsert({
      where: { id: "global" },
      create: { id: "global", ...input },
      update: input,
    });
    return NextResponse.json({ ok: true, settings });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: "الإعدادات المرسلة غير صالحة." }, { status: 400 });
    console.error("AI settings save error", error);
    return NextResponse.json({ error: "تعذر حفظ إعدادات الذكاء الاصطناعي." }, { status: 500 });
  }
}
