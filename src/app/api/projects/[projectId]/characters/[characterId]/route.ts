import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
type Ctx={params:Promise<{projectId:string;characterId:string}>};
const schema=z.object({name:z.string().trim().min(1).max(100).optional(),description:z.string().max(5000).optional(),visualBible:z.string().max(10000).optional(),voiceProfile:z.string().max(5000).optional(),voiceId:z.string().max(200).optional()});
export async function PATCH(req:Request,{params}:Ctx){const {projectId,characterId}=await params;try{const data=schema.parse(await req.json());const character=await prisma.character.update({where:{id:characterId,projectId},data});return NextResponse.json({character});}catch{return NextResponse.json({error:"تعذر تحديث الشخصية"},{status:400});}}
export async function DELETE(_req:Request,{params}:Ctx){const {projectId,characterId}=await params;try{await prisma.character.delete({where:{id:characterId,projectId}});return NextResponse.json({ok:true});}catch{return NextResponse.json({error:"تعذر حذف الشخصية"},{status:404});}}