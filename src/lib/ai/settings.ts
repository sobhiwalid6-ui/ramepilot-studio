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
    textModel: saved?.textModel || process.env.GEMINI_MODEL || "gemini-2.5-flash",
    imageProvider: (saved?.imageProvider || process.env.IMAGE_PROVIDER || "pollinations") as ImageProvider,
    imageModel: saved?.imageModel || process.env.POLLINATIONS_IMAGE_MODEL || "flux",
    audioProvider: (saved?.audioProvider || "hakim") as AudioProvider,
    audioModel: saved?.audioModel || process.env.HAKIM_TTS_MODEL || "hakim-fast-v1",
  };
}
