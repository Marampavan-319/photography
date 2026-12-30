"use client";

import React from "react";
import { AlertCircle, CheckCircle2, ExternalLink, Link2 } from "lucide-react";
import { validateGoogleDriveLink } from "@/lib/driveLink";

interface GoogleDriveLinkInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  validationError?: string;
  onClearError?: () => void;
  inputId?: string;
}

export function GoogleDriveLinkInput({
  value,
  onChange,
  validationError,
  onClearError,
  inputId = "customerDriveLinkInput",
}: GoogleDriveLinkInputProps) {
  const validation = value.trim() ? validateGoogleDriveLink(value) : null;
  const displayError =
    validationError ||
    (validation && !validation.ok ? validation.error : "");
  const isValid = Boolean(validation && validation.ok);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="font-label text-xs font-semibold text-primary"
        >
          Add Google Drive Link <span className="text-error">*</span>
        </label>
        <span className="text-[11px] text-on-surface-variant">
          Folder or file share URL
        </span>
      </div>

      <div className="relative">
        <Link2
          className="w-4 h-4 text-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id={inputId}
          type="url"
          value={value}
          onChange={(e) => {
            onClearError?.();
            onChange(e.target.value);
          }}
          placeholder="https://drive.google.com/drive/folders/..."
          aria-invalid={Boolean(displayError)}
          aria-describedby={displayError ? `${inputId}-error` : undefined}
          className={`w-full rounded-xl border bg-surface pl-10 pr-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:ring-1 ${
            displayError
              ? "border-error focus:border-error focus:ring-error"
              : isValid
              ? "border-emerald-600 focus:border-emerald-600 focus:ring-emerald-600"
              : "border-outline-variant focus:border-primary focus:ring-primary"
          }`}
        />
      </div>

      {displayError && (
        <div
          id={`${inputId}-error`}
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-error-container text-on-error-container px-3 py-2 text-xs font-semibold"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{displayError}</span>
        </div>
      )}

      {isValid && validation?.ok ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary-container/50 border border-outline-variant px-3 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-label font-semibold text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            Google Drive link verified
          </span>
          <a
            href={validation.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-label font-semibold text-primary hover:underline"
          >
            <span>Test Link</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      ) : (
        <p className="text-[11px] text-on-surface-variant leading-relaxed">
          Upload your photos to a Google Drive folder, set sharing to &ldquo;Anyone
          with the link&rdquo;, and paste the link above.
        </p>
      )}


    </div>
  );
}
