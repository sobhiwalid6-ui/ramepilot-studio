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
      include: { _count: { select: { scenes: true, characters: true, imageAssets: true } } },
    });
    return NextResponse.json({ projects });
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
    return NextResponse.json({ project }, { status: 201 });
  } catch (error) {
    console.error("POST /api/projects failed", error);
    return NextResponse.json(
      { error: "تعذر حفظ المشروع. تأكد من إعداد قاعدة البيانات." },
      { status: 503 },
    );
  }
}