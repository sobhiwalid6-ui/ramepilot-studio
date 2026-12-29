import { prisma } from "@/lib/prisma";

let ensurePromise: Promise<void> | null = null;

/**
 * Additive, idempotent compatibility columns for projects created before
 * full-story audio was introduced. No existing script or paragraph is changed.
 */
export async function ensureFullStoryAudioColumns() {
  if (!ensurePromise) {
    ensurePromise = (async () => {
      await prisma.$executeRawUnsafe('ALTER TABLE "Script" ADD COLUMN IF NOT EXISTS "fullAudioUrl" TEXT');
      await prisma.$executeRawUnsafe('ALTER TABLE "Script" ADD COLUMN IF NOT EXISTS "fullAudioMimeType" TEXT');
      await prisma.$executeRawUnsafe('ALTER TABLE "Script" ADD COLUMN IF NOT EXISTS "fullAudioName" TEXT');
      await prisma.$executeRawUnsafe('ALTER TABLE "Script" ADD COLUMN IF NOT EXISTS "fullAudioSource" TEXT');
      await prisma.$executeRawUnsafe('ALTER TABLE "Script" ADD COLUMN IF NOT EXISTS "fullAudioStatus" TEXT NOT NULL DEFAULT \'none\'');
    })().catch((error) => {
      ensurePromise = null;
      throw error;
    });
  }
  return ensurePromise;
}
