import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getManusAudioTaskResult } from "@/lib/ai/manus-audio";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ projectId: string; scriptId: string; paragraphId: string }> };

export async function GET(req: Request, { params }: Context) {
  const { projectId, scriptId, paragraphId } = await params;
  const taskId = new URL(req.url).searchParams.get("taskId") || "";
  if (!taskId || taskId.length > 200) return NextResponse.json({ error: "معرّف مهمة Manus غير صالح." }, { status: 400 });
  try {
    const paragraph = await prisma.scriptParagraph.findFirst({
      where: { id: paragraphId, scriptId, script: { projectId } },
      select: { id: true, audioUrl: true, text: true, status: true }
    });
    if (!paragraph) return NextResponse.json({ error: "الفقرة غير موجودة." }, { status: 404 });
    if (paragraph.status === "recorded" && paragraph.audioUrl) {
      return NextResponse.json({ ok: true, status: "completed", audioUrl: paragraph.audioUrl, provider: "manus", alreadySaved: true });
    }
    if (paragraph.status !== "manus_pending:" + taskId) {
      return NextResponse.json({ error: "مهمة Manus لا تطابق عملية الصوت الحالية لهذه الفقرة." }, { status: 409 });
    }
    const result = await getManusAudioTaskResult(taskId);
    if (result.status !== "completed") return NextResponse.json({ ok: true, ...result, taskUrl: "https://manus.im/app/" + taskId });
    await prisma.scriptParagraph.update({ where: { id: paragraphId }, data: { audioUrl: result.audioUrl, status: "recorded" } });
    const name = "Manus · " + paragraphId + " · " + taskId + (result.mimeType === "audio/mpeg" ? ".mp3" : ".wav");
    let mediaLibrarySaved = false;
    try {
      const existing = await prisma.mediaAsset.findFirst({ where: { projectId, name }, select: { id: true } });
      if (!existing) {
        await prisma.mediaAsset.create({
          data: { projectId, kind: "audio", name, mimeType: result.mimeType, dataUrl: result.audioUrl, sizeBytes: result.bytes }
        });
      }
      mediaLibrarySaved = true;
    } catch (mediaError) {
      // A missing or temporarily unavailable MediaAsset table must never undo
      // a completed paragraph recording. The paragraph audio is already saved.
      console.error("FramePilot audio saved on paragraph; media library sync failed", mediaError);
    }
    return NextResponse.json({ ok: true, status: "completed", audioUrl: result.audioUrl, bytes: result.bytes, mimeType: result.mimeType, provider: "manus", mediaLibrarySaved });
  } catch (error) {
    console.error("FramePilot Manus audio status error", error);
    await prisma.scriptParagraph.updateMany({ where: { id: paragraphId, status: "manus_pending:" + taskId }, data: { status: "draft" } }).catch(() => undefined);
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر جلب نتيجة صوت Manus." }, { status: 502 });
  }
}
