"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { adjustProductStock, type ProductStock } from "@/lib/portal-data";

interface ManufacturerInventoryModalProps {
  productId: string | null;
  productName: string;
  currentStock: number;
  onClose: () => void;
  onSuccess: (nextStock: ProductStock, message: string) => void;
}

export function ManufacturerInventoryModal({
  productId,
  productName,
  currentStock,
  onClose,
  onSuccess,
}: ManufacturerInventoryModalProps) {
  const [qtyInput, setQtyInput] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  if (!productId) return null;

  function handleSubmit(direction: "add" | "reduce") {
    if (!productId) return;
    setError("");
    const qty = Number(qtyInput);
    if (!Number.isInteger(qty) || qty <= 0) {
      setError("Enter a whole-number quantity greater than zero.");
      return;
    }

    if (direction === "reduce" && !reason.trim()) {
      setError("Provide a reason before removing stock.");
      return;
    }

    const change = direction === "add" ? qty : -qty;
    const defaultReason = "New stock received";

    const result = adjustProductStock(
      productId,
      change,
      reason.trim() || defaultReason
    );
    if (!result.ok) {
      setError(result.error);
      return;
    }

    setQtyInput("");
    setReason("");
    onSuccess(
      result.stock,
      `${productName} stock ${
        direction === "add" ? "increased" : "reduced"
      } by ${qty}. New available stock: ${result.movement.newQuantity}.`
    );
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="stock-editor-title"
        className="w-full max-w-md rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-secondary">
              Inventory Adjustment
            </p>
            <h2
              id="stock-editor-title"
              className="mt-1 font-headline text-xl font-semibold text-primary"
            >
              Adjust Available Stock
            </h2>
            <p className="mt-1 text-sm font-medium text-on-surface-variant">
              {productName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close stock editor"
            className="rounded-full p-2 text-on-surface-variant hover:bg-surface-container-high hover:text-primary cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-surface p-3 border border-outline-variant">
          <p className="text-xs font-semibold text-on-surface-variant">
            Current Available Stock
          </p>
          <p className="mt-1 font-headline text-3xl font-semibold text-primary tabular-nums">
            {currentStock}{" "}
            <span className="text-sm font-normal text-on-surface-variant">
              units
            </span>
          </p>
        </div>

        <label className="mt-4 block text-xs font-semibold text-on-surface-variant">
          Quantity to Adjust
        </label>
        <input
          type="number"
          min="1"
          step="1"
          inputMode="numeric"
          value={qtyInput}
          onChange={(event) => {
            setError("");
            setQtyInput(event.target.value);
          }}
          placeholder="Enter quantity"
          aria-label={`Quantity to adjust for ${productName}`}
          autoFocus
          className="mt-1 w-full rounded-lg border border-outline-variant bg-surface px-3 py-2.5 text-sm text-on-surface outline-none focus:border-primary"
        />

        <label className="mt-3 block text-xs font-semibold text-on-surface-variant">
          Reason {`(required when removing stock)`}
        </label>
        <input
          type="text"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="e.g. New stock batch received"
          aria-label={`Reason for stock adjustment for ${productName}`}
          className="mt-1 w-full rounded-lg border border-outline-variant bg-surface px-3 py-2.5 text-sm text-on-surface outline-none focus:border-primary"
        />

        {error && (
          <p role="alert" className="mt-3 text-xs font-semibold text-error">
            {error}
          </p>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleSubmit("add")}
            className="rounded-full bg-primary px-4 py-3 text-sm font-semibold text-on-primary hover:bg-secondary cursor-pointer"
          >
            Add Stock
          </button>
          <button
            type="button"
            onClick={() => handleSubmit("reduce")}
            disabled={currentStock === 0}
            className="rounded-full border border-error/40 px-4 py-3 text-sm font-semibold text-error hover:bg-error-container/40 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            Reduce Stock
          </button>
        </div>
      </section>
    </div>
  );
}
