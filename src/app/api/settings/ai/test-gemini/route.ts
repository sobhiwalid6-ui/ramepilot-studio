import { NextResponse } from "next/server";
import { z } from "zod";

export const dynamic = "force-dynamic";

const schema = z.object({ slot: z.enum(["primary", "secondary"]) });

export async function POST(req: Request) {
  try {
    const { slot } = schema.parse(await req.json());
    const key = slot === "primary" ? process.env.GEMINI_API_KEY : process.env.GEMINI_API_KEY_2;
    if (!key) {
      return NextResponse.json({ ok: false, error: slot === "secondary" ? "المفتاح الثاني GEMINI_API_KEY_2 مازال ما تزادش فـ Vercel." : "المفتاح الأول GEMINI_API_KEY مازال ما مهيأش." }, { status: 400 });
    }

    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: "Reply with exactly: OK" }] }],
        generationConfig: { maxOutputTokens: 8, temperature: 0 }
      }),
      signal: AbortSignal.timeout(15000),
      cache: "no-store"
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = typeof data?.error?.message === "string" ? data.error.message : "Gemini رفض الطلب.";
      return NextResponse.json({ ok: false, error: message, status: response.status }, { status: 502 });
    }
    const reply = data?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || "").join("").trim() || "تم الاتصال، ولكن ما وصل حتى نص جواب.";
    return NextResponse.json({ ok: true, slot, model, reply, message: "الاتصال مع Gemini ناجح." });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ ok: false, error: "اختيار المفتاح غير صالح." }, { status: 400 });
    if (error instanceof Error && error.name === "TimeoutError") return NextResponse.json({ ok: false, error: "Gemini ما جاوبش داخل 15 ثانية. عاود الاختبار." }, { status: 504 });
    console.error("Gemini key test failed", error);
    return NextResponse.json({ ok: false, error: "وقع خطأ أثناء اختبار Gemini." }, { status: 500 });
  }
}
