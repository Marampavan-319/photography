"use client";

import { useEffect } from "react";
import { CATALOGUE_IMAGE_SLOTS } from "@/lib/catalogue-image-slots";

export function CatalogueImageFallback() {
  useEffect(() => {
    function fallback(target: EventTarget | null) {
      if (!(target instanceof HTMLImageElement)) return;
      const source = target.currentSrc || target.getAttribute("src");
      if (!source) return;
      let url: URL;
      try {
        url = new URL(source, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin || url.searchParams.get("local") === "1") return;
      if (url.pathname === "/_next/image") {
        const original = url.searchParams.get("url");
        if (!original?.startsWith("/api/catalogue-images/")) return;
        const alias = original.slice("/api/catalogue-images/".length).split("?")[0];
        if (!Object.prototype.hasOwnProperty.call(CATALOGUE_IMAGE_SLOTS, alias)) return;
        target.removeAttribute("srcset");
        target.src = original;
        return;
      }
      const prefix = ["/api/catalogue-images/", "/images/"].find((p) => url.pathname.startsWith(p));
      if (!prefix) return;
      const alias = url.pathname.slice(prefix.length);
      if (!Object.prototype.hasOwnProperty.call(CATALOGUE_IMAGE_SLOTS, alias)) return;
      target.removeAttribute("srcset");
      target.src = "/api/catalogue-images/" + alias + "?local=1";
    }

    const onError = (event: Event) => fallback(event.target);
    document.addEventListener("error", onError, true);
    // Recover images that failed before React hydration.
    document.querySelectorAll("img").forEach((image) => {
      if (image.complete && image.naturalWidth === 0) fallback(image);
    });
    return () => document.removeEventListener("error", onError, true);
  }, []);

  return null;
}
