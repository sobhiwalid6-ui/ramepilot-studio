import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensureFullStoryAudioColumns } from "@/lib/full-story-audio-schema";
type Context={params:Promise<{projectId:string;scriptId:string}>};
const schema=z.object({title:z.string().trim().min(1).max(160).optional(),content:z.string().max(200000).optional()});
export async function PATCH(req:Request,{params}:Context){const {projectId,scriptId}=await params;try{await ensureFullStoryAudioColumns();const body=schema.parse(await req.json());const found=await prisma.script.findFirst({where:{id:scriptId,projectId}});if(!found)return NextResponse.json({error:"السكريبت غير موجود"},{status:404});const script=await prisma.script.update({where:{id:scriptId},data:body,include:{paragraphs:{orderBy:{order:"asc"},include:{character:true}}}});return NextResponse.json({script});}catch(error){console.error(error);return NextResponse.json({error:"تعذر حفظ السكريبت"},{status:400});}}
export async function DELETE(_req:Request,{params}:Context){const {projectId,scriptId}=await params;try{await ensureFullStoryAudioColumns();const result=await prisma.script.deleteMany({where:{id:scriptId,projectId}});if(!result.count)return NextResponse.json({error:"السكريبت غير موجود"},{status:404});return NextResponse.json({ok:true});}catch{return NextResponse.json({error:"تعذر حذف السكريبت"},{status:400});}}
