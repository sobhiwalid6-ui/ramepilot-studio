import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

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
    const stats = await prisma.studioStats.upsert({ where: { id: "global" }, create: { id: "global" }, update: {} });
    const current = projects.reduce((v, p) => ({ images: v.images + p._count.imageAssets, characters: v.characters + p._count.characters }), { images: 0, characters: 0 });
    return NextResponse.json({ projects, stats: { projectsCreated: Math.max(stats.projectsCreated, projects.length + stats.projectsDeleted), projectsDeleted: stats.projectsDeleted, imagesGenerated: Math.max(stats.imagesGenerated, current.images + stats.imagesDeleted), imagesDeleted: stats.imagesDeleted, charactersCreated: Math.max(stats.charactersCreated, current.characters + stats.charactersDeleted), charactersDeleted: stats.charactersDeleted } });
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
    try { await prisma.studioStats.upsert({ where: { id: "global" }, create: { id: "global", projectsCreated: 1 }, update: { projectsCreated: { increment: 1 } } }); } catch (statsError) { console.error("Studio project counter update failed", statsError); }
    return NextResponse.json({ project }, { status: 201 });
  } catch (error) {
    console.error("POST /api/projects failed", error);
    return NextResponse.json(
      { error: "تعذر حفظ المشروع. تأكد من إعداد قاعدة البيانات." },
      { status: 503 },
    );
  }
}