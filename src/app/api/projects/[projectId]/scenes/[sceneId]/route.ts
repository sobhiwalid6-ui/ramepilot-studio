import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensureSceneMotionColumns } from "@/lib/scene-motion-schema";
type Ctx={params:Promise<{projectId:string;sceneId:string}>};
const schema=z.object({title:z.string().trim().min(1).max(160).optional(),narration:z.string().max(50000).optional(),visualPrompt:z.string().max(10000).optional(),order:z.number().int().nonnegative().optional(),status:z.string().max(30).optional(),motionMode:z.enum(["cinematic","ai_full","smart"]).optional(),durationMode:z.enum(["match_audio","manual"]).optional(),durationSeconds:z.number().min(1).max(120).optional()});
export async function PATCH(req:Request,{params}:Ctx){const {projectId,sceneId}=await params;try{await ensureSceneMotionColumns();const data=schema.parse(await req.json());const scene=await prisma.scene.update({where:{id:sceneId,projectId},data});return NextResponse.json({scene});}catch{return NextResponse.json({error:"تعذر تحديث المشهد"},{status:400});}}
export async function DELETE(_req:Request,{params}:Ctx){const {projectId,sceneId}=await params;try{await ensureSceneMotionColumns();await prisma.scene.delete({where:{id:sceneId,projectId}});return NextResponse.json({ok:true});}catch{return NextResponse.json({error:"تعذر حذف المشهد"},{status:404});}}