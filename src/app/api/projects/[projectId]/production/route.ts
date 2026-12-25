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
    const summary = {
      mode: project.productionMode as "manual" | "automatic",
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
