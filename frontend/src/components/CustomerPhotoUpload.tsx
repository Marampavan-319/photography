"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import type { UploadedCustomerPhoto } from "@/types/store";
import {
  deleteUnattachedCustomerPhotos,
  formatFileSize,
  processCustomerPhotoUpload,
} from "@/lib/photoUpload";
import { useStore } from "@/context/StoreContext";

interface CustomerPhotoUploadProps {
  photos: UploadedCustomerPhoto[];
  onChange: (photos: UploadedCustomerPhoto[]) => void;
  requiredCount?: number;
  validationError?: string;
  onClearError?: () => void;
  inputId?: string;
}

export function CustomerPhotoUpload({
  photos,
  onChange,
  requiredCount = 1,
  validationError,
  onClearError,
  inputId = "customerPhotoInput",
}: CustomerPhotoUploadProps) {
  const { cart } = useStore();
  const inputRef = useRef<HTMLInputElement>(null);

  const isPathInCart = (storagePath?: string): boolean => {
    if (!storagePath) return false;
    return cart.some(
      (item) =>
        item.uploadedPhoto?.storagePath === storagePath ||
        (item.uploadedPhotos ?? []).some((g) =>
          g.photos.some((p) => p.storagePath === storagePath)
        )
    );
  };
  const [localError, setLocalError] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  const safeRequiredCount = Math.max(1, requiredCount);
  const remainingSlots = Math.max(0, safeRequiredCount - photos.length);
  const isComplete = photos.length >= safeRequiredCount;
  const displayError = localError || validationError || "";

  const isReplaceSingle = safeRequiredCount === 1 && photos.length === 1;

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []);
    if (inputRef.current) inputRef.current.value = "";
    if (selected.length === 0) return;

    setLocalError("");
    onClearError?.();

    const basePhotos = isReplaceSingle ? [] : photos;
    const availableSlots = safeRequiredCount - basePhotos.length;

    if (availableSlots <= 0) {
      setLocalError(
        `All ${safeRequiredCount} required photo${
          safeRequiredCount > 1 ? "s are" : " is"
        } already uploaded. Remove one to replace.`
      );
      return;
    }

    const errors: string[] = [];
    const uniqueFiles: File[] = [];
    const seenKeys = new Set(
      basePhotos.map((p) => `${p.fileName.toLowerCase()}::${p.fileSize}`)
    );

    for (const file of selected) {
      const key = `${file.name.toLowerCase()}::${file.size}`;
      if (seenKeys.has(key)) {
        errors.push(`"${file.name}" is already uploaded (duplicate skipped).`);
        continue;
      }
      seenKeys.add(key);
      uniqueFiles.push(file);
    }

    const slice = uniqueFiles.slice(0, availableSlots);
    if (uniqueFiles.length > availableSlots) {
      errors.push(
        `Only ${availableSlots} slot${
          availableSlots > 1 ? "s" : ""
        } remaining — extra selected file(s) were skipped.`
      );
    }

    if (slice.length === 0) {
      if (errors.length > 0) setLocalError(errors[0]);
      return;
    }

    setIsProcessing(true);
    const compressOptions =
      safeRequiredCount > 3
        ? { maxDim: 550, quality: 0.74 }
        : { maxDim: 900, quality: 0.82 };

    const nextUploaded: UploadedCustomerPhoto[] = [...basePhotos];
    for (const file of slice) {
      const result = await processCustomerPhotoUpload(file, compressOptions);
      if (!result.ok) {
        errors.push(result.error);
      } else {
        nextUploaded.push(result.photo);
      }
    }

    setIsProcessing(false);
    if (errors.length > 0) {
      setLocalError(errors[0]);
    }
    if (
      isReplaceSingle &&
      nextUploaded.length > basePhotos.length &&
      photos[0]?.storagePath &&
      !isPathInCart(photos[0].storagePath)
    ) {
      void deleteUnattachedCustomerPhotos([photos[0].storagePath]);
    }
    if (nextUploaded.length > 0 || !isReplaceSingle) {
      onChange(nextUploaded);
    }
  }

  function handleRemove(index: number) {
    const removed = photos[index];
    if (removed?.storagePath && !isPathInCart(removed.storagePath)) {
      void deleteUnattachedCustomerPhotos([removed.storagePath]);
    }
    setLocalError("");
    onClearError?.();
    onChange(photos.filter((_, idx) => idx !== index));
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-xs font-semibold text-primary">
          {safeRequiredCount > 1
            ? `Upload Your Photographs (${photos.length}/${safeRequiredCount})`
            : "Upload Your Photograph"}{" "}
          <span className="text-error">*</span>
        </span>
        <span className="text-[11px] text-on-surface-variant">
          {safeRequiredCount > 1
            ? `${photos.length}/${safeRequiredCount} uploaded · JPG, PNG, WebP`
            : "JPG, JPEG, PNG, WebP · Max 5 MB"}
        </span>
      </div>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        multiple={safeRequiredCount > 1}
        onChange={handleFileSelect}
        className="sr-only"
      />

      {safeRequiredCount === 1 && photos.length === 1 ? (
        <div className="rounded-xl border-2 border-tertiary bg-surface p-3 flex items-center gap-3">
          <img
            src={photos[0].dataUrl}
            alt={`Uploaded photo preview: ${photos[0].fileName}`}
            className="w-16 h-16 rounded-lg object-cover border border-outline-variant shrink-0"
          />
          <div className="flex-1 min-w-0">
            <p className="font-label text-xs font-semibold text-primary truncate">
              {photos[0].fileName}
            </p>
            <p className="text-[11px] text-on-surface-variant mt-0.5">
              {formatFileSize(photos[0].fileSize)} · Ready for studio print
            </p>
            <div className="flex items-center gap-3 mt-2">
              <label
                htmlFor={inputId}
                className="inline-flex items-center gap-1 text-[11px] font-label font-semibold text-primary hover:text-secondary underline cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Replace</span>
              </label>
              <button
                type="button"
                onClick={() => handleRemove(0)}
                className="inline-flex items-center gap-1 text-[11px] font-label font-semibold text-error hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Remove</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {photos.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {photos.map((photo, idx) => (
                <div
                  key={`${photo.fileName}-${idx}`}
                  className="relative rounded-lg overflow-hidden border border-outline-variant bg-surface-container-low aspect-square"
                >
                  <img
                    src={photo.dataUrl}
                    alt={`Uploaded photo ${idx + 1}: ${photo.fileName}`}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-primary/85 text-on-primary font-label text-[10px] font-semibold">
                    #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    aria-label={`Remove uploaded photo ${idx + 1}`}
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-white/95 text-error border border-error/30 inline-flex items-center justify-center shadow-sm hover:bg-error hover:text-white transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {!isComplete ? (
            <label
              htmlFor={inputId}
              className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-5 text-center cursor-pointer transition-colors ${
                displayError
                  ? "border-error bg-error-container/25"
                  : "border-tertiary bg-primary-container/25 hover:bg-primary-container/45"
              }`}
            >
              <span className="w-10 h-10 rounded-full bg-surface-container-lowest border border-tertiary text-primary inline-flex items-center justify-center shadow-sm">
                {isProcessing ? (
                  <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="w-4 h-4" aria-hidden="true" />
                )}
              </span>
              <div>
                <p className="font-label text-xs font-semibold text-primary">
                  {isProcessing
                    ? "Processing your photographs..."
                    : photos.length === 0
                    ? safeRequiredCount > 1
                      ? `Upload ${safeRequiredCount} Photos (${photos.length}/${safeRequiredCount} uploaded)`
                      : "Click to upload your photo (Required)"
                    : `Upload Remaining (${remainingSlots} more needed · ${photos.length}/${safeRequiredCount})`}
                </p>
                <p className="text-[11px] text-on-surface-variant mt-0.5">
                  {safeRequiredCount > 1
                    ? `Select up to ${safeRequiredCount} photos for each page/print before adding to cart`
                    : "Required before adding this keepsake to your shopping cart"}
                </p>
              </div>
            </label>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50/50 px-3.5 py-2.5 text-xs font-label font-semibold text-emerald-900">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                All {safeRequiredCount}/{safeRequiredCount} required photos uploaded
              </span>
            </div>
          )}
        </div>
      )}

      {displayError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-error-container text-on-error-container px-3 py-2 text-xs font-semibold"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{displayError}</span>
        </div>
      )}
    </div>
  );
}
