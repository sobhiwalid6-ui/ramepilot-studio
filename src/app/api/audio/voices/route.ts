import { NextResponse } from "next/server";

export async function GET() {
  const apiKey = process.env.HAKIM_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "خاصك HAKIM_API_KEY فـ Vercel Environment Variables." }, { status: 503 });
  try {
    const response = await fetch("https://api.tryhakim.ai/v1/audio/voices", {
      headers: { Authorization: "Bearer " + apiKey, Accept: "application/json" },
      cache: "no-store",
    });
    const payload = await response.json();
    if (!response.ok) return NextResponse.json({ error: payload?.error?.message || payload?.message || "تعذر تحميل أصوات Hakim." }, { status: 502 });
    const voices = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.voices) ? payload.voices : [];
    return NextResponse.json({ voices });
  } catch {
    return NextResponse.json({ error: "تعذر الاتصال بخدمة Hakim." }, { status: 502 });
  }
}
