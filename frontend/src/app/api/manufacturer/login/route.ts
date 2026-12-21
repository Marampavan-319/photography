
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST() {
  return NextResponse.json(
    { error: "Manufacturer demo login is disabled." },
    { status: 401 }
  );
}
