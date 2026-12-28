import { prisma } from "@/lib/prisma";

export type TextProvider = "gemini" | "openai" | "anthropic";
export type ImageProvider = "pollinations" | "gemini";
export type AudioProvider = "hakim" | "manus";

export type ResolvedAISettings = {
  textProvider: TextProvider;
  textModel: string;
  imageProvider: ImageProvider;
  imageModel: string;
  audioProvider: AudioProvider;
  audioModel: string;
};

const fixedModels = {
  text: { gemini: "gemini-3.5-flash-lite", openai: "gpt-4.1-mini", anthropic: "claude-3-5-sonnet-latest" },
  image: { pollinations: "flux", gemini: "gemini-2.5-flash-image" },
  audio: { hakim: "hakim-fast-v1", manus: "manus-agent-v2" },
} as const;

export async function getAISettings(): Promise<ResolvedAISettings> {
  const saved = await prisma.aISettings.findUnique({ where: { id: "global" } });
  const textProvider = (saved?.textProvider || process.env.AI_PROVIDER || "gemini") as TextProvider;
  const imageProvider = (saved?.imageProvider || process.env.IMAGE_PROVIDER || "pollinations") as ImageProvider;
  const audioProvider = (saved?.audioProvider === "manus" ? "manus" : "hakim") as AudioProvider;

  return {
    textProvider,
    textModel: fixedModels.text[textProvider],
    imageProvider,
    imageModel: fixedModels.image[imageProvider],
    audioProvider,
    audioModel: fixedModels.audio[audioProvider],
  };
}
