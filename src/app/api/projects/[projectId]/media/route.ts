import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const maxDuration = 60;

type Context = { params: Promise<{ projectId: string }> };
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const AUDIO_TYPES = new Set(["audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/mp4", "audio/aac", "audio/ogg", "audio/webm"]);
const MAX_IMAGE = 15 * 1024 * 1024;
const MAX_AUDIO = 30 * 1024 * 1024;

export async function GET(_req: Request, { params }: Context) {
  const { projectId } = await params;
  try {
    const assets = await prisma.mediaAsset.findMany({
      where: { projectId }, orderBy: { createdAt: "desc" },
      select: { id: true, kind: true, name: true, mimeType: true, sizeBytes: true, duration: true, createdAt: true, dataUrl: true },
      take: 300,
    });
    return NextResponse.json({ assets });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل مكتبة الوسائط." }, { status: 503 });
  }
}

export async function POST(req: Request, { params }: Context) {
  const { projectId } = await params;
  try {
    const project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true } });
    if (!project) return NextResponse.json({ error: "المشروع غير موجود." }, { status: 404 });
    const form = await req.formData();
    const file = form.get("file");
    const kind = String(form.get("kind") || "");
    if (!(file instanceof File)) return NextResponse.json({ error: "اختار ملفاً أولاً." }, { status: 400 });
    if (!["image", "audio", "music"].includes(kind)) return NextResponse.json({ error: "نوع الملف غير مدعوم." }, { status: 400 });
    const allowed = kind === "image" ? IMAGE_TYPES : AUDIO_TYPES;
    const limit = kind === "image" ? MAX_IMAGE : MAX_AUDIO;
    if (!allowed.has(file.type)) return NextResponse.json({ error: "صيغة الملف غير مدعومة. الصور: JPG/PNG/WebP، والصوت: MP3/WAV/M4A/AAC/OGG/WebM." }, { status: 415 });
    if (file.size <= 0 || file.size > limit) return NextResponse.json({ error: "حجم الملف تجاوز الحد المسموح (" + Math.round(limit / 1024 / 1024) + "MB)." }, { status: 413 });
    const bytes = Buffer.from(await file.arrayBuffer());
    const dataUrl = "data:" + file.type + ";base64," + bytes.toString("base64");

    if (kind === "image") {
      const targetType = String(form.get("targetType") || "");
      const targetId = String(form.get("targetId") || "");
      let sceneId: string | null = null;
      let characterId: string | null = null;
      if (targetType === "scene" && targetId) {
        const scene = await prisma.scene.findFirst({ where: { id: targetId, projectId }, select: { id: true } });
        if (!scene) return NextResponse.json({ error: "المشهد المحدد غير موجود." }, { status: 404 });
        sceneId = scene.id;
      } else if (targetType === "character" && targetId) {
        const character = await prisma.character.findFirst({ where: { id: targetId, projectId }, select: { id: true } });
        if (!character) return NextResponse.json({ error: "الشخصية المحددة غير موجودة." }, { status: 404 });
        characterId = character.id;
      } else if (targetId || targetType) {
        return NextResponse.json({ error: "حدد مشهداً أو شخصية صالحاً للصورة." }, { status: 400 });
      }
      const asset = await prisma.imageAsset.create({
        data: { projectId, sceneId, characterId, dataUrl, mimeType: file.type, prompt: "Imported by user: " + file.name.slice(0, 180), model: "user-upload" },
        select: { id: true, sceneId: true, characterId: true, mimeType: true, createdAt: true },
      });
      return NextResponse.json({ ok: true, kind, asset }, { status: 201 });
    }

    const paragraphId = String(form.get("paragraphId") || "");
    const scriptId = String(form.get("scriptId") || "");
    if (kind === "audio" && paragraphId && scriptId) {
      const paragraph = await prisma.scriptParagraph.findFirst({ where: { id: paragraphId, scriptId, script: { projectId } }, select: { id: true } });
      if (!paragraph) return NextResponse.json({ error: "الفقرة الصوتية غير موجودة في هذا المشروع." }, { status: 404 });
      await prisma.scriptParagraph.update({ where: { id: paragraphId }, data: { audioUrl: dataUrl, status: "recorded" } });
    }
    const asset = await prisma.mediaAsset.create({
      data: { projectId, kind, name: file.name.slice(0, 180), mimeType: file.type, dataUrl, sizeBytes: file.size },
      select: { id: true, kind: true, name: true, mimeType: true, sizeBytes: true, createdAt: true },
    });
    return NextResponse.json({ ok: true, kind, asset, assignedToParagraph: kind === "audio" && !!paragraphId }, { status: 201 });
  } catch (error) {
    console.error("FramePilot media upload error", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر رفع الملف." }, { status: 500 });
  }
}
