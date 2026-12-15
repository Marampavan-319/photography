"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { adjustProductStock, getManufacturerSession, type ProductStock } from "@/lib/portal-data";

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
      reason.trim() || defaultReason,
      getManufacturerSession()?.name || "Manufacturer"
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
        className="w-full max-w-md rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#77736D]">
              Inventory Adjustment
            </p>
            <h2
              id="stock-editor-title"
              className="mt-1 font-sans text-xl font-semibold text-[#34312E]"
            >
              Adjust Available Stock
            </h2>
            <p className="mt-1 text-sm font-medium text-[#77736D]">
              {productName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close stock editor"
            className="rounded-full p-2 text-[#77736D] hover:bg-[#F7F6F3]-container-high hover:text-[#34312E] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-[#F7F6F3] p-3 border border-[#E6E2DC]">
          <p className="text-xs font-semibold text-[#77736D]">
            Current Available Stock
          </p>
          <p className="mt-1 font-sans text-3xl font-semibold text-[#34312E] tabular-nums">
            {currentStock}{" "}
            <span className="text-sm font-normal text-[#77736D]">
              units
            </span>
          </p>
        </div>

        <label className="mt-4 block text-xs font-semibold text-[#77736D]">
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
          className="mt-1 w-full rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] px-3 py-2.5 text-sm text-[#34312E] outline-none focus:border-[#8B8178]"
        />

        <label className="mt-3 block text-xs font-semibold text-[#77736D]">
          Reason {`(required when removing stock)`}
        </label>
        <input
          type="text"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="e.g. New stock batch received"
          aria-label={`Reason for stock adjustment for ${productName}`}
          className="mt-1 w-full rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] px-3 py-2.5 text-sm text-[#34312E] outline-none focus:border-[#8B8178]"
        />

        {error && (
          <p role="alert" className="mt-3 text-xs font-semibold text-red-600">
            {error}
          </p>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleSubmit("add")}
            className="rounded-lg bg-[#8B8178] px-4 py-3 text-sm font-semibold text-on-primary hover:bg-[#756B63] cursor-pointer"
          >
            Add Stock
          </button>
          <button
            type="button"
            onClick={() => handleSubmit("reduce")}
            disabled={currentStock === 0}
            className="rounded-full border border-red-200 px-4 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            Reduce Stock
          </button>
        </div>
      </section>
    </div>
  );
}
