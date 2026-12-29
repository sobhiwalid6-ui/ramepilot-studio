import { prisma } from "@/lib/prisma";

let studioStatsTableReady: Promise<void> | null = null;

/**
 * Creates only the additive studio-wide counters table in the app's existing
 * PostgreSQL database. No existing project/media tables are altered.
 */
export function ensureStudioStatsTable(): Promise<void> {
  if (!studioStatsTableReady) {
    studioStatsTableReady = prisma.$executeRaw`
      CREATE TABLE IF NOT EXISTS "StudioStats" (
        "id" TEXT NOT NULL DEFAULT 'global',
        "projectsCreated" INTEGER NOT NULL DEFAULT 0,
        "projectsDeleted" INTEGER NOT NULL DEFAULT 0,
        "imagesGenerated" INTEGER NOT NULL DEFAULT 0,
        "imagesDeleted" INTEGER NOT NULL DEFAULT 0,
        "charactersCreated" INTEGER NOT NULL DEFAULT 0,
        "charactersDeleted" INTEGER NOT NULL DEFAULT 0,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "StudioStats_pkey" PRIMARY KEY ("id")
      )
    `.then(() => undefined).catch((error) => {
      studioStatsTableReady = null;
      throw error;
    });
  }
  return studioStatsTableReady;
}
