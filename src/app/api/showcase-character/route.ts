import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// The landing showcase reads an already-saved character reference.
// It never generates an image or calls an AI provider.
export async function GET() {
  try {
    const asset = await prisma.imageAsset.findFirst({
      where: { characterId: { not: null } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        dataUrl: true,
        mimeType: true,
        createdAt: true,
        character: { select: { id: true, name: true } },
        project: { select: { id: true, title: true } },
      },
    });

    if (!asset || !asset.character) {
      return NextResponse.json({ characterImage: null });
    }

    return NextResponse.json({
      characterImage: {
        id: asset.id,
        dataUrl: asset.dataUrl,
        mimeType: asset.mimeType,
        createdAt: asset.createdAt,
        characterName: asset.character.name,
        characterId: asset.character.id,
        projectTitle: asset.project.title,
        projectId: asset.project.id,
      },
    });
  } catch (error) {
    console.error("GET /api/showcase-character failed", error);
    return NextResponse.json(
      { error: "تعذر تحميل صورة هوية الشخصية المحفوظة." },
      { status: 503 },
    );
  }
}
