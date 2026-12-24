import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
const schema=z.object({name:z.string().trim().min(1).max(100),description:z.string().optional(),visualBible:z.string().optional()});
type Context={params:Promise<{projectId:string}>};
export async function GET(_req:Request,{params}:Context){const {projectId}=await params;try{const characters=await prisma.character.findMany({where:{projectId},orderBy:{createdAt:"asc"}});return NextResponse.json({characters});}catch{return NextResponse.json({error:"Database unavailable"},{status:503});}}
export async function POST(req:Request,{params}:Context){const {projectId}=await params;try{const body=schema.parse(await req.json());const character=await prisma.character.create({data:{...body,projectId}});return NextResponse.json({character},{status:201});}catch{return NextResponse.json({error:"Invalid character data or project not found"},{status:400});}}