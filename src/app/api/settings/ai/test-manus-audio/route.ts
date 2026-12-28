import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const TEST_PROMPT = "أنشئ اختباراً واحداً قصيراً جداً لتحويل النص إلى كلام عربي فصيح (Modern Standard Arabic)، مدته المستهدفة 8 إلى 12 ثانية فقط. النص المراد نطقه حرفياً:\n\"في أعماق الليل، تبدأ الحكايات التي لا يجرؤ أحد على روايتها. ومن بين الظلال، ينهض حارس الحكايات ليحفظ أسرار الزمن.\"\nالمطلوب: استخدم فقط قدرات توليد الصوت أو تحويل النص إلى كلام المتاحة فعلياً داخل Manus أو الأدوات الموصولة والمصرح بها في هذا الحساب. أنشئ ملفاً صوتياً قابلاً للتنزيل بصيغة MP3 أو WAV، بصوت راوي رجولي بالغ، عميق ودافئ، واضح النطق بالفصحى، بسرعة متوسطة وأداء سينمائي رصين. لا تنشئ فيديو ولا صوراً ولا أي أعمال إضافية، ولا تشترِ أو تشترك في أي خدمة، ولا تطلب بيانات دفع أو مفاتيح. إذا لم تتوفر قدرة TTS فعلية أو لم تستطع إنشاء ملف صوتي، فلا تدّعِ النجاح؛ اشرح بوضوح أن التوليد غير متاح وما الذي ينقصه. هذه تجربة واحدة فقط.";

export async function POST() {
  const apiKey = process.env.MANUS_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, configured: false, error: "MANUS_API_KEY مازال ما تزادش فإعدادات Vercel." },
      { status: 400 }
    );
  }

  try {
    const response = await fetch("https://api.manus.ai/v2/task.create", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-manus-api-key": apiKey,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        message: { content: [{ type: "text", text: TEST_PROMPT, visibility: "visible" }] },
        agent_profile: "lite",
        locale: "ar",
        interactive_mode: false,
        share_visibility: "private",
      }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok || !data?.task_id || !data?.task_url) {
      return NextResponse.json(
        { ok: false, configured: true, error: data?.error?.message || "Manus لم يتمكن من إنشاء مهمة الاختبار." },
        { status: response.status === 401 ? 401 : 502 }
      );
    }
    return NextResponse.json({
      ok: true,
      configured: true,
      taskId: data.task_id,
      taskUrl: data.task_url,
      message: "تم إنشاء مهمة اختبار صوتية واحدة في Manus. افتح المهمة لمتابعة النتيجة والملف الصوتي إن توفر.",
    });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return NextResponse.json(
      { ok: false, configured: true, error: timedOut ? "انتهت مهلة الاتصال أثناء إنشاء المهمة. تحقق من قائمة مهام Manus قبل إعادة المحاولة لتجنب إنشاء مهمة مكررة." : "وقع خطأ أثناء الاتصال بـ Manus API." },
      { status: timedOut ? 504 : 502 }
    );
  }
}
