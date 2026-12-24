// Weight and cost of the filament a finished job took, from its record in Moonraker's history.
import { moonraker, type SpoolData } from './moonraker.svelte';
import { spoolFullWeight } from './spool';

export interface UsedFilamentJob {
  status?: string;
  start_time?: number;
  /** Really used, mm. */
  filament_used?: number;
  metadata?: { filament_type?: string; filament_total?: number; filament_weight_total?: number };
  auxiliary_data?: { name: string; value: any }[];
}

/** Filament of one material from one spool in one month. */
export interface FilamentUse {
  /** "2026-12" */
  month: string;
  type: string;
  spool: number | null;
  grams: number;
  /** Grams of prints whose file did not tell the weight are unknown, their length is not. */
  mm: number;
}

/** Used length with the slicer's weight per length; 0 = unknown. A cancelled job counts what it used. */
export function jobGrams(job: UsedFilamentJob): number {
  const { filament_total: total, filament_weight_total: weight } = job.metadata ?? {};
  return total && weight ? ((job.filament_used ?? 0) / total) * weight : 0;
}

/** Spools of the job with their share of the filament; empty when unknown. */
export function jobSpools(job: UsedFilamentJob): { spool: number; share: number }[] {
  const aux = (name: string) => job.auxiliary_data?.find((a) => a.name === name)?.value;
  const parts = (Array.isArray(aux('filament_spools')) ? aux('filament_spools') : []).filter(
    (p: any) => typeof p?.spool_id === 'number' && p.mm > 0,
  );
  const total = parts.reduce((sum: number, p: any) => sum + p.mm, 0);
  if (total > 0) return parts.map((p: any) => ({ spool: p.spool_id, share: p.mm / total }));
  // Moonraker itself lists the spools without their amounts.
  const ids = aux('spool_ids');
  return Array.isArray(ids) && ids.length === 1 ? [{ spool: ids[0], share: 1 }] : [];
}

/** "PLA;PLA;PETG" -> "PLA, PETG" */
function materialName(type: string | undefined): string {
  return [...new Set((type ?? '').split(';').map((t) => t.trim()).filter(Boolean))].join(', ') || '?';
}

/** Adds the job to the sums, or takes it out with delta -1. Changed entries are replaced, not edited. */
export function addUse(map: Record<string, FilamentUse>, job: UsedFilamentJob, delta: 1 | -1) {
  const used = job.filament_used ?? 0;
  if (!(used > 0) || !job.start_time || job.status === 'in_progress') return;
  const date = new Date(job.start_time * 1000);
  const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  const type = materialName(job.metadata?.filament_type);
  const spools = jobSpools(job);
  for (const { spool, share } of spools.length ? spools : [{ spool: null, share: 1 }]) {
    const key = `${month}|${type}|${spool}`;
    const old = map[key] ?? { month, type, spool, grams: 0, mm: 0 };
    map[key] = {
      ...old,
      grams: Math.max(0, old.grams + delta * share * jobGrams(job)),
      mm: Math.max(0, old.mm + delta * share * used),
    };
  }
}

export interface Prices {
  /** Price of one gram by spool. */
  perGram: Record<number, number>;
  currency: string;
}

/** Prices entered in Spoolman, archived spools included; null when there are none. */
export async function loadPrices(): Promise<Prices | null> {
  const [spools, currency] = await Promise.all([moonraker.fetchSpools(true), moonraker.fetchCurrency()]);
  const perGram: Record<number, number> = {};
  for (const spool of spools) {
    const price = priceOf(spool);
    const full = spoolFullWeight(spool);
    if (price > 0 && full > 0) perGram[spool.id] = price / full;
  }
  return Object.keys(perGram).length ? { perGram, currency } : null;
}

const priceOf = (spool: SpoolData): number => spool.price ?? spool.filament?.price ?? 0;

/** undefined when the weight, the spool or its price is unknown. */
export function jobCost(job: UsedFilamentJob, prices: Prices): number | undefined {
  const grams = jobGrams(job);
  const spools = jobSpools(job);
  if (!grams || !spools.length || spools.some((s) => prices.perGram[s.spool] === undefined)) return undefined;
  return spools.reduce((sum, s) => sum + s.share * grams * prices.perGram[s.spool], 0);
}
