import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
const schema=z.object({title:z.string().trim().min(1).max(120),kind:z.string().default("story"),description:z.string().optional()});
export async function GET(){try{const projects=await prisma.project.findMany({orderBy:{updatedAt:"desc"},include:{_count:{select:{scenes:true,characters:true}}}});return NextResponse.json({projects});}catch{return NextResponse.json({error:"Database unavailable. Run prisma db push."},{status:503});}}
export async function POST(req:Request){try{const body=schema.parse(await req.json());const project=await prisma.project.create({data:body});return NextResponse.json({project},{status:201});}catch(e){return NextResponse.json({error:"Invalid project data"},{status:400});}}