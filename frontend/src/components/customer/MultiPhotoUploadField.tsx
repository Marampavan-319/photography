"use client";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";


import React, { useId, useRef, useState } from "react";
import { CheckCircle2, ImagePlus, Trash2, UploadCloud } from "lucide-react";
import { processCustomerPhotoUpload } from "@/lib/photoUpload";
import type { ComboPhotoRequirement, UploadedCustomerPhoto } from "@/types/store";

interface MultiPhotoUploadFieldProps {
  requirement: ComboPhotoRequirement;
  photos: UploadedCustomerPhoto[];
  onChange: (nextPhotos: UploadedCustomerPhoto[]) => void;
  disabled?: boolean;
  externalError?: string;
}

export function MultiPhotoUploadField({
  requirement,
  photos,
  onChange,
  disabled = false,
  externalError,
}: MultiPhotoUploadFieldProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const [localError, setLocalError] = useState("");

  const { requiredCount, minRequiredCount, label, hint, kind } = requirement;
  const minRequired = minRequiredCount ?? requiredCount;
  const isFlexibleCapacity = minRequired < requiredCount;
  const remainingSlots = Math.max(0, requiredCount - photos.length);
  const isComplete = photos.length >= minRequired && photos.length <= requiredCount;
  const isAtMax = photos.length >= requiredCount;
  const activeError = localError || externalError || "";

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setLocalError("");

    const selected = Array.from(fileList);
    if (remainingSlots === 0) {
      setLocalError(
        `Maximum ${requiredCount} photo${
          requiredCount > 1 ? "s" : ""
        } already uploaded for ${label}. Remove one to replace.`
      );
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    const errors: string[] = [];
    const uniqueFiles: File[] = [];
    const seenKeys = new Set(
      photos.map((p) => `${p.fileName.toLowerCase()}::${p.fileSize}`)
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

    const slice = uniqueFiles.slice(0, remainingSlots);
    if (uniqueFiles.length > remainingSlots) {
      errors.push(
        `Only ${remainingSlots} slot${remainingSlots > 1 ? "s" : ""} remaining — extra selected files were skipped.`
      );
    }

    if (slice.length === 0) {
      if (errors.length > 0) setLocalError(errors[0]);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    setProcessing(true);
    const compressOptions =
      requiredCount > 3 ? { maxDim: 380, quality: 0.68 } : { maxDim: 820, quality: 0.8 };

    const nextUploaded: UploadedCustomerPhoto[] = [...photos];
    for (const file of slice) {
      const res = await processCustomerPhotoUpload(file, { ...compressOptions, verifyImage: true });
      if (!res.ok) {
        errors.push(res.error);
      } else {
        nextUploaded.push(res.photo);
      }
    }
    if (errors.length > 0) {
      setLocalError(errors[0]);
    }
    onChange(nextUploaded);
    setProcessing(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleRemove = (index: number) => {
    setLocalError("");
    onChange(photos.filter((_, idx) => idx !== index));
  };

  const badgeText = isFlexibleCapacity
    ? `${photos.length} Uploaded · Min ${minRequired} (${requiredCount} Max)`
    : `Uploaded ${photos.length} / ${requiredCount}`;

  return (
    <div
      className={`rounded-xl border p-4 transition-colors ${
        activeError
          ? "border-error bg-error/5"
          : isComplete
          ? "border-emerald-300 bg-emerald-50/40"
          : "border-outline-variant bg-surface"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-1.5">
        <div>
          <label
            htmlFor={inputId}
            className="font-label text-xs font-semibold uppercase tracking-wider text-primary block"
          >
            {label} <span className="text-error">*</span>
          </label>
          <p className="text-xs text-on-surface-variant mt-0.5">{hint}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-[11px] font-semibold shrink-0 ${
            isComplete
              ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
              : "bg-primary-container text-primary border border-outline-variant"
          }`}
        >
          {isComplete && <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
          {badgeText}
        </span>
      </div>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        multiple={requiredCount > 1}
        disabled={disabled || processing || isAtMax}
        onChange={(e) => handleFiles(e.target.files)}
        aria-invalid={Boolean(activeError)}
        aria-describedby={activeError ? `${inputId}-error` : undefined}
        className="sr-only"
      />

      {photos.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 mt-3 mb-3">
          {photos.map((photo, idx) => (
            <div
              key={`${requirement.id}-${idx}-${photo.fileName}`}
              className="relative group rounded-lg overflow-hidden border border-outline-variant bg-surface-container-low aspect-square"
            >
              <NativeMediaImage
                src={photo.dataUrl}
                alt={`${label} #${idx + 1}`}
                className="w-full h-full object-cover"
              />
              <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-primary/85 text-on-primary font-label text-[9px] font-semibold">
                {kind === "polaroid" ? `P${idx + 1}` : `#${idx + 1}`}
              </span>
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                disabled={disabled}
                aria-label={`Remove ${label} photo ${idx + 1}`}
                className="absolute top-1 right-1 w-6 h-6 rounded-full bg-white/95 text-error border border-error/30 inline-flex items-center justify-center shadow-sm hover:bg-error hover:text-white transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}

      {!isAtMax && (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={disabled || processing}
          className="w-full mt-2 flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-primary/35 bg-primary-container/35 px-4 py-3 text-center hover:border-primary hover:bg-primary-container/60 transition-colors cursor-pointer disabled:opacity-50"
        >
          {processing ? (
            <span className="font-label text-xs font-semibold text-primary">
              Processing photos...
            </span>
          ) : (
            <>
              {photos.length === 0 ? (
                <UploadCloud className="w-4 h-4 text-primary" aria-hidden="true" />
              ) : (
                <ImagePlus className="w-4 h-4 text-primary" aria-hidden="true" />
              )}
              <span className="font-label text-xs font-semibold text-primary">
                {photos.length === 0
                  ? isFlexibleCapacity
                    ? `Upload ${label} Photos (Min ${minRequired})`
                    : `Upload ${requiredCount} Photo${requiredCount > 1 ? "s" : ""}`
                  : isFlexibleCapacity
                  ? `Add More Photos (${photos.length}/${requiredCount})`
                  : `Upload Remaining (${remainingSlots} needed)`}
              </span>
            </>
          )}
        </button>
      )}

      {activeError && (
        <p id={`${inputId}-error`} role="alert" className="mt-2 text-xs font-medium text-error">{activeError}</p>
      )}
    </div>
  );
}
