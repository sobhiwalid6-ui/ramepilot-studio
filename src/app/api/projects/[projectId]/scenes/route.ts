import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensureSceneMotionColumns } from "@/lib/scene-motion-schema";
const schema=z.object({title:z.string().trim().min(1).max(160),narration:z.string().optional(),visualPrompt:z.string().optional(),order:z.number().int().nonnegative().optional(),motionMode:z.enum(["cinematic","ai_full","smart"]).optional(),durationMode:z.enum(["match_audio","manual"]).optional(),durationSeconds:z.number().min(1).max(120).optional()});
type Context={params:Promise<{projectId:string}>};
export async function GET(_req:Request,{params}:Context){const {projectId}=await params;try{await ensureSceneMotionColumns();const scenes=await prisma.scene.findMany({where:{projectId},orderBy:{order:"asc"}});return NextResponse.json({scenes});}catch{return NextResponse.json({error:"Database unavailable"},{status:503});}}
export async function POST(req:Request,{params}:Context){const {projectId}=await params;try{await ensureSceneMotionColumns();const body=schema.parse(await req.json());const scene=await prisma.scene.create({data:{...body,projectId}});return NextResponse.json({scene},{status:201});}catch{return NextResponse.json({error:"Invalid scene data or project not found"},{status:400});}}