import { NextResponse } from "next/server";
import { clearManufacturerSession } from "@/lib/manufacturer-auth";

export const runtime = "nodejs";

export async function POST() {
  await clearManufacturerSession();
  return NextResponse.json({ ok: true });
}
