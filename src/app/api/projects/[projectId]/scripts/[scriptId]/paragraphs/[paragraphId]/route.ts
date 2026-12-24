import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
type Context={params:Promise<{projectId:string;scriptId:string;paragraphId:string}>};
const schema=z.object({text:z.string().max(20000).optional(),characterId:z.string().nullable().optional(),order:z.number().int().nonnegative().optional()});
export async function PATCH(req:Request,{params}:Context){const {projectId,scriptId,paragraphId}=await params;try{const body=schema.parse(await req.json());const p=await prisma.scriptParagraph.findFirst({where:{id:paragraphId,scriptId,script:{projectId}}});if(!p)return NextResponse.json({error:"الفقرة غير موجودة"},{status:404});const paragraph=await prisma.scriptParagraph.update({where:{id:paragraphId},data:body});return NextResponse.json({paragraph});}catch{return NextResponse.json({error:"تعذر حفظ الفقرة"},{status:400});}}
export async function DELETE(_req:Request,{params}:Context){const {projectId,scriptId,paragraphId}=await params;try{const result=await prisma.scriptParagraph.deleteMany({where:{id:paragraphId,scriptId,script:{projectId}}});if(!result.count)return NextResponse.json({error:"الفقرة غير موجودة"},{status:404});return NextResponse.json({ok:true});}catch{return NextResponse.json({error:"تعذر حذف الفقرة"},{status:400});}}
