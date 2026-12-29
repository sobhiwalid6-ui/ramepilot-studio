import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensureFullStoryAudioColumns } from "@/lib/full-story-audio-schema";
type Context={params:Promise<{projectId:string}>};
const schema=z.object({title:z.string().trim().min(1).max(160),content:z.string().max(200000).optional()});
export async function GET(_req:Request,{params}:Context){const {projectId}=await params;try{await ensureFullStoryAudioColumns();const scripts=await prisma.script.findMany({where:{projectId},include:{paragraphs:{orderBy:{order:"asc"},include:{character:true}}},orderBy:{updatedAt:"desc"}});return NextResponse.json({scripts});}catch(error){console.error(error);return NextResponse.json({error:"تعذر تحميل مكتبة السكريبتات"},{status:503});}}
export async function POST(req:Request,{params}:Context){const {projectId}=await params;try{await ensureFullStoryAudioColumns();const body=schema.parse(await req.json());const script=await prisma.script.create({data:{...body,projectId},include:{paragraphs:true}});return NextResponse.json({script},{status:201});}catch(error){console.error(error);return NextResponse.json({error:"تعذر إنشاء السكريبت"},{status:400});}}
