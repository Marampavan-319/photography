"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  ImagePlus,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import type { UploadedCustomerPhoto } from "@/types/store";
import {
  formatFileSize,
  processCustomerPhotoUpload,
} from "@/lib/photoUpload";

interface CustomerPhotoUploadProps {
  photo: UploadedCustomerPhoto | null;
  onChange: (photo: UploadedCustomerPhoto | null) => void;
  validationError?: string;
  onClearError?: () => void;
  inputId?: string;
}

export function CustomerPhotoUpload({
  photo,
  onChange,
  validationError,
  onClearError,
  inputId = "customerPhotoInput",
}: CustomerPhotoUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  const displayError = localError || validationError || "";

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLocalError("");
    onClearError?.();
    setIsProcessing(true);
    const result = await processCustomerPhotoUpload(file);
    setIsProcessing(false);
    if (!result.ok) {
      setLocalError(result.error);
      onChange(null);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    onChange(result.photo);
  }

  function handleRemove() {
    setLocalError("");
    onClearError?.();
    onChange(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-xs font-semibold text-primary">
          Upload Your Photograph <span className="text-error">*</span>
        </span>
        <span className="text-[11px] text-on-surface-variant">
          JPG, JPEG, PNG, WebP · Max 5 MB
        </span>
      </div>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={handleFileSelect}
        className="sr-only"
      />

      {!photo ? (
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
                ? "Processing your photograph..."
                : "Click to upload your photo (Required)"}
            </p>
            <p className="text-[11px] text-on-surface-variant mt-0.5">
              Required before adding this keepsake to your shopping cart
            </p>
          </div>
        </label>
      ) : (
        <div className="rounded-xl border-2 border-tertiary bg-surface p-3 flex items-center gap-3">
          <img
            src={photo.dataUrl}
            alt={`Uploaded photo preview: ${photo.fileName}`}
            className="w-16 h-16 rounded-lg object-cover border border-outline-variant shrink-0"
          />
          <div className="flex-1 min-w-0">
            <p className="font-label text-xs font-semibold text-primary truncate">
              {photo.fileName}
            </p>
            <p className="text-[11px] text-on-surface-variant mt-0.5">
              {formatFileSize(photo.fileSize)} · Ready for studio print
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
                onClick={handleRemove}
                className="inline-flex items-center gap-1 text-[11px] font-label font-semibold text-error hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Remove</span>
              </button>
            </div>
          </div>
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
