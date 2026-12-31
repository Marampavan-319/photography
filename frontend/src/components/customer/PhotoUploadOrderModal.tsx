"use client";
import Image from "next/image";


import { productVariantMedia } from "@/lib/product-variant-media";
import { productVariantStockKey } from "@/lib/portal-data";
import React, { useMemo, useState } from "react";
import { ShoppingBag, X } from "lucide-react";
import Link from "next/link";
import type { Product, UploadedCustomerPhoto, UploadedPhotoGroup } from "@/types/store";
import { resolveProductPrice } from "@/data/catalogue";
import { CustomerPhotoUpload } from "@/components/customer/CustomerPhotoUpload";
import { GoogleDriveLinkInput } from "@/components/customer/GoogleDriveLinkInput";
import {
  requiresGoogleDriveLink,
  resolveProductRequiredPhotoCount,
  validateGoogleDriveLink,
} from "@/lib/driveLink";
import { useStore } from "@/context/StoreContext";
import { customerPurchaseReadiness, customerPurchaseLabel } from "@/lib/customer-page-data";

interface PhotoUploadOrderModalProps {
  product: Product | null;
  mode?: "add" | "moveFromWishlist";
  initialSize?: string;
  wishlistKey?: string;
  onClose: () => void;
}

export function PhotoUploadOrderModal({
  product,
  mode = "add",
  initialSize,
  wishlistKey,
  onClose,
}: PhotoUploadOrderModalProps) {
  if (!product) return null;

  return (
    <PhotoUploadOrderModalInner
      key={wishlistKey ?? `${product.id}-${initialSize ?? ""}`}
      product={product}
      mode={mode}
      initialSize={initialSize}
      wishlistKey={wishlistKey}
      onClose={onClose}
    />
  );
}

