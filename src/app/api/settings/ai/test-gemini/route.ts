import { NextResponse } from "next/server";
import { z } from "zod";
import { GoogleGenAI } from "@google/genai";

export const dynamic = "force-dynamic";

const schema = z.object({ slot: z.enum(["primary", "secondary"]) });
const MODEL = "gemini-3.5-flash-lite";

export async function POST(req: Request) {
  try {
    const { slot } = schema.parse(await req.json());
    const key = slot === "primary" ? process.env.GEMINI_API_KEY : process.env.GEMINI_API_KEY_2;
    if (!key) {
      return NextResponse.json({ ok: false, error: slot === "secondary" ? "المفتاح الثاني GEMINI_API_KEY_2 مازال ما تزادش فـ Vercel." : "المفتاح الأول GEMINI_API_KEY مازال ما مهيأش." }, { status: 400 });
    }

    const ai = new GoogleGenAI({ apiKey: key });
    const interaction = await ai.interactions.create({
      model: MODEL,
      input: "Reply with exactly: OK",
      store: false
    });
    const reply = interaction.output_text?.trim() || "تم الاتصال، ولكن ما وصل حتى نص جواب.";
    return NextResponse.json({ ok: true, slot, model: MODEL, reply, message: "الاتصال مع Gemini Interactions API ناجح." });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ ok: false, error: "اختيار المفتاح غير صالح." }, { status: 400 });
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) return NextResponse.json({ ok: false, error: "Gemini ما جاوبش داخل المهلة المحددة. عاود الاختبار." }, { status: 504 });
    console.error("Gemini key test failed", error);
    const message = error instanceof Error ? error.message : "وقع خطأ أثناء اختبار Gemini.";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
