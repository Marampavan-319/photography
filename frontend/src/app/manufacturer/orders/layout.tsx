import { ManufacturerAuthGate } from "@/components/manufacturer/ManufacturerAuthGate";

export default function ManufacturerPortalLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <ManufacturerAuthGate>{children}</ManufacturerAuthGate>;
}
