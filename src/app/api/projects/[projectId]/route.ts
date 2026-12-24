import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
type Context={params:Promise<{projectId:string}>};
export async function GET(_req:Request,{params}:Context){const {projectId}=await params;try{const project=await prisma.project.findUnique({where:{id:projectId},include:{scenes:{orderBy:{order:"asc"}},characters:{orderBy:{createdAt:"asc"}}}});if(!project)return NextResponse.json({error:"المشروع غير موجود"},{status:404});return NextResponse.json({project});}catch{return NextResponse.json({error:"تعذر تحميل المشروع"},{status:503});}}
const schema=z.object({title:z.string().trim().min(1).max(120).optional(),kind:z.string().trim().min(1).max(60).optional(),description:z.string().max(2000).nullable().optional(),script:z.string().max(200000).optional()});
export async function PATCH(req:Request,{params}:Context){const {projectId}=await params;try{const data=schema.parse(await req.json());const project=await prisma.project.update({where:{id:projectId},data});return NextResponse.json({project});}catch{return NextResponse.json({error:"تعذر حفظ التعديلات"},{status:400});}}
export async function DELETE(_req:Request,{params}:Context){const {projectId}=await params;try{await prisma.project.delete({where:{id:projectId}});return NextResponse.json({ok:true});}catch{return NextResponse.json({error:"تعذر حذف المشروع"},{status:404});}}