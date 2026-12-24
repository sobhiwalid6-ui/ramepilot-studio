import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_req: Request, { params }: Context) {
  const { projectId } = await params;
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true, aiBudgetUsd: true } });
  if (!project) return NextResponse.json({ error: "المشروع غير موجود" }, { status: 404 });
  const [totals, recent] = await Promise.all([
    prisma.aiUsage.aggregate({ where: { projectId }, _sum: { inputTokens: true, outputTokens: true, totalTokens: true, estimatedCostUsd: true }, _count: { id: true } }),
    prisma.aiUsage.findMany({ where: { projectId }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, model: true, inputTokens: true, outputTokens: true, totalTokens: true, estimatedCostUsd: true, operation: true, createdAt: true } })
  ]);
  const spentUsd = totals._sum.estimatedCostUsd || 0;
  return NextResponse.json({
    budgetUsd: project.aiBudgetUsd,
    spentUsd,
    remainingBudgetUsd: Math.max(0, project.aiBudgetUsd - spentUsd),
    inputTokens: totals._sum.inputTokens || 0,
    outputTokens: totals._sum.outputTokens || 0,
    totalTokens: totals._sum.totalTokens || 0,
    operations: totals._count.id,
    recent
  });
}

export async function PATCH(req: Request, { params }: Context) {
  const { projectId } = await params;
  try {
    const { budgetUsd } = z.object({ budgetUsd: z.number().min(0.1).max(10000) }).parse(await req.json());
    const project = await prisma.project.update({ where: { id: projectId }, data: { aiBudgetUsd: budgetUsd }, select: { aiBudgetUsd: true } });
    return NextResponse.json({ ok: true, budgetUsd: project.aiBudgetUsd });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: "الميزانية خاصها تكون بين 0.1 و10000 دولار." }, { status: 400 });
    return NextResponse.json({ error: "تعذر تحديث الميزانية" }, { status: 500 });
  }
}