function PhotoUploadOrderModalInner({
  product,
  mode,
  initialSize,
  wishlistKey,
  onClose,
}: {
  product: Product;
  mode: "add" | "moveFromWishlist";
  initialSize?: string;
  wishlistKey?: string;
  onClose: () => void;
}) {
  const { addToCart, moveWishlistToCart, sessionReady, isLoggedIn, customerDataStatus, loadCustomerResource } = useStore();
  const purchaseReadiness = customerPurchaseReadiness(sessionReady,isLoggedIn,customerDataStatus);
  const purchaseRetry = purchaseReadiness === "inventory-error" || purchaseReadiness === "cart-error";
  const purchaseDisabled = purchaseReadiness !== "ready" && !purchaseRetry;

  const initialOptions = useMemo(() => {
    const map: Record<string, string> = {};
    product.optionGroups.forEach((grp) => {
      if (
        grp.label === "Size" &&
        initialSize &&
        grp.choices.includes(initialSize)
      ) {
        map[grp.label] = initialSize;
      } else {
        map[grp.label] = grp.choices[0];
      }
    });
    return map;
  }, [product, initialSize]);

  const [selectedOptions, setSelectedOptions] =
    useState<Record<string, string>>(initialOptions);
  const [monogram, setMonogram] = useState("");
  const [uploadedPhotos, setUploadedPhotos] =
    useState<UploadedCustomerPhoto[]>([]);
  const [googleDriveLink, setGoogleDriveLink] = useState("");
  const [validationError, setValidationError] = useState("");

  const usesDriveLink = requiresGoogleDriveLink(product,selectedOptions);
  const requiredPhotoCount = resolveProductRequiredPhotoCount(
    product,
    selectedOptions
  );

  const priceInfo = resolveProductPrice(
    product,
    selectedOptions["Size"],
    selectedOptions["Photo Capacity"]
  );

  function handleConfirm() {
    if (purchaseRetry) { void loadCustomerResource(purchaseReadiness === "inventory-error" ? "inventory" : "cart").catch(()=>{}); return; }
    if (purchaseReadiness !== "ready") return;
    if (usesDriveLink) {
      const validation = validateGoogleDriveLink(googleDriveLink);
      if (!validation.ok) {
        setValidationError(validation.error);
        return;
      }
      const res =
        mode === "moveFromWishlist"
          ? moveWishlistToCart(product.id, selectedOptions, monogram, undefined, validation.url, undefined, wishlistKey)
          : addToCart(product, 1, selectedOptions, monogram, undefined, validation.url);
      if (!res.ok) {
        setValidationError(res.error || "Please enter a valid Google Drive link.");
        return;
      }
      onClose();
      return;
    }

    if (uploadedPhotos.length < requiredPhotoCount) {
      setValidationError(
        requiredPhotoCount > 1
          ? `Please upload all ${requiredPhotoCount} required photos (${uploadedPhotos.length}/${requiredPhotoCount} uploaded).`
          : "Please upload your photo before adding this product to cart."
      );
      return;
    }

    const photosSlice = uploadedPhotos.slice(0, requiredPhotoCount);
    const selectedSize = selectedOptions["Size"] || "";
    const photoGroups: UploadedPhotoGroup[] | undefined =
      requiredPhotoCount > 1
        ? [
            {
              groupId: `${product.id}-${selectedSize || "default"}`,
              groupLabel: selectedSize
                ? `${product.name} (${selectedSize})`
                : product.name,
              requiredCount: requiredPhotoCount,
              photos: photosSlice,
              submissionType: "upload",
            },
          ]
        : undefined;

    const res =
      mode === "moveFromWishlist"
        ? moveWishlistToCart(
            product.id,
            selectedOptions,
            monogram,
            photosSlice[0],
            undefined,
            photoGroups,
            wishlistKey
          )
        : addToCart(
            product,
            1,
            selectedOptions,
            monogram,
            photosSlice[0],
            undefined,
            photoGroups
          );

    if (!res.ok) {
      setValidationError(
        res.error ||
          "Please upload your required photo(s) before adding this product to cart."
      );
      return;
    }

    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-order-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/55 px-4 py-6 overflow-y-auto"
    >
      <div className="w-full max-w-lg bg-surface-container-lowest rounded-2xl border-4 border-tertiary border-gold-frame p-6 shadow-xl my-auto">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-outline-variant">
          <div className="flex items-center gap-3">
            <Image unoptimized width={56} height={56} loading="eager"
              src={productVariantMedia(product, productVariantStockKey(product.id, selectedOptions), selectedOptions["Size"] || product.sizeOptions[0]?.label || "", [])[0].src}
              alt={product.name}
              className="w-14 h-14 rounded-lg object-cover border border-outline-variant shrink-0"
            />
            <div>
              <span className="font-label text-[11px] font-semibold text-secondary">
                {product.category}
              </span>
              <h3
                id="upload-order-modal-title"
                className="font-headline text-xl font-semibold text-primary leading-tight"
              >
                {product.name}
              </h3>
              <p className="font-title text-sm font-semibold text-primary tabular-nums mt-0.5">
                {priceInfo.display}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-full text-on-surface-variant hover:text-primary hover:bg-primary-container cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="py-4 flex flex-col gap-3.5">
          {product.optionGroups.map((group) => (
            <label key={group.label} className="flex flex-col gap-1">
              <span className="font-label text-xs font-semibold text-primary">
                {group.label}
              </span>
              <select name={`order-modal-option-${group.label}`}
                value={selectedOptions[group.label] || group.choices[0]}
                onChange={(e) =>
                  setSelectedOptions((prev) => ({
                    ...prev,
                    [group.label]: e.target.value,
                  }))
                }
                className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
              >
                {group.choices.map((choice) => (
                  <option key={choice} value={choice}>
                    {choice}
                  </option>
                ))}
              </select>
            </label>
          ))}

          {product.allowMonogram && (
            <label className="flex flex-col gap-1">
              <span className="font-label text-xs font-semibold text-primary">
                {product.monogramLabel || "Custom Engraving / Monogram"}
              </span>
              <input name="order-modal-monogram"
                type="text"
                value={monogram}
                onChange={(e) => setMonogram(e.target.value)}
                placeholder={product.monogramPlaceholder || "Optional text"}
                className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface"
              />
            </label>
          )}

          {usesDriveLink ? (
            <GoogleDriveLinkInput
              value={googleDriveLink}
              onChange={setGoogleDriveLink}
              validationError={validationError}
              onClearError={() => setValidationError("")}
              inputId={`modal-drive-${product.id}`}
            />
          ) : (
            <CustomerPhotoUpload
              photos={uploadedPhotos}
              requiredCount={requiredPhotoCount}
              onChange={(nextPhotos) => {
                setUploadedPhotos(nextPhotos);
                if (nextPhotos.length >= requiredPhotoCount) setValidationError("");
              }}
              validationError={validationError}
              onClearError={() => setValidationError("")}
              inputId={`modal-photo-${product.id}`}
            />
          )}
        </div>

        <div className="pt-3 border-t border-outline-variant flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-full border border-outline-variant text-primary font-label text-xs font-semibold hover:bg-primary-container cursor-pointer"
          >
            Cancel
          </button>
          {priceInfo.priceOnRequest ? (
            <Link
              href={`/support?product=${encodeURIComponent(product.name)}`}
              onClick={onClose}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-gold-shimmer text-on-tertiary font-label text-xs font-semibold shadow-sm hover:opacity-95"
            >
              <span>Contact Studio for Price</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleConfirm}
              disabled={purchaseDisabled}
              aria-busy={purchaseDisabled}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-gold-shimmer text-on-tertiary font-label text-xs font-semibold shadow-sm hover:opacity-95 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span>
                {purchaseReadiness !== "ready" ? customerPurchaseLabel(purchaseReadiness) : mode === "moveFromWishlist" ? "Move to Cart" : "Add to Cart"}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
