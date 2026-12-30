import { getProductById, resolveProductPrice } from "@/data/catalogue";
import { getComboBySlug } from "@/data/combos";
import type { CartItem } from "@/types/store";

export type GuestCartSelection = {
  cartItemId: string;
  productId: string;
  qty: number;
  options: Record<string, string>;
  isCombo?: true;
  comboSlug?: string;
  comboOptionId?: string;
  upgrade?: true;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// Persist only public product/variant identifiers and quantity. Never persist
// price, delivery details, personalization, uploaded photos or Drive links.
export function serializeGuestCart(lines: readonly CartItem[]): GuestCartSelection[] {
  return lines.flatMap(line => {
    const item = restoreGuestCart([line])[0];
    if (!item) return [];
    return [{
      cartItemId: item.cartItemId,
      productId: item.productId,
      qty: item.qty,
      options: item.isCombo ? {} : item.options,
      ...(item.isCombo ? { isCombo: true as const, comboSlug: item.comboSlug, comboOptionId: item.comboOptionId, ...(item.options.Upgrade ? { upgrade: true as const } : {}) } : {}),
    }];
  });
}

export function restoreGuestCart(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  const result: CartItem[] = [];
  for (const row of raw) {
    if (!isRecord(row) || typeof row.cartItemId !== "string" || typeof row.productId !== "string" ||
        typeof row.qty !== "number" || !Number.isInteger(row.qty) || row.qty < 1 || row.qty > 99) continue;
    const chosen = isRecord(row.options) ? row.options : {};
    const base = { cartItemId: row.cartItemId, productId: row.productId, qty: row.qty };
    if (row.isCombo === true) {
      if (typeof row.comboSlug !== "string" || typeof row.comboOptionId !== "string") continue;
      const combo = getComboBySlug(row.comboSlug);
      const option = combo?.options.find(o => o.id === row.comboOptionId);
      if (!combo || !option || option.priceOnRequest) continue;
      const upgrade = !!option.upgradeOption && (row.upgrade === true || typeof chosen.Upgrade === "string" && !!chosen.Upgrade);
      const extra = upgrade ? option.upgradeOption!.extraPrice : 0;
      const included = option.includedItems.map(item => `${item.qty} ${item.name}`.trim()).join(" + ");
      const displayTitle = option.comboTitle && option.comboTitle !== option.tierLabel
        ? `${combo.name} - ${option.tierLabel} (${option.comboTitle})` : `${combo.name} - ${option.tierLabel}`;
      result.push({ ...base, productId: option.id, name: displayTitle, category: "Combo Collection",
        price: option.price + extra, img: option.img,
        meta: upgrade ? `${included} · ${option.upgradeOption!.label}` : included,
        options: { Combo: option.tierLabel, Edition: option.comboTitle, ...(upgrade ? { Upgrade: option.upgradeOption!.label } : {}) },
        isCombo: true, comboSlug: combo.slug, comboOptionId: option.id, priceNote: option.extraNote });
      continue;
    }
    const product = getProductById(row.productId);
    if (!product) continue;
    const options: Record<string, string> = {};
    for (const group of product.optionGroups) {
      const value = chosen[group.label];
      if (typeof value === "string" && group.choices.includes(value)) options[group.label] = value;
      else if (group.choices[0]) options[group.label] = group.choices[0];
    }
    // Some catalogue variants expose their size choices directly.
    if (typeof chosen.Size === "string" && product.sizeOptions.some(o => o.label === chosen.Size)) options.Size = chosen.Size;
    if (typeof chosen["Photo Capacity"] === "string" &&
      typeof product.photoCountPrices?.[options.Size]?.[chosen["Photo Capacity"]] === "number") options["Photo Capacity"] = chosen["Photo Capacity"];
    const pricing = resolveProductPrice(product, options.Size, options["Photo Capacity"]);
    if (pricing.priceOnRequest) continue;
    result.push({ ...base, name: product.name, category: product.category, img: product.img, options,
      price: pricing.price, meta: Object.values(options).join(" · ") });
  }
  return result;
}

// Preserve authenticated cart lines and append the configured guest lines once.
// Stable cart IDs make the operation idempotent after a partial save or retry.
export function mergeGuestCheckoutCart(saved: readonly CartItem[], guest: readonly CartItem[]): CartItem[] {
  const seen=new Set(saved.map(item=>item.cartItemId));
  const result=[...saved];
  for(const item of guest){
    if(seen.has(item.cartItemId))continue;
    seen.add(item.cartItemId);result.push(item);
  }
  return result;
}
