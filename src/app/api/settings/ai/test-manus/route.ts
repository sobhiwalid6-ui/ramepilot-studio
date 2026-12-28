import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST() {
  const apiKey = process.env.MANUS_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, configured: false, error: "MANUS_API_KEY مازال ما تزادش فإعدادات Vercel." },
      { status: 400 }
    );
  }

  try {
    const response = await fetch("https://api.manus.ai/v2/user.me", {
      method: "GET",
      headers: { "x-manus-api-key": apiKey },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    const data = await response.json().catch(() => null);

    if (!response.ok || !data?.ok || !data?.user_id) {
      const status = response.status === 401 ? 401 : 502;
      return NextResponse.json(
        {
          ok: false,
          configured: true,
          error: response.status === 401
            ? "Manus رفض المفتاح. تأكد أنه صحيح وما تلغاش."
            : "تعذر تأكيد الاتصال مع Manus API. راجع حالة الخدمة وحاول مرة أخرى.",
        },
        { status }
      );
    }

    return NextResponse.json({
      ok: true,
      configured: true,
      connected: true,
      message: "الاتصال مع Manus API ناجح. تم التحقق من المفتاح عبر طلب قراءة فقط.",
    });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return NextResponse.json(
      {
        ok: false,
        configured: true,
        error: timedOut
          ? "Manus ما جاوبش داخل 10 ثواني. عاود الاختبار."
          : "وقع خطأ أثناء الاتصال بـ Manus API.",
      },
      { status: timedOut ? 504 : 502 }
    );
  }
}
