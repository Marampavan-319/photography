"use client";

import React from "react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/50 px-4"
    >
      <div className="w-full max-w-md bg-surface-container-lowest rounded-xl border-4 border-tertiary border-gold-frame p-6 shadow-xl">
        <h3
          id="confirm-dialog-title"
          className="font-headline text-xl font-semibold text-primary"
        >
          {title}
        </h3>
        <p className="text-sm text-on-surface-variant mt-2 leading-relaxed">
          {message}
        </p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-5 py-2 rounded-full border border-outline-variant text-primary font-label text-sm font-semibold hover:bg-primary-container cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-5 py-2 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
