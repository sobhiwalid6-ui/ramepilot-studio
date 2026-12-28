import { NextResponse } from "next/server";
import { getManusAudioTaskResult } from "@/lib/ai/manus-audio";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ taskId: string }> };

export async function GET(_req: Request, { params }: Context) {
  const { taskId } = await params;
  if (!taskId || taskId.length > 200) return NextResponse.json({ error: "معرّف مهمة Manus غير صالح." }, { status: 400 });
  try {
    const result = await getManusAudioTaskResult(taskId);
    return NextResponse.json({ ok: true, ...result, taskUrl: "https://manus.im/app/" + taskId });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر جلب عينة Manus." }, { status: 502 });
  }
}
