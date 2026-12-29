import { prisma } from "@/lib/prisma";

let ensurePromise: Promise<boolean> | null = null;

/**
 * Additive, idempotent metadata columns. Failure is non-blocking for the
 * existing script workflow; the full-story audio feature reports unavailable.
 */
export async function ensureFullStoryAudioColumns(): Promise<boolean> {
  if (!ensurePromise) {
    ensurePromise = (async () => {
      try {
        await prisma.$executeRawUnsafe('ALTER TABLE "Script" ADD COLUMN IF NOT EXISTS "fullAudioUrl" TEXT');
        await prisma.$executeRawUnsafe('ALTER TABLE "Script" ADD COLUMN IF NOT EXISTS "fullAudioMimeType" TEXT');
        await prisma.$executeRawUnsafe('ALTER TABLE "Script" ADD COLUMN IF NOT EXISTS "fullAudioName" TEXT');
        await prisma.$executeRawUnsafe('ALTER TABLE "Script" ADD COLUMN IF NOT EXISTS "fullAudioSource" TEXT');
        await prisma.$executeRawUnsafe('ALTER TABLE "Script" ADD COLUMN IF NOT EXISTS "fullAudioStatus" TEXT NOT NULL DEFAULT \'none\'');
        return true;
      } catch (error) {
        console.error("Full-story audio metadata bootstrap unavailable; normal scripts remain usable.", error);
        ensurePromise = null;
        return false;
      }
    })();
  }
  return ensurePromise;
}
