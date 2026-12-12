import { redirect } from "next/navigation";
import { isManufacturerAuthenticated } from "@/lib/manufacturer-auth";

export default async function ManufacturerOrdersLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const authenticated = await isManufacturerAuthenticated();

  if (!authenticated) {
    redirect("/manufacturer/login");
  }

  return children;
}
