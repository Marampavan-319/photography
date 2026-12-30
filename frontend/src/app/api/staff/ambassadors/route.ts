import { NextRequest } from "next/server";
import { forwardStaffRequest } from "@/lib/server-staff-gateway";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:NextRequest){return forwardStaffRequest(request,"ambassadors");}
export async function PATCH(request:NextRequest){return forwardStaffRequest(request,"ambassadors");}
export async function POST(request:NextRequest){return forwardStaffRequest(request,"ambassadors");}
