import { NextResponse } from "next/server";
import { createManufacturerSession, verifyManufacturerCredentials } from "@/lib/manufacturer-auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password || !verifyManufacturerCredentials(email, password)) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    await createManufacturerSession();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Manufacturer login failed:", error);
    return NextResponse.json(
      { error: "Manufacturer sign-in is not configured correctly. Contact the application administrator." },
      { status: 500 }
    );
  }
}
