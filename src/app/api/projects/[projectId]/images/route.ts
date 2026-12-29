import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAISettings } from "@/lib/ai/settings";
import { ensureStudioStatsTable } from "@/lib/studio-stats";
import { ensureSceneMotionColumns } from "@/lib/scene-motion-schema";

type Context = { params: Promise<{ projectId: string }> };

const bodySchema = z.object({
  targetType: z.enum(["character", "scene"]),
  targetId: z.string().min(1),
  prompt: z.string().trim().max(12000).optional(),
});

type GeminiPart = {
  text?: string;
  inlineData?: { mimeType?: string; data?: string };
};

export async function GET(req: Request, { params }: Context) {
  const { projectId } = await params;
  const url = new URL(req.url);
  const targetType = url.searchParams.get("targetType");
  const targetId = url.searchParams.get("targetId");
  if ((targetType && targetType !== "character" && targetType !== "scene") || (!!targetId && !targetType)) {
    return NextResponse.json({ error: "معطيات تصفية الصور غير صالحة." }, { status: 400 });
  }
  try {
    const where = !targetType
      ? { projectId }
      : targetType === "character"
        ? { projectId, characterId: targetId || undefined }
        : { projectId, sceneId: targetId || undefined };
    const images = await prisma.imageAsset.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true, dataUrl: true, prompt: true, model: true, mimeType: true, createdAt: true,
        character: { select: { id: true, name: true } },
        scene: { select: { id: true, title: true } },
      },
    });
    return NextResponse.json({ images });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل الصور المحفوظة." }, { status: 503 });
  }
}

