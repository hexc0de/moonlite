import type { SpoolData } from './moonraker.svelte';

const positive = (w: unknown): w is number => typeof w === 'number' && w > 0;

/**
 * Net filament weight of a full spool (the 100 % mark), in grams; 0 = unknown.
 *
 * Spoolman 1.x: `net_weight` is the filament on a new spool, `initial_weight` is gross
 * (filament plus the empty spool), so `initial_weight` comes last. Spoolman 0.x has no
 * `net_weight` and its `initial_weight` is net, so the fallback still fits there.
 */
export function spoolFullWeight(spool: SpoolData | null | undefined): number {
  const w = [spool?.net_weight, spool?.filament?.weight, spool?.initial_weight].find(positive);
  return w === undefined ? 0 : Math.round(w);
}

/** Net filament left on the spool, in grams. */
export function spoolRemainingWeight(spool: SpoolData | null | undefined): number {
  const w = typeof spool?.remaining_weight === 'number' ? spool.remaining_weight : spool?.remaining_filament;
  return typeof w === 'number' ? Math.round(w) : 0;
}

/** Remaining share of a full spool, 0–100; 0 when the full weight is unknown. */
export function spoolPercent(remaining: number, full: number): number {
  return full > 0 ? Math.min(100, Math.max(0, Math.round((remaining / full) * 100))) : 0;
}

/** 1000 → "1kg", 1220 → "1.22kg", 750 → "750g". */
export function formatSpoolWeight(grams: number): string {
  return grams >= 1000 ? `${parseFloat((grams / 1000).toFixed(2))}kg` : `${grams}g`;
}

/** CSS colour of the filament; near-white when the spool has none. */
export function spoolColor(spool: SpoolData | null | undefined): string {
  const hex = (spool?.filament?.color_hex || spool?.color_hex)?.trim();
  if (hex) return hex.startsWith('#') ? hex : `#${hex}`;
  const c = spool?.colors?.[0];
  return c ? `rgb(${c.r}, ${c.g}, ${c.b})` : '#f5f5f5';
}

/** "PLA+" and "PLA-CF" → "PLA": enough to tell PLA from PETG. */
const materialFamily = (material: string) => material.trim().toUpperCase().match(/^[A-Z]+/)?.[0] ?? '';

/** False only when both materials are known and differ. `sliced` may list several ("PLA;PETG"). */
export function sameMaterial(sliced: string | undefined, spool: string | undefined): boolean {
  const mine = materialFamily(spool ?? '');
  const wanted = (sliced ?? '').split(/[;,]/).map(materialFamily).filter(Boolean);
  if (!mine || wanted.length === 0) return true;
  return wanted.some((w) => w.startsWith(mine) || mine.startsWith(w));
}

/** Card subtitle part: "999g / 1kg", or just "999g" when the full weight is unknown. */
export function spoolWeightLabel(spool: SpoolData | null | undefined): string {
  const remaining = spoolRemainingWeight(spool);
  const full = spoolFullWeight(spool);
  return full ? `${remaining}g / ${formatSpoolWeight(full)}` : `${remaining}g`;
}
