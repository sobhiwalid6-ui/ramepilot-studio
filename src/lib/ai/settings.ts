import { prisma } from "@/lib/prisma";

export type TextProvider = "gemini" | "openai" | "anthropic";
export type ImageProvider = "pollinations" | "gemini";
export type AudioProvider = "hakim";

export type ResolvedAISettings = {
  textProvider: TextProvider;
  textModel: string;
  imageProvider: ImageProvider;
  imageModel: string;
  audioProvider: AudioProvider;
  audioModel: string;
};

export async function getAISettings(): Promise<ResolvedAISettings> {
  const saved = await prisma.aISettings.findUnique({ where: { id: "global" } });
  return {
    textProvider: (saved?.textProvider || process.env.AI_PROVIDER || "gemini") as TextProvider,
    textModel: saved?.textModel || (process.env.AI_PROVIDER === "openai" ? process.env.OPENAI_MODEL : process.env.AI_PROVIDER === "anthropic" ? process.env.ANTHROPIC_MODEL : process.env.GEMINI_MODEL) || (process.env.AI_PROVIDER === "openai" ? "gpt-4.1-mini" : process.env.AI_PROVIDER === "anthropic" ? "claude-3-5-sonnet-latest" : "gemini-2.5-flash"),
    imageProvider: (saved?.imageProvider || process.env.IMAGE_PROVIDER || "pollinations") as ImageProvider,
    imageModel: saved?.imageModel || (process.env.IMAGE_PROVIDER === "gemini" ? process.env.GEMINI_IMAGE_MODEL : process.env.POLLINATIONS_IMAGE_MODEL) || (process.env.IMAGE_PROVIDER === "gemini" ? "gemini-2.5-flash-image" : "flux"),
    audioProvider: (saved?.audioProvider || "hakim") as AudioProvider,
    audioModel: saved?.audioModel || process.env.HAKIM_TTS_MODEL || "hakim-fast-v1",
  };
}