export async function POST(req: Request, { params }: Context) {
  const { projectId } = await params;
  try {
    const body = bodySchema.parse(await req.json());
    if (body.targetType === "scene") await ensureSceneMotionColumns();
    const aiSettings = await getAISettings();
    const imageProvider = aiSettings.imageProvider;
    const apiKey = imageProvider === "pollinations" ? process.env.POLLINATIONS_API_KEY : process.env.GEMINI_API_KEY;
    if (!apiKey) {
      const variable = imageProvider === "pollinations" ? "POLLINATIONS_API_KEY" : "GEMINI_API_KEY";
      return NextResponse.json({ error: "خاصك " + variable + " فـ Vercel Environment Variables." }, { status: 503 });
    }

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) return NextResponse.json({ error: "المشروع غير موجود." }, { status: 404 });

    const model = aiSettings.imageModel;
    const parts: GeminiPart[] = [];
    let sceneId: string | null = null;
    let characterId: string | null = null;
    let finalPrompt = body.prompt || "";

    if (body.targetType === "character") {
      const character = await prisma.character.findFirst({ where: { id: body.targetId, projectId } });
      if (!character) return NextResponse.json({ error: "الشخصية غير موجودة في هذا المشروع." }, { status: 404 });
      characterId = character.id;
      finalPrompt = [
        "Generate one high-quality character reference image for a cinematic dark-fantasy production.",
        "Show one single character, full body, standing in a neutral readable pose, face clearly visible, outfit and silhouette fully visible.",
        "Use a simple atmospheric neutral background that does not distract from the character. No collage, no multiple angles, no labels, no text, no watermark.",
        "Keep the design grounded, realistic, detailed, and suitable as a visual identity reference for future scenes.",
        "Character name: " + character.name,
        "Character description: " + character.description,
        "Fixed visual bible: " + character.visualBible,
        body.prompt ? "Additional direction: " + body.prompt : "",
        "Portrait aspect ratio 3:4."
      ].filter(Boolean).join("\n\n");
      parts.push({ text: finalPrompt });
    } else {
      const scene = await prisma.scene.findFirst({
        where: { id: body.targetId, projectId },
      });
      if (!scene) return NextResponse.json({ error: "المشهد غير موجود في هذا المشروع." }, { status: 404 });
      sceneId = scene.id;

      const paragraphs = await prisma.scriptParagraph.findMany({
        where: { sceneId: scene.id, characterId: { not: null } },
        include: { character: { include: { imageAssets: { orderBy: { createdAt: "desc" }, take: 1 } } } },
      });
      const selected = new Map<string, { name: string; visualBible: string; dataUrl?: string }>();
      for (const paragraph of paragraphs) {
        const character = paragraph.character;
        if (!character || selected.has(character.id)) continue;
        const latest = character.imageAssets[0];
        selected.set(character.id, {
          name: character.name,
          visualBible: character.visualBible || character.description,
          dataUrl: latest?.dataUrl,
        });
      }
      if (!selected.size) {
        const fallbackCharacters = await prisma.character.findMany({
          where: { projectId },
          include: { imageAssets: { orderBy: { createdAt: "desc" }, take: 1 } },
          orderBy: { createdAt: "asc" },
          take: 3,
        });
        for (const character of fallbackCharacters) {
          selected.set(character.id, {
            name: character.name,
            visualBible: character.visualBible || character.description,
            dataUrl: character.imageAssets[0]?.dataUrl,
          });
        }
      }

      const references = Array.from(selected.values()).slice(0, 3);
      for (const reference of references) {
        parts.push({ text: "Character reference — " + reference.name + ": " + reference.visualBible });
        if (reference.dataUrl) {
          const match = reference.dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
          if (match) parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
        }
      }
      finalPrompt = [
        "Generate exactly one cinematic 16:9 still image for a scene in a premium dark-fantasy film.",
        "Use the supplied character reference images as strict identity references. Preserve each visible character's face, hair, age, body proportions, clothing, armor, colors, and distinctive features. Do not redesign them.",
        "Scene title: " + scene.title,
        "Scene narration: " + scene.narration,
        "Scene visual direction: " + scene.visualPrompt,
        body.prompt ? "Additional direction from the director: " + body.prompt : "",
        "Create a coherent cinematic composition with clear foreground, midground and background, grounded medieval architecture, detailed environment, atmospheric volumetric lighting, dramatic but readable action, realistic anatomy, consistent costume design.",
        "No text, captions, logos, borders, or watermarks. Landscape 16:9."
      ].filter(Boolean).join("\n\n");
      parts.push({ text: finalPrompt });
    }

    if (imageProvider === "pollinations") {
      const pollinationsModel = aiSettings.imageModel;
      const width = body.targetType === "character" ? 768 : 1024;
      const height = body.targetType === "character" ? 1024 : 576;
      const imageUrl = new URL("https://gen.pollinations.ai/image/" + encodeURIComponent(finalPrompt));
      imageUrl.searchParams.set("model", pollinationsModel);
      imageUrl.searchParams.set("width", String(width));
      imageUrl.searchParams.set("height", String(height));
      const imageResponse = await fetch(imageUrl, {
        method: "GET",
        headers: { Authorization: "Bearer " + apiKey, Accept: "image/*, application/json" },
        cache: "no-store",
      });
      if (!imageResponse.ok) {
        const errorText = await imageResponse.text();
        let message = errorText;
        try {
          const parsed = JSON.parse(errorText) as { error?: { message?: string } | string; message?: string };
          message = typeof parsed.error === "string" ? parsed.error : parsed.error?.message || parsed.message || errorText;
        } catch {}
        return NextResponse.json({
          error: "Pollinations رفض توليد الصورة (" + imageResponse.status + "): " + message.slice(0, 700),
        }, { status: 502 });
      }
      const contentType = imageResponse.headers.get("content-type") || "image/jpeg";
      if (!contentType.startsWith("image/")) {
        return NextResponse.json({ error: "Pollinations رجّع استجابة ماشي صورة. تحقق من الموديل والمفتاح." }, { status: 502 });
      }
      const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
      const imageData = imageBuffer.toString("base64");
      const asset = await prisma.imageAsset.create({
        data: {
          projectId,
          sceneId,
          characterId,
          dataUrl: "data:" + contentType + ";base64," + imageData,
          mimeType: contentType,
          prompt: finalPrompt,
          model: "pollinations/" + pollinationsModel,
        },
        select: { id: true, dataUrl: true, prompt: true, model: true, mimeType: true, createdAt: true },
      });
      try { await ensureStudioStatsTable(); await prisma.studioStats.upsert({ where: { id: "global" }, create: { id: "global", imagesGenerated: 1 }, update: { imagesGenerated: { increment: 1 } } }); } catch (statsError) { console.error("Studio image counter update failed", statsError); }
      return NextResponse.json({ ok: true, asset }, { status: 201 });
    }

    if (imageProvider !== "gemini") {
      return NextResponse.json({ error: "IMAGE_PROVIDER خاصو يكون gemini أو pollinations." }, { status: 400 });
    }

    const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent";
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          imageConfig: { aspectRatio: body.targetType === "character" ? "3:4" : "16:9" },
        },
      }),
    });

    const payload = await response.json() as {
      candidates?: Array<{ content?: { parts?: Array<GeminiPart> }; finishReason?: string }>;
      error?: { message?: string };
      promptFeedback?: { blockReason?: string };
    };
    if (!response.ok) {
      return NextResponse.json({
        error: payload.error?.message || "فشل Gemini في توليد الصورة. تأكد من تفعيل النموذج وحصة API.",
      }, { status: 502 });
    }

    const generatedParts = payload.candidates?.[0]?.content?.parts || [];
    const imagePart = generatedParts.find((part) => part.inlineData?.data);
    const imageData = imagePart?.inlineData?.data;
    const mimeType = imagePart?.inlineData?.mimeType || "image/png";
    if (!imageData) {
      const reason = payload.promptFeedback?.blockReason || payload.candidates?.[0]?.finishReason;
      return NextResponse.json({
        error: reason
          ? "Gemini ما قدرش يولد هاد الصورة (" + reason + "). جرّب وصفاً آخر."
          : "Gemini رجع جواب بلا صورة. جرّب مرة أخرى أو تحقق من صلاحية نموذج الصور.",
      }, { status: 502 });
    }

    const asset = await prisma.imageAsset.create({
      data: {
        projectId,
        sceneId,
        characterId,
        dataUrl: "data:" + mimeType + ";base64," + imageData,
        mimeType,
        prompt: finalPrompt,
        model,
      },
      select: { id: true, dataUrl: true, prompt: true, model: true, mimeType: true, createdAt: true },
    });

    try { await prisma.studioStats.upsert({ where: { id: "global" }, create: { id: "global", imagesGenerated: 1 }, update: { imagesGenerated: { increment: 1 } } }); } catch (statsError) { console.error("Studio image counter update failed", statsError); }
    return NextResponse.json({ ok: true, asset }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "المعطيات غير صالحة." }, { status: 400 });
    }
    console.error("FramePilot image generation error", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "وقع خطأ أثناء توليد الصورة.",
    }, { status: 500 });
  }
}
