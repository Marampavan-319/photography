import type { Metadata } from "next";
import Script from "next/script";
import { Bodoni_Moda, Raleway, Source_Code_Pro } from "next/font/google";
import "./globals.css";
import { PortalShell } from "@/components/PortalShell";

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
      className={`${bodoniModa.variable} ${raleway.variable} ${sourceCodePro.variable} h-full antialiased`}
    >
      <body className="min-h-screen flex flex-col bg-surface text-on-surface font-body">
        <Script id="catalogue-image-fallback" strategy="beforeInteractive">{"(function(){\nvar aliases = new Set([\"cat_photo_albums.jpg\",\"cat_photo_calendars.jpg\",\"cat_photo_frames.jpg\",\"cat_photo_prints.jpg\",\"cat_wedding_albums.jpg\",\"catalogue/addon_calendar_6p.jpg\",\"catalogue/addon_mixing_sheets.jpg\",\"catalogue/addon_suitcase_album.jpg\",\"catalogue/album_hardcover.jpg\",\"catalogue/album_premium.jpg\",\"catalogue/album_signature.jpg\",\"catalogue/calendar_3p.jpg\",\"catalogue/calendar_6p.jpg\",\"catalogue/catalogue_showcase.jpg\",\"catalogue/dads_love_budget.jpg\",\"catalogue/dads_princess_premium.jpg\",\"catalogue/dept_c1.jpg\",\"catalogue/dept_c2.jpg\",\"catalogue/dept_c3.jpg\",\"catalogue/dept_c4.jpg\",\"catalogue/family_hero.jpg\",\"catalogue/family_memories_mini_premium.jpg\",\"catalogue/family_memories_premium.jpg\",\"catalogue/family_mini_budget.jpg\",\"catalogue/frame_12x18.jpg\",\"catalogue/frame_12x8.jpg\",\"catalogue/friends_forever_c1.jpg\",\"catalogue/friends_forever_c2.jpg\",\"catalogue/journey_book.jpg\",\"catalogue/journey_book_max.jpg\",\"catalogue/journey_book_normal.jpg\",\"catalogue/memory_starter_c1.jpg\",\"catalogue/memory_starter_c2.jpg\",\"catalogue/moms_champ_budget.jpg\",\"catalogue/moms_prince_premium.jpg\",\"catalogue/mygang_c1.jpg\",\"catalogue/mygang_c2.jpg\",\"catalogue/mygang_c3.jpg\",\"catalogue/mygang_c4.jpg\",\"catalogue/mygang_c5.jpg\",\"catalogue/mygang_c6.jpg\",\"catalogue/polaroid_10.jpg\",\"catalogue/sig_c1.jpg\",\"catalogue/sig_c2.jpg\",\"catalogue/sig_c3.jpg\",\"catalogue/sig_c4.jpg\",\"catalogue/sig_c5.jpg\",\"catalogue/sig_c6.jpg\",\"catalogue/teacher_c1.jpg\",\"catalogue/teacher_c2.jpg\",\"catalogue/teacher_c3.jpg\",\"catalogue/teacher_hero.jpg\",\"catalogue/timeless_c1.jpg\",\"catalogue/timeless_c2.jpg\",\"catalogue/timeless_hero.jpg\",\"hero_studio.jpg\",\"portal_ambassador.jpg\",\"portal_customer.jpg\",\"portal_manufacturer.jpg\"]);\nfunction fallback(image) {\n if (!(image instanceof HTMLImageElement)) return;\n var url;\n try { url = new URL(image.currentSrc || image.src, location.href); } catch (_) { return; }\n if (url.origin !== location.origin || url.searchParams.get(\"local\") === \"1\") return;\n var prefixes = [\"/api/catalogue-images/\", \"/images/\"];\n var prefix = prefixes.find(function(p){return url.pathname.startsWith(p);});\n if (!prefix) return;\n var alias = url.pathname.slice(prefix.length);\n if (!aliases.has(alias)) return;\n image.removeAttribute(\"srcset\");\n image.src = \"/api/catalogue-images/\" + alias + \"?local=1\";\n}\ndocument.addEventListener(\"error\", function(event){fallback(event.target);}, true);\ndocument.addEventListener(\"DOMContentLoaded\", function(){document.querySelectorAll(\"img\").forEach(function(image){if(image.complete && !image.naturalWidth && image.getAttribute(\"src\")) fallback(image);});});\n})();"}</Script>
        <PortalShell>{children}</PortalShell>
      </body>
    </html>
  );
}
