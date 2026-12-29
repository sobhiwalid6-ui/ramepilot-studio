import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensureStudioStatsTable } from "@/lib/studio-stats";
import { ensureSceneMotionColumns } from "@/lib/scene-motion-schema";
import { getAISettings } from "@/lib/ai/settings";
import { GoogleGenAI } from "@google/genai";

type Context = { params: Promise<{ projectId: string }> };

const resultSchema = z.object({
  title: z.string(),
  premise: z.string(),
  synopsis: z.string(),
  script: z.string(),
  characters: z.array(z.object({
    name: z.string(),
    description: z.string(),
    visualBible: z.string(),
    voiceProfile: z.string(),
  })),
  scenes: z.array(z.object({
    title: z.string(),
    narration: z.string(),
    visualPrompt: z.string(),
    paragraphs: z.array(z.object({
      text: z.string(),
      speakerName: z.string(),
    })),
  })),
});

const outputFormat = {
  type: "json_schema",
  name: "framepilot_story_blueprint",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      title: { type: "string" },
      premise: { type: "string" },
      synopsis: { type: "string" },
      script: { type: "string" },
      characters: { type: "array", items: { type: "object", additionalProperties: false, properties: {
        name: { type: "string" }, description: { type: "string" }, visualBible: { type: "string" }, voiceProfile: { type: "string" }
      }, required: ["name", "description", "visualBible", "voiceProfile"] } },
      scenes: { type: "array", items: { type: "object", additionalProperties: false, properties: {
        title: { type: "string" }, narration: { type: "string" }, visualPrompt: { type: "string" },
        paragraphs: { type: "array", items: { type: "object", additionalProperties: false, properties: {
          text: { type: "string" }, speakerName: { type: "string" }
        }, required: ["text", "speakerName"] } }
      }, required: ["title", "narration", "visualPrompt", "paragraphs"] } }
    },
    required: ["title", "premise", "synopsis", "script", "characters", "scenes"]
  }
};

