"use client";

import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { catalogueHeroProps, catalogueImageSrc } from "@/lib/catalogue-image-src";
import { usePathname } from "next/navigation";
import { portalForPath, selectBackendPortal } from "@/lib/backend-v2";
import { StoreProvider } from "@/context/StoreContext";
import { Navbar } from "@/components/shared/Navbar";
import { Footer } from "@/components/shared/Footer";
import { ToastBanner } from "@/components/shared/ToastBanner";

export function PortalShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  useEffect(() => {
    const referralCode = new URLSearchParams(window.location.search).get("ref")?.trim();
    if (referralCode) {
      window.localStorage.setItem("mp_pending_referral_v1", referralCode);
    }
  }, [pathname]);

  useEffect(() => {
    if (pathname !== "/customer/auth" && pathname !== "/auth") return;
    if (!window.matchMedia("(min-width: 640px)").matches) return;
    const props = catalogueHeroProps(catalogueImageSrc("/images/portal_customer.jpg", "site:banners"));
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.href = props.src;
    link.imageSrcset = props.srcSet;
    link.imageSizes = props.sizes;
    link.fetchPriority = "low";
    document.head.appendChild(link);
    return () => link.remove();
  }, [pathname]);

  const portal=portalForPath(pathname||"/");
  const [selected,setSelected]=useState<string|null>(null);
  useLayoutEffect(()=>{selectBackendPortal(portal);setSelected(portal);},[portal]);
  if(selected!==portal)return null;
  return (
    <StoreProvider key={portal}>
      {!isAdminRoute && <Navbar />}
      <div className="flex-1 flex flex-col">{children}</div>
      {!isAdminRoute && <Footer />}
      {!isAdminRoute && <ToastBanner />}
    </StoreProvider>
  );
}
