
import { cookies } from "next/headers";

const COOKIE_NAME = "mp_manufacturer_session";

export async function clearManufacturerSession() {
  const cookieStore = await cookies();

  cookieStore.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/manufacturer",
    maxAge: 0,
  });
}