export async function POST(req: Request, { params }: Context) {
  const { projectId } = await params;
  try {
    const body = z.object({
      idea: z.string().trim().min(10).max(12000),
      language: z.string().trim().min(2).max(40).default("Arabic"),
      style: z.string().trim().max(500).default("cinematic storytelling"),
      targetMinutes: z.number().int().min(1).max(180).default(15),
      mode: z.enum(["full_package", "script_only"]).default("full_package"),
    }).parse(await req.json());

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    const aiSettings = await getAISettings();
    const provider = aiSettings.textProvider;
    const isGemini = provider === "gemini";
    const isAnthropic = provider === "anthropic";
    const apiKey = isGemini ? process.env.GEMINI_API_KEY : isAnthropic ? process.env.ANTHROPIC_API_KEY : process.env.OPENAI_API_KEY;
    if (!apiKey) {
      const keyName = isGemini ? "GEMINI_API_KEY" : isAnthropic ? "ANTHROPIC_API_KEY" : "OPENAI_API_KEY";
      return NextResponse.json({ error: "خاصك تهيّأ " + keyName + " فإعدادات الخادم قبل اختيار هاد المزوّد." }, { status: 503 });
    }

    const system = [
      "You are FramePilot Central Brain, an expert showrunner, screenwriter, story editor, character designer and production planner.",
      "Create original, coherent, production-ready story packages directly from the user brief and the complete script you write. The script is the single source of truth for every character and scene. Preserve cause and effect, character continuity, chronology and emotional arcs.",
      "Derive characters only from actual named, recurring, visually present story characters in the script. Do not invent characters, visual details, locations, props, events or scenes unsupported by the script. Never include the narrator (الراوي) as a character: the narrator is voice-only, has no appearance, visualBible, portrait or image reference.",
      ...(body.mode === "script_only" ? ["SCRIPT-ONLY MODE: create only the complete polished script. Return empty characters and scenes arrays. Do not create scene breakdown, character profiles, paragraphs, or image prompts."] : []),
      "Write the complete script first, then derive the scene breakdown and character list from that exact script. Do not summarize or contradict it. Make scenes chronological and cover actual script events without adding unrelated scenes. Each scene must contain 2-6 meaningful narration/dialogue paragraphs. Scene visualPrompt must describe only the actual place, time, characters, actions, clothing and objects established by that scene; never impose a preset genre, culture, era, costume or setting.",
      "Every paragraph speakerName must be either an exact visible story character name from characters or the literal 'الراوي'. Narration is attributed to 'الراوي' only and must never create a narrator character.",
      "For each real story character, visualBible describes a stable appearance using only details grounded in the script; do not impose a default style or invent identity details. Do NOT create character-specific voice identities; set every character voiceProfile to an empty string because the whole project uses one shared narrator voice.",
      "Each scene visualPrompt must be a script-faithful image direction, 16:9, describing the actual environment, visible subjects, action, camera framing, lighting and mood supported by the script. Do not add generic dark-fantasy, medieval or other preset visual language unless the script establishes it. Avoid text/watermarks.",
      "Keep scene narration consistent with the complete script. Return only data matching the JSON schema."
    ].join(" ");

    const user = [
      "PROJECT CONTEXT:",
      "Project title: " + project.title,
      "Project description: " + (project.description || "Not provided"),
      "Existing project kind: " + project.kind,
      "USER CREATIVE BRIEF:",
      body.idea,
      "LANGUAGE: " + body.language,
      "STYLE: " + body.style,
      "TARGET DURATION: approximately " + body.targetMinutes + " minutes.",
      body.mode === "script_only" ? "Create only a complete, polished, coherent script in continuous story form. Return empty characters and scenes arrays. Do not split into scenes or paragraphs and do not create character profiles." : "Create a complete story package: full script, synopsis, character visual bible, scene breakdown, paragraphs with speaker attribution, visual prompts, and no per-character voice profiles. All spoken content uses the single shared project narrator voice."
    ].join("\n\n");

    const model = provider === "gemini" ? "gemini-3.5-flash-lite" : aiSettings.textModel;
    const defaultInputRate = provider === "openai" && model.includes("gpt-4.1-mini") ? "0.40" : "0";
    const defaultOutputRate = provider === "openai" && model.includes("gpt-4.1-mini") ? "1.60" : "0";
    const inputRate = Number(process.env.AI_INPUT_USD_PER_1M ?? (provider === "openai" ? process.env.OPENAI_INPUT_USD_PER_1M : provider === "anthropic" ? process.env.ANTHROPIC_INPUT_USD_PER_1M : process.env.GEMINI_INPUT_USD_PER_1M) ?? defaultInputRate);
    const outputRate = Number(process.env.AI_OUTPUT_USD_PER_1M ?? (provider === "openai" ? process.env.OPENAI_OUTPUT_USD_PER_1M : provider === "anthropic" ? process.env.ANTHROPIC_OUTPUT_USD_PER_1M : process.env.GEMINI_OUTPUT_USD_PER_1M) ?? defaultOutputRate);
    const priorUsage = await prisma.aiUsage.aggregate({ where: { projectId }, _sum: { estimatedCostUsd: true } });
    const spentBefore = priorUsage._sum.estimatedCostUsd || 0;
    if (inputRate > 0 && outputRate > 0 && spentBefore >= project.aiBudgetUsd) {
      return NextResponse.json({ error: "وصلتي للميزانية المحددة لهذا المشروع. زيد الحد من لوحة استهلاك الذكاء الاصطناعي قبل طلب جديد." }, { status: 429 });
    }

    const geminiResponseSchema = {
      type: "object",
      properties: {
        title: { type: "string" },
        premise: { type: "string" },
        synopsis: { type: "string" },
        script: { type: "string" },
        characters: {
          type: "array",
          items: { type: "object", properties: {
            name: { type: "string" }, description: { type: "string" },
            visualBible: { type: "string" }, voiceProfile: { type: "string" }
          }, required: ["name", "description", "visualBible", "voiceProfile"] }
        },
        scenes: {
          type: "array",
          items: { type: "object", properties: {
            title: { type: "string" }, narration: { type: "string" }, visualPrompt: { type: "string" },
            paragraphs: { type: "array", items: { type: "object", properties: {
              text: { type: "string" }, speakerName: { type: "string" }
            }, required: ["text", "speakerName"] } }
          }, required: ["title", "narration", "visualPrompt", "paragraphs"] }
        }
      },
      required: ["title", "premise", "synopsis", "script", "characters", "scenes"]
    };

    let outputText: string | undefined;
    let inputTokens = 0;
    let outputTokens = 0;
    let totalTokens = 0;

    if (isGemini) {
      const ai = new GoogleGenAI({ apiKey });
      const interaction = await ai.interactions.create({
        model,
        system_instruction: system,
        input: user,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: geminiResponseSchema
        },
        store: false
      });
      outputText = interaction.output_text || undefined;
      const usage = (interaction as unknown as { usage?: { total_input_tokens?: number; total_output_tokens?: number; input_tokens?: number; output_tokens?: number; total_tokens?: number } }).usage;
      inputTokens = usage?.total_input_tokens ?? usage?.input_tokens ?? 0;
      outputTokens = usage?.total_output_tokens ?? usage?.output_tokens ?? 0;
      totalTokens = usage?.total_tokens ?? inputTokens + outputTokens;
    } else {
      const endpoint = isAnthropic ? "https://api.anthropic.com/v1/messages" : "https://api.openai.com/v1/responses";
      const requestBody = isAnthropic
        ? { model, system: system + " Return only valid JSON matching the requested story blueprint schema.", messages: [{ role: "user", content: user }], max_tokens: 16000 }
        : { model, input: [{ role: "system", content: system }, { role: "user", content: user }], text: { format: outputFormat }, max_output_tokens: 16000, store: false };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(isAnthropic ? { "x-api-key": apiKey, "anthropic-version": "2023-06-01" } : { Authorization: "Bearer " + apiKey })
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(120000),
        cache: "no-store"
      });
      type UnifiedApiPayload = {
        output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
        usage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number };
        content?: Array<{ type?: string; text?: string }>;
        error?: { message?: string } | string;
      };
      const payload: UnifiedApiPayload = await response.json();
      if (!response.ok) {
        console.error("AI provider error", { provider, payload });
        const errorMessage = typeof payload.error === "string" ? payload.error : payload.error?.message;
        return NextResponse.json({ error: errorMessage || "فشل الاتصال بخدمة الذكاء الاصطناعي" }, { status: 502 });
      }
      inputTokens = payload.usage?.input_tokens ?? 0;
      outputTokens = payload.usage?.output_tokens ?? 0;
      totalTokens = payload.usage?.total_tokens ?? inputTokens + outputTokens;
      outputText = isAnthropic
        ? payload.content?.find((item) => item.type === "text")?.text
        : payload.output?.flatMap((item) => item.content ?? []).find((item) => item.type === "output_text")?.text;
    }
    const estimatedCostUsd = (inputTokens * inputRate + outputTokens * outputRate) / 1_000_000;
    if (totalTokens > 0) {
      await prisma.aiUsage.create({ data: { projectId, model: provider + ":" + model, inputTokens, outputTokens, totalTokens, estimatedCostUsd, operation: "central_brain" } });
    }
    if (!outputText) return NextResponse.json({ error: "الذكاء الاصطناعي ما رجعش نتيجة مكتملة. جرّب طلب أقصر." }, { status: 502 });
    const parsed = resultSchema.parse(JSON.parse(outputText));
    parsed.characters = parsed.characters.filter((character) => {
      const normalizedName = character.name.replace(/[\u0640]/g, "").trim().replace(/\s+/g, " ");
      return normalizedName !== "الراوي" && normalizedName !== "راوي";
    });

    if (body.mode === "script_only") {
      const script = await prisma.script.create({ data: { projectId, title: parsed.title, content: parsed.script } });
      return NextResponse.json({ ok: true, mode: "script_only", premise: parsed.premise, synopsis: parsed.synopsis, scriptId: script.id, title: script.title, characters: 0, scenes: 0, paragraphs: 0 }, { status: 201 });
    }

    await ensureSceneMotionColumns();
    const saved = await prisma.$transaction(async (tx) => {
      const script = await tx.script.create({
        data: { projectId, title: parsed.title, content: parsed.script }
      });
      const characters = await Promise.all(parsed.characters.map((c) => tx.character.create({
        data: { projectId, name: c.name, description: c.description, visualBible: c.visualBible, voiceProfile: "" }
      })));
      const characterIds = new Map(characters.map((c) => [c.name, c.id]));
      const scenes = await Promise.all(parsed.scenes.map((s, index) => tx.scene.create({
        data: { projectId, title: s.title, narration: s.narration, visualPrompt: s.visualPrompt, order: index }
      })));
      let paragraphOrder = 0;
      for (let sceneIndex = 0; sceneIndex < parsed.scenes.length; sceneIndex++) {
        const scene = parsed.scenes[sceneIndex];
        for (const paragraph of scene.paragraphs) {
          await tx.scriptParagraph.create({
            data: {
              scriptId: script.id,
              order: paragraphOrder++,
              text: paragraph.text,
              characterId: characterIds.get(paragraph.speakerName) || null,
              sceneId: scenes[sceneIndex].id,
              status: "draft"
            }
          });
        }
      }
      return { scriptId: script.id, characterIds: characters.map((item) => item.id), sceneIds: scenes.map((item) => item.id), characters: characters.length, scenes: scenes.length, paragraphs: paragraphOrder };
    });

    try { if (saved.characters > 0) { await ensureStudioStatsTable(); await prisma.studioStats.upsert({ where: { id: "global" }, create: { id: "global", charactersCreated: saved.characters }, update: { charactersCreated: { increment: saved.characters } } }); } } catch (statsError) { console.error("Central Brain character counter update failed", statsError); }

    return NextResponse.json({ ok: true, premise: parsed.premise, synopsis: parsed.synopsis, ...saved }, { status: 201 });
  } catch (error) {
    console.error("FramePilot brain error", error);
    if (error instanceof z.ZodError) return NextResponse.json({ error: "المعطيات غير صالحة: " + error.issues.map((i) => i.message).join("، ") }, { status: 400 });
    return NextResponse.json({ error: error instanceof Error ? error.message : "وقع خطأ أثناء بناء المشروع" }, { status: 500 });
  }
}
