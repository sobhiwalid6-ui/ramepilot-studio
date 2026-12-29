CREATE TABLE "StudioStats" (
  "id" TEXT NOT NULL DEFAULT 'global',
  "projectsCreated" INTEGER NOT NULL DEFAULT 0,
  "projectsDeleted" INTEGER NOT NULL DEFAULT 0,
  "imagesGenerated" INTEGER NOT NULL DEFAULT 0,
  "imagesDeleted" INTEGER NOT NULL DEFAULT 0,
  "charactersCreated" INTEGER NOT NULL DEFAULT 0,
  "charactersDeleted" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StudioStats_pkey" PRIMARY KEY ("id")
);
