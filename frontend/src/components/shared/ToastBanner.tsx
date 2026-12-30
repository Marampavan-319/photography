"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";

export function ToastBanner() {
  const { toast, dismissToast } = useStore();
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-6 right-6 z-50 max-w-md animate-in fade-in slide-in-from-bottom-2"
    >
      <div className="bg-primary text-on-primary border-4 border-tertiary border-gold-frame rounded-full px-5 py-3 shadow-lg flex items-center gap-2.5">
        {toast.tone === "error" ? (
          <AlertCircle className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
        ) : toast.tone === "info" ? (
          <Info className="w-4 h-4 text-tertiary shrink-0" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="w-4 h-4 text-tertiary shrink-0" aria-hidden="true" />
        )}
        <span className="font-label text-sm font-semibold">{toast.message}</span>
        <button
          type="button"
          onClick={dismissToast}
          aria-label="Dismiss notification"
          className="ml-1 text-on-primary/80 hover:text-on-primary cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
