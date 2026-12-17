"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { StoreProvider } from "@/context/StoreContext";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ToastBanner } from "@/components/ToastBanner";
import {
  BACKEND_UNAVAILABLE_MESSAGE,
  createBackendHealthMonitor,
} from "@/lib/backendConnectivity";

export function PortalShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const [isBackendUnavailable, setIsBackendUnavailable] = useState(false);

  useEffect(() => {
    const referralCode = new URLSearchParams(window.location.search).get("ref")?.trim();
    if (referralCode) {
      window.localStorage.setItem("mp_pending_referral_v1", referralCode);
    }
  }, [pathname]);

  useEffect(() => {
    const monitor = createBackendHealthMonitor({
      onStatusChange: setIsBackendUnavailable,
    });
    monitor.start();
    return () => {
      monitor.stop();
    };
  }, []);

  return (
    <StoreProvider>
      {!isAdminRoute && <Navbar />}
      {isBackendUnavailable && (
        <div
          role="alert"
          aria-live="assertive"
          className="w-full bg-error-container text-on-error-container border-b border-error/25 px-4 py-2.5 text-center font-label text-xs font-semibold"
        >
          {BACKEND_UNAVAILABLE_MESSAGE}
        </div>
      )}
      <div className="flex-1 flex flex-col">{children}</div>
      {!isAdminRoute && <Footer />}
      {!isAdminRoute && <ToastBanner />}
    </StoreProvider>
  );
}
