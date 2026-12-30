"use client";

import { useEffect } from "react";
import { catalogueAssetPath, catalogueImageSrc } from "@/lib/catalogue-image-src";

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
      if (url.searchParams.get("local") === "1") return;
      if (url.origin === window.location.origin && url.pathname === "/_next/image") {
        const original = url.searchParams.get("url");
        if (!original || !catalogueAssetPath(original)) return;
        target.removeAttribute("srcset");
        target.src = catalogueImageSrc(original);
        return;
      }
      const path = catalogueAssetPath(url.origin === window.location.origin ? url.pathname + url.search : url.href);
      if (!path) return;
      const alias = path.slice("/images/".length);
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
