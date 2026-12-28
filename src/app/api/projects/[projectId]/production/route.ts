import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_req: Request, { params }: Context) {
  const { projectId } = await params;
  try {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        scenes: { select: { id: true } },
        characters: { select: { id: true } },
        scripts: { include: { paragraphs: { select: { id: true, text: true, audioUrl: true } } } },
        imageAssets: { select: { sceneId: true, characterId: true } },
      },
    });
    if (!project) return NextResponse.json({ error: "المشروع غير موجود." }, { status: 404 });
    const paragraphs = project.scripts.flatMap(script => script.paragraphs).filter(p => p.text.trim());
    const characterImages = new Set(project.imageAssets.map(x => x.characterId).filter((x): x is string => !!x));
    const sceneImages = new Set(project.imageAssets.map(x => x.sceneId).filter((x): x is string => !!x));
    const expectedImages = project.characters.length + project.scenes.length;
    const completedImages = project.characters.filter(x => characterImages.has(x.id)).length + project.scenes.filter(x => sceneImages.has(x.id)).length;
    const audioCompleted = paragraphs.filter(p => !!p.audioUrl).length;
    const scriptComplete = paragraphs.length > 0 && project.scenes.length > 0;
    // Checkpoints are an enhancement, not a prerequisite for showing project progress.
    // Older production databases may not yet have the RenderJob table available.
    let jobs: Array<{ id: string; status: string; progress: number; settings: string; error: string | null; updatedAt: Date }> = [];
    try {
      jobs = await prisma.renderJob.findMany({ where: { projectId }, orderBy: { updatedAt: "desc" }, take: 30, select: { id: true, status: true, progress: true, settings: true, error: true, updatedAt: true } });
    } catch (checkpointError) {
      console.error("Production checkpoint read unavailable; returning project progress without checkpoints", checkpointError);
    }
    const checkpoints: Record<string, { status: string; progress: number; error: string | null; updatedAt: string }> = {};
    for (const job of jobs) {
      try {
        const settings = JSON.parse(job.settings || "{}") as { kind?: string; stage?: string };
        if (settings.kind === "production-stage" && settings.stage && !checkpoints[settings.stage]) checkpoints[settings.stage] = { status: job.status, progress: job.progress, error: job.error, updatedAt: job.updatedAt.toISOString() };
      } catch { /* ignore unrelated render jobs */ }
    }
    const summary = {
      mode: project.productionMode as "manual" | "automatic",
      checkpoints,
      script: { scripts: project.scripts.length, paragraphs: paragraphs.length, scenes: project.scenes.length, characters: project.characters.length, percent: scriptComplete ? 100 : 0, complete: scriptComplete },
      images: { expected: expectedImages, completed: completedImages, failed: 0, percent: expectedImages ? Math.round(completedImages / expectedImages * 100) : 0, complete: expectedImages > 0 && completedImages >= expectedImages },
      audio: { expected: paragraphs.length, completed: audioCompleted, percent: paragraphs.length ? Math.round(audioCompleted / paragraphs.length * 100) : 0, complete: paragraphs.length > 0 && audioCompleted >= paragraphs.length },
    };
    return NextResponse.json({ summary });
  } catch (error) {
    console.error("Production status error", error);
    return NextResponse.json({ error: "تعذر تحميل تقدم الإنتاج." }, { status: 503 });
  }
}

export async function POST(req: Request, { params }: Context) {
  const { projectId } = await params;
  try {
    const body = z.object({
      stage: z.enum(["script", "world", "images", "audio", "montage", "export"]),
      action: z.enum(["start", "resume", "progress", "fail", "complete"]),
      error: z.string().max(2000).optional(),
      progress: z.number().int().min(0).max(100).optional(),
    }).parse(await req.json());
    const project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true } });
    if (!project) return NextResponse.json({ error: "المشروع غير موجود." }, { status: 404 });
    const existing = await prisma.renderJob.findMany({ where: { projectId }, orderBy: { updatedAt: "desc" }, take: 50, select: { id: true, settings: true } });
    const current = existing.find(job => {
      try { const value = JSON.parse(job.settings || "{}"); return value.kind === "production-stage" && value.stage === body.stage; } catch { return false; }
    });
    const status = body.action === "fail" ? "failed" : body.action === "complete" ? "completed" : "running";
    const settings = JSON.stringify({ kind: "production-stage", stage: body.stage, lastAction: body.action });
    const data = { status, progress: body.action === "complete" ? 100 : body.progress ?? (body.action === "resume" ? undefined : 0), settings, error: body.action === "fail" ? body.error || "توقفت المرحلة بسبب خطأ غير محدد." : null };
    const job = current
      ? await prisma.renderJob.update({ where: { id: current.id }, data: { ...data, attempts: { increment: body.action === "start" || body.action === "resume" ? 1 : 0 } } })
      : await prisma.renderJob.create({ data: { projectId, ...data, attempts: body.action === "start" || body.action === "resume" ? 1 : 0 } });
    return NextResponse.json({ ok: true, checkpoint: { stage: body.stage, status: job.status, progress: job.progress, error: job.error, updatedAt: job.updatedAt.toISOString() } });
  } catch (error) {
    console.error("Production checkpoint error", error);
    return NextResponse.json({ error: "تعذر حفظ نقطة تقدم المرحلة." }, { status: 400 });
  }
}

export async function PATCH(req: Request, { params }: Context) {
  const { projectId } = await params;
  try {
    const body = z.object({ mode: z.enum(["manual", "automatic"]) }).parse(await req.json());
    const project = await prisma.project.update({ where: { id: projectId }, data: { productionMode: body.mode }, select: { id: true, productionMode: true } });
    return NextResponse.json({ ok: true, mode: project.productionMode });
  } catch (error) {
    console.error("Production mode update error", error);
    return NextResponse.json({ error: "تعذر حفظ نمط الإنتاج." }, { status: 400 });
  }
}
