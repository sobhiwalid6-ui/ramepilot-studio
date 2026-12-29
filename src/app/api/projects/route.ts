import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensureStudioStatsTable } from "@/lib/studio-stats";

export const dynamic = "force-dynamic";
const schema = z.object({
  title: z.string().trim().min(1).max(120),
  kind: z.string().trim().min(1).max(60).default("story"),
  description: z.string().max(2000).optional(),
});

export async function GET() {
  try {
    const projects = await prisma.project.findMany({
      orderBy: { updatedAt: "desc" },
      include: { _count: { select: { scenes: true, characters: true, imageAssets: true, scripts: true } } },
    });
    const current = projects.reduce((v, p) => ({ images: v.images + p._count.imageAssets, characters: v.characters + p._count.characters }), { images: 0, characters: 0 });
    let stats = { projectsCreated: projects.length, projectsDeleted: 0, imagesGenerated: current.images, imagesDeleted: 0, charactersCreated: current.characters, charactersDeleted: 0 };
    try {
      await ensureStudioStatsTable();
      const saved = await prisma.studioStats.findUnique({ where: { id: "global" } }) || await prisma.studioStats.create({ data: { id: "global" } });
      stats = { projectsCreated: Math.max(saved.projectsCreated, projects.length + saved.projectsDeleted), projectsDeleted: saved.projectsDeleted, imagesGenerated: Math.max(saved.imagesGenerated, current.images + saved.imagesDeleted), imagesDeleted: saved.imagesDeleted, charactersCreated: Math.max(saved.charactersCreated, current.characters + saved.charactersDeleted), charactersDeleted: saved.charactersDeleted };
    } catch (statsError) {
      console.warn("Studio stats table is not available yet; returning live totals only", statsError);
    }
    return NextResponse.json({ projects, stats });
  } catch (error) {
    console.error("GET /api/projects failed", error);
    return NextResponse.json(
      { error: "قاعدة البيانات غير متصلة. أضف DATABASE_URL وشغّل prisma db push." },
      { status: 503 },
    );
  }
}

export async function POST(req: Request) {
  let body: z.infer<typeof schema>;
  try {
    body = schema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "اسم المشروع مطلوب أو البيانات غير صالحة." }, { status: 400 });
  }
  try {
    const project = await prisma.project.create({ data: body });
    try { await ensureStudioStatsTable(); await prisma.studioStats.upsert({ where: { id: "global" }, create: { id: "global", projectsCreated: 1 }, update: { projectsCreated: { increment: 1 } } }); } catch (statsError) { console.error("Studio project counter update failed", statsError); }
    return NextResponse.json({ project }, { status: 201 });
  } catch (error) {
    console.error("POST /api/projects failed", error);
    return NextResponse.json(
      { error: "تعذر حفظ المشروع. تأكد من إعداد قاعدة البيانات." },
      { status: 503 },
    );
  }
}