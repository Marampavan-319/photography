import type { ComboCollection, ComboOption } from "@/types/store";

const PREFIX = "combo-option:";
const LEGACY_PREFIX = "combo:";

/** Collection-level favourites continue to mean the first/base edition. */
export function comboWishlistKey(combo: ComboCollection, optionId?: string, upgrade = false): string {
  const picked = combo.options.find(option => option.id === optionId) ?? combo.options[0];
  const upgraded = Boolean(upgrade && picked?.upgradeOption);
  if (!picked || (picked.id === combo.options[0]?.id && !upgraded)) return LEGACY_PREFIX + combo.slug;
  return PREFIX + encodeURIComponent(combo.slug) + ":" + encodeURIComponent(picked.id) + ":" + (upgraded ? "upgrade" : "base");
}

export type ComboWishlistEntry = { key:string; combo:ComboCollection; option:ComboOption; upgrade:boolean; href:string; title:string };

export function resolveComboWishlistEntry(key: string, combos: readonly ComboCollection[]): ComboWishlistEntry | undefined {
  let slug: string, optionId: string | undefined, upgrade = false;
  if (key.startsWith(LEGACY_PREFIX)) slug = key.slice(LEGACY_PREFIX.length);
  else if (key.startsWith(PREFIX)) {
    const parts = key.slice(PREFIX.length).split(":");
    if (parts.length !== 3 || !["base", "upgrade"].includes(parts[2])) return;
    try { slug = decodeURIComponent(parts[0]); optionId = decodeURIComponent(parts[1]); } catch { return; }
    upgrade = parts[2] === "upgrade";
  } else return;
  const combo = combos.find(item => item.slug === slug);
  if (!combo) return;
  const option = optionId === undefined ? combo.options[0] : combo.options.find(item => item.id === optionId);
  if (!option || (upgrade && !option.upgradeOption)) return;
  const edition = option.comboTitle || option.tierLabel;
  return { key, combo, option, upgrade,
    href: "/combos/" + encodeURIComponent(combo.slug) + "?option=" + encodeURIComponent(option.id) + (upgrade ? "&upgrade=1" : ""),
    title: combo.name + " - " + edition + (upgrade ? " + " + option.upgradeOption!.label : "") };
}
