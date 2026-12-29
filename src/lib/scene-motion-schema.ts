import { prisma } from "@/lib/prisma";

let sceneMotionSchemaReady: Promise<void> | null = null;

/**
 * Adds only the three optional scene-render preference columns to the
 * existing Scene table. Safe to call repeatedly and does not touch scene data.
 */
export function ensureSceneMotionColumns(): Promise<void> {
  if (!sceneMotionSchemaReady) {
    sceneMotionSchemaReady = (async () => {
      await prisma.$executeRaw`ALTER TABLE "Scene" ADD COLUMN IF NOT EXISTS "motionMode" TEXT NOT NULL DEFAULT 'cinematic'`;
      await prisma.$executeRaw`ALTER TABLE "Scene" ADD COLUMN IF NOT EXISTS "durationMode" TEXT NOT NULL DEFAULT 'match_audio'`;
      await prisma.$executeRaw`ALTER TABLE "Scene" ADD COLUMN IF NOT EXISTS "durationSeconds" DOUBLE PRECISION NOT NULL DEFAULT 6`;
    })().catch((error) => {
      sceneMotionSchemaReady = null;
      throw error;
    });
  }
  return sceneMotionSchemaReady;
}
