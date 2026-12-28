import type { Metadata } from "next";
import { CatalogueImageFallback } from "@/components/shared/CatalogueImageFallback";
import { Bodoni_Moda, Raleway, Source_Code_Pro } from "next/font/google";
import "./globals.css";
import { PortalShell } from "@/components/shared/PortalShell";

const bodoniModa = Bodoni_Moda({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-bodoni",
  display: "swap",
});

const raleway = Raleway({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-raleway",
  display: "swap",
});

const sourceCodePro = Source_Code_Pro({
  subsets: ["latin"],
  weight: ["500"],
  variable: "--font-source-code-pro",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Mindful Photography — Heirloom Prints, Albums & Frames",
  description:
    "Mindful Photography crafts photo keepsakes, albums, frames, calendars and bespoke collections.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${bodoniModa.variable} ${raleway.variable} ${sourceCodePro.variable} h-full antialiased`}
    >
      <body className="min-h-screen flex flex-col bg-surface text-on-surface font-body">
        <CatalogueImageFallback />
        <PortalShell>{children}</PortalShell>
      </body>
    </html>
  );
}
