import { NextResponse } from "next/server";
export async function GET(){return NextResponse.json({ok:true,service:"FramePilot Studio API",version:"1.2.0",timestamp:new Date().toISOString()});}