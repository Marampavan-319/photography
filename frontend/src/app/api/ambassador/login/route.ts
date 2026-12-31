import { NextResponse } from "next/server";
export const runtime="nodejs";
// Retired: all portal sign-in uses the protected portal-session API.
export async function POST(){return NextResponse.json({error:"This login endpoint is retired. Use the secure portal sign-in."},{status:410,headers:{"Cache-Control":"private, no-store"}});}
