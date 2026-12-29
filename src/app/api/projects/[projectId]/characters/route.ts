import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensureStudioStatsTable } from "@/lib/studio-stats";
const schema=z.object({name:z.string().trim().min(1).max(100),description:z.string().max(5000).optional(),visualBible:z.string().max(10000).optional(),voiceProfile:z.string().max(5000).optional(),voiceId:z.string().max(200).optional()});
type Context={params:Promise<{projectId:string}>};
export async function GET(_req:Request,{params}:Context){const {projectId}=await params;try{const characters=await prisma.character.findMany({where:{projectId},orderBy:{createdAt:"asc"}});return NextResponse.json({characters});}catch{return NextResponse.json({error:"تعذر تحميل الشخصيات"},{status:503});}}
export async function POST(req:Request,{params}:Context){const {projectId}=await params;try{const body=schema.parse(await req.json());const character=await prisma.character.create({data:{...body,projectId}});try{await ensureStudioStatsTable();await prisma.studioStats.upsert({where:{id:"global"},create:{id:"global",charactersCreated:1},update:{charactersCreated:{increment:1}}});}catch(statsError){console.error("Studio character counter update failed",statsError);}return NextResponse.json({character},{status:201});}catch{return NextResponse.json({error:"تعذر إضافة الشخصية"},{status:400});}}