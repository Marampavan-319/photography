"use client";

import JSZip from "jszip";
import { backendStaffOrderPhotoUrl } from "@/lib/backend-v2";
import type { ManufacturerOrder } from "@/lib/portal-data";
import type { UploadedCustomerPhoto } from "@/types/store";

export interface ExtractedPhotoEntry {
  zipFileName: string;
  photo: UploadedCustomerPhoto;
  productLabel: string;
}

export interface OrderPhotoGroupView {
  folderName: string;
  productLabel: string;
  photos: ExtractedPhotoEntry[];
}

function sanitizeSegment(raw: string, fallback = "Item"): string {
  const cleaned = raw
    .trim()
    .replace(/['’]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || fallback;
}

function inferExtension(photo: UploadedCustomerPhoto): string {
  const nameLower = (photo.fileName || "").toLowerCase();
  if (nameLower.endsWith(".png") || photo.mimeType === "image/png") return "png";
  if (nameLower.endsWith(".webp") || photo.mimeType === "image/webp") return "webp";
  return "jpg";
}

function isRealCustomerUpload(
  photo: UploadedCustomerPhoto | undefined,
  catalogueImg: string
): photo is UploadedCustomerPhoto {
  if (!photo || (!photo.dataUrl && !photo.backendPath)) return false;
  if(photo.backendPath)return true;
  // Never package catalogue thumbnails in place of customer uploads.
  if (photo.dataUrl === catalogueImg && !photo.dataUrl.startsWith("data:")) {
    return false;
  }
  return true;
}

/**
 * Extracts ONLY customer-uploaded photos belonging to the provided order,
 * organized by each ordered product or combo component. Never inspects catalogue thumbnails.
 */
export function extractOrderPhotoGroups(
  order: ManufacturerOrder
): OrderPhotoGroupView[] {
  const groupMap = new Map<string, OrderPhotoGroupView>();

  function appendPhoto(
    label: string,
    photo: UploadedCustomerPhoto,
    itemIndex: number
  ) {
    const cleanFolder = sanitizeSegment(label, "Product_Photos");
    const existing = groupMap.get(cleanFolder);
    const group: OrderPhotoGroupView = existing ?? {
      folderName: cleanFolder,
      productLabel: label,
      photos: [],
    };
    const nextIdx = group.photos.length + 1;
    const ext = inferExtension(photo);
    const baseName = photo.fileName
      ? sanitizeSegment(photo.fileName.replace(/\.[^.]+$/, ""), `Photo_${nextIdx}`)
      : `${cleanFolder}_${nextIdx}`;
    const uniqueFileName =
      itemIndex > 0 && existing
        ? `${baseName}_${nextIdx}.${ext}`
        : `${baseName}.${ext}`;

    group.photos.push({
      zipFileName: uniqueFileName,
      photo,
      productLabel: label,
    });
    groupMap.set(cleanFolder, group);
  }

  order.items.forEach((item, itemIdx) => {
    if (item.uploadedPhotos && item.uploadedPhotos.length > 0) {
      item.uploadedPhotos.forEach((grp) => {
        grp.photos.forEach((p) => {
          if (isRealCustomerUpload(p, item.img)) {
            appendPhoto(grp.groupLabel || item.name, p, itemIdx);
          }
        });
      });
    } else if (isRealCustomerUpload(item.uploadedPhoto, item.img)) {
      appendPhoto(item.name, item.uploadedPhoto, itemIdx);
    }
  });

  return Array.from(groupMap.values());
}

export interface OrderDriveLinkEntry {
  productLabel: string;
  url: string;
}

/**
 * Extracts validated Google Drive links attached to order items OR combo
 * component groups (for Albums, Polaroids, and Journal Books).
 */
export function extractOrderDriveLinks(
  order: Pick<ManufacturerOrder, "items">
): OrderDriveLinkEntry[] {
  const entries: OrderDriveLinkEntry[] = [];
  order.items.forEach((item) => {
    const raw = item.googleDriveLink?.trim();
    if (raw && /^https?:\/\//i.test(raw) && !(item.uploadedPhotos??[]).some(group=>group.googleDriveLink?.trim()===raw)) {
      entries.push({
        productLabel: item.name,
        url: raw,
      });
    }
    (item.uploadedPhotos ?? []).forEach((grp) => {
      const grpLink = grp.googleDriveLink?.trim();
      if (grpLink && /^https?:\/\//i.test(grpLink)) {
        entries.push({
          productLabel: `${item.name} — ${grp.groupLabel}`,
          url: grpLink,
        });
      }
    });
  });
  return entries;
}

export function openOrderDriveLinks(
  links: OrderDriveLinkEntry[]
): { openedCount: number; urls: string[] } {
  const uniqueUrls = Array.from(new Set(links.map((entry) => entry.url)));
  uniqueUrls.forEach((url) => {
    window.open(url, "_blank", "noopener,noreferrer");
  });
  return { openedCount: uniqueUrls.length, urls: uniqueUrls };
}

export function countOrderUploadedPhotos(order: ManufacturerOrder): number {
  return extractOrderPhotoGroups(order).reduce(
    (total, grp) => total + grp.photos.length,
    0
  );
}

async function resolvePhotoBytes(
  photo: UploadedCustomerPhoto
): Promise<Uint8Array | null> {
  let src = photo.dataUrl;
  if(photo.backendPath){try{src=await backendStaffOrderPhotoUrl(photo.backendPath);}catch{return null;}}
  if (!src) return null;

  if (src.startsWith("data:")) {
    const commaIdx = src.indexOf(",");
    if (commaIdx === -1) return null;
    const base64 = src.slice(commaIdx + 1);
    try {
      const binary = window.atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes;
    } catch {
      return null;
    }
  }

  try {
    let response = await fetch(src).catch(()=>null);
    if ((!response||!response.ok) && photo.backendPath) {src=await backendStaffOrderPhotoUrl(photo.backendPath,src);response=await fetch(src);}
    if (!response||!response.ok) return null;
    const buf = await response.arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

function triggerBrowserDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function downloadSingleUploadedPhoto(
  photo: UploadedCustomerPhoto,
  fallbackFileName?: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const bytes = await resolvePhotoBytes(photo);
  if (!bytes) {
    return {
      ok: false,
      error: "Could not read this uploaded photo file.",
    };
  }
  const mime = photo.mimeType || "image/jpeg";
  const ext = inferExtension(photo);
  const name =
    photo.fileName ||
    fallbackFileName ||
    `Customer_Photo.${ext}`;
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mime });
  triggerBrowserDownload(blob, name);
  return { ok: true };
}

export async function downloadOrderPhotosZip(
  order: ManufacturerOrder,
  onProgress?: (percent: number) => void
): Promise<
  | { ok: true; zipName: string; fileCount: number }
  | { ok: false; error: string }
> {
  const groups = extractOrderPhotoGroups(order);
  const totalPhotos = groups.reduce((sum, g) => sum + g.photos.length, 0);

  if (totalPhotos === 0) {
    return {
      ok: false,
      error: "No customer uploaded photos found for this order.",
    };
  }

  const zip = new JSZip();
  let addedCount = 0;
  let processed = 0;

  for (const grp of groups) {
    const folder = zip.folder(grp.folderName);
    if (!folder) continue;
    const seenNames = new Set<string>();

    for (const entry of grp.photos) {
      processed += 1;
      const bytes = await resolvePhotoBytes(entry.photo);
      if (bytes) {
        let finalName = entry.zipFileName;
        if (seenNames.has(finalName)) {
          const dotIdx = finalName.lastIndexOf(".");
          const stem = dotIdx > 0 ? finalName.slice(0, dotIdx) : finalName;
          const ext = dotIdx > 0 ? finalName.slice(dotIdx) : ".jpg";
          finalName = `${stem}_${processed}${ext}`;
        }
        seenNames.add(finalName);
        folder.file(finalName, bytes, { binary: true, compression: "STORE" });
        addedCount += 1;
      }
      onProgress?.(Math.round((processed / totalPhotos) * 75));
    }
  }

  if (addedCount !== totalPhotos) {
    return {
      ok: false,
      error: "One or more order photos could not be retrieved. Retry before downloading a complete ZIP.",
    };
  }

  const blob = await zip.generateAsync(
    { type: "blob", compression: "STORE" },
    (meta) => {
      onProgress?.(75 + Math.round(meta.percent * 0.25));
    }
  );

  const safeOrderId = sanitizeSegment(order.orderNumber || order.id, "Order");
  const safeCustomerName = sanitizeSegment(
    order.customerName || "Customer",
    "Customer"
  );
  const zipName = `${safeOrderId}_${safeCustomerName}_Photos.zip`;

  triggerBrowserDownload(blob, zipName);
  onProgress?.(100);
  return { ok: true, zipName, fileCount: addedCount };
}
