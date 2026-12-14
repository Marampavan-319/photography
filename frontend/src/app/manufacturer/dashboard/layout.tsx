import { ManufacturerAuthGate } from "@/components/ManufacturerAuthGate";

export default function ManufacturerPortalLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <ManufacturerAuthGate>{children}</ManufacturerAuthGate>;
}
