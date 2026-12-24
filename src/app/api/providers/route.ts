import { NextResponse } from "next/server";
import { getProviderStatus } from "@/lib/ai/registry";
export async function GET(){return NextResponse.json({providers:getProviderStatus()});}