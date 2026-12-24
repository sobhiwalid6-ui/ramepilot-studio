import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
type Context={params:Promise<{projectId:string;scriptId:string}>};
const schema=z.object({text:z.string().max(20000).optional(),characterId:z.string().nullable().optional(),sceneId:z.string().nullable().optional(),status:z.enum(["draft","ready","recorded"]).optional(),audioUrl:z.string().nullable().optional(),order:z.number().int().nonnegative().optional()});
export async function POST(req:Request,{params}:Context){const {projectId,scriptId}=await params;try{const parent=await prisma.script.findFirst({where:{id:scriptId,projectId}});if(!parent)return NextResponse.json({error:"السكريبت غير موجود"},{status:404});const body=schema.parse(await req.json());const paragraph=await prisma.scriptParagraph.create({data:{scriptId,...body}});return NextResponse.json({paragraph},{status:201});}catch(error){console.error(error);return NextResponse.json({error:"تعذرت إضافة الفقرة"},{status:400});}}
