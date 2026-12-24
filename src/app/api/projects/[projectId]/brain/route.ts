import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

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
    }).parse(await req.json());

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
    const provider = (process.env.AI_PROVIDER || (process.env.OPENROUTER_API_KEY ? "openrouter" : "openai")).toLowerCase();
    const isOpenRouter = provider === "openrouter";
    const apiKey = isOpenRouter ? process.env.OPENROUTER_API_KEY : process.env.OPENAI_API_KEY;
    if (!apiKey) {
      const keyName = isOpenRouter ? "OPENROUTER_API_KEY" : "OPENAI_API_KEY";
      return NextResponse.json({ error: "خاصك تزيد " + keyName + " فـ Vercel Environment Variables ومن بعد تعاود Deploy." }, { status: 503 });
    }

    const system = [
      "You are FramePilot Central Brain, an expert showrunner, screenwriter, story editor, character designer and production planner.",
      "Create original, coherent, production-ready story packages. Preserve cause and effect, character continuity, chronology and emotional arcs.",
      "Write the complete script in the requested language. Do not summarize the script. Make scenes in chronological order. Each scene must contain 2-6 meaningful narration/dialogue paragraphs.",
      "Every paragraph speakerName must be either an exact character name from characters or the literal 'الراوي'. If a character speaks, use their exact name.",
      "Character visualBible must be a detailed stable appearance prompt with age range, face, hair, body, clothing, palette and distinctive features. voiceProfile must describe voice, tone, pace and delivery.",
      "Each scene visualPrompt must be a cinematic image-generation prompt, 16:9, include environment, subjects, action, camera, lighting and mood, and avoid text/watermarks.",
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
      "Create a complete story package: full script, synopsis, character bible, scene breakdown, paragraphs with speakers, visual prompts and voice profiles."
    ].join("\n\n");

    const model = isOpenRouter
      ? (process.env.OPENROUTER_MODEL || "openai/gpt-4.1-mini")
      : (process.env.OPENAI_MODEL || "gpt-4.1-mini");
    const inputRate = Number(process.env.AI_INPUT_USD_PER_1M ?? process.env.OPENAI_INPUT_USD_PER_1M ?? (model.includes("gpt-4.1-mini") ? "0.40" : "0"));
    const outputRate = Number(process.env.AI_OUTPUT_USD_PER_1M ?? process.env.OPENAI_OUTPUT_USD_PER_1M ?? (model.includes("gpt-4.1-mini") ? "1.60" : "0"));
    const priorUsage = await prisma.aiUsage.aggregate({ where: { projectId }, _sum: { estimatedCostUsd: true } });
    const spentBefore = priorUsage._sum.estimatedCostUsd || 0;
    if (inputRate > 0 && outputRate > 0 && spentBefore >= project.aiBudgetUsd) {
      return NextResponse.json({ error: "وصلتي للميزانية المحددة لهذا المشروع. زيد الحد من لوحة استهلاك الذكاء الاصطناعي قبل طلب جديد." }, { status: 429 });
    }

    const endpoint = isOpenRouter
      ? "https://openrouter.ai/api/v1/chat/completions"
      : "https://api.openai.com/v1/responses";
    const requestBody = isOpenRouter
      ? {
          model,
          messages: [{ role: "system", content: system }, { role: "user", content: user }],
          response_format: { type: "json_schema", json_schema: { name: outputFormat.name, strict: true, schema: outputFormat.schema } },
          provider: { require_parameters: true },
          max_tokens: 16000
        }
      : {
          model,
          input: [{ role: "system", content: system }, { role: "user", content: user }],
          text: { format: outputFormat },
          max_output_tokens: 16000,
          store: false
        };
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + apiKey,
        ...(isOpenRouter ? { "HTTP-Referer": process.env.OPENROUTER_SITE_URL || "https://ramepilot-studio.vercel.app", "X-Title": "FramePilot Studio", "X-OpenRouter-App-Visibility": "hidden" } : {})
      },
      body: JSON.stringify(requestBody),
    });

    type UnifiedApiPayload = {
      output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
      choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }> } }>;
      usage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number; prompt_tokens?: number; completion_tokens?: number };
      error?: { message?: string } | string;
    };
    const payload: UnifiedApiPayload = await response.json();
    if (!response.ok) {
      console.error("AI provider error", { provider, payload });
      const errorMessage = typeof payload.error === "string" ? payload.error : payload.error?.message;
      return NextResponse.json({ error: errorMessage || "فشل الاتصال بخدمة الذكاء الاصطناعي" }, { status: 502 });
    }
    const usage = payload.usage;
    const inputTokens = usage?.input_tokens ?? usage?.prompt_tokens ?? 0;
    const outputTokens = usage?.output_tokens ?? usage?.completion_tokens ?? 0;
    const totalTokens = usage?.total_tokens ?? inputTokens + outputTokens;
    const estimatedCostUsd = (inputTokens * inputRate + outputTokens * outputRate) / 1_000_000;
    if (totalTokens > 0) {
      await prisma.aiUsage.create({ data: { projectId, model: provider + ":" + model, inputTokens, outputTokens, totalTokens, estimatedCostUsd, operation: "central_brain" } });
    }
    const openRouterContent = payload.choices?.[0]?.message?.content;
    const outputText = typeof openRouterContent === "string"
      ? openRouterContent
      : Array.isArray(openRouterContent)
        ? openRouterContent.find((item) => item.type === "text")?.text
        : payload.output?.flatMap((item) => item.content ?? []).find((item) => item.type === "output_text")?.text;
    if (!outputText) return NextResponse.json({ error: "الذكاء الاصطناعي ما رجعش نتيجة مكتملة. جرّب طلب أقصر." }, { status: 502 });
    const parsed = resultSchema.parse(JSON.parse(outputText));

    const saved = await prisma.$transaction(async (tx) => {
      const script = await tx.script.create({
        data: { projectId, title: parsed.title, content: parsed.script }
      });
      const characters = await Promise.all(parsed.characters.map((c) => tx.character.create({
        data: { projectId, name: c.name, description: c.description, visualBible: c.visualBible, voiceProfile: c.voiceProfile }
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
      return { scriptId: script.id, characters: characters.length, scenes: scenes.length, paragraphs: paragraphOrder };
    });

    return NextResponse.json({ ok: true, premise: parsed.premise, synopsis: parsed.synopsis, ...saved }, { status: 201 });
  } catch (error) {
    console.error("FramePilot brain error", error);
    if (error instanceof z.ZodError) return NextResponse.json({ error: "المعطيات غير صالحة: " + error.issues.map((i) => i.message).join("، ") }, { status: 400 });
    return NextResponse.json({ error: error instanceof Error ? error.message : "وقع خطأ أثناء بناء المشروع" }, { status: 500 });
  }
}
