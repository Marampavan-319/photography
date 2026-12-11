import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mindful Photography | Admin Portal",
  description: "Administrative workspace for Mindful Photography.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
