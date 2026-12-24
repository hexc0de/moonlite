// Every print start asks first; the question also says when the print will be done, and warns when
// the sensor sees no filament or the active spool does not fit the file.
import { i18n } from './i18n.svelte';
import { moonraker } from './moonraker.svelte';
import { plugins } from './plugins.svelte';
import { clockIn, expectedSeconds, shortDuration } from './printTime';
import { printCounts } from './printCounts.svelte';
import { sameMaterial, spoolRemainingWeight } from './spool';
import { ui } from './ui.svelte';

/** Neither a slow Spoolman nor a missing answer may hold the question back. */
const CHECK_MS = 3_000;

/** null when it fails or takes too long. */
function inTime<T>(work: Promise<T>): Promise<T | null> {
  return Promise.race([work.catch(() => null), new Promise<null>((resolve) => setTimeout(() => resolve(null), CHECK_MS))]);
}

/** Resolves to true when the print was confirmed and accepted by Klipper. */
export async function confirmAndPrint(filename: string, question: string): Promise<boolean> {
  const useSpool = plugins.enabled('spoolman') && !!moonraker.components?.includes('spoolman');
  const [meta, spoolKnown] = await Promise.all([
    inTime(moonraker.request('server.files.metadata', { filename }, { path: '/server/files/metadata' })),
    // The weight shown may date from before the last print.
    useSpool ? inTime(moonraker.fetchSpoolmanData().then(() => true)) : null,
  ]);

  const text = [question];
  if (meta?.estimated_time) {
    const printing = expectedSeconds(meta.estimated_time);
    text.push(i18n.t('print_finish_at', { time: clockIn(printCounts.pace.prep + printing), duration: shortDuration(printing) }));
  }
  const warnings: string[] = [];
  const { filament_detected, filament_sensor_enabled } = moonraker.state.misc;
  if (filament_detected === false && filament_sensor_enabled !== false) warnings.push(i18n.t('print_no_filament'));
  if (meta && spoolKnown) warnings.push(...spoolWarnings(meta));

  const opts = warnings.length ? { danger: true, okLabel: i18n.t('print_anyway'), backLabel: i18n.t('dialog_back') } : {};
  if (!(await ui.confirm([...text, ...warnings].join('\n\n'), opts))) return false;
  return moonraker.startPrint(filename);
}

function spoolWarnings(meta: Record<string, any>): string[] {
  const spool = moonraker.spoolman.spool;
  if (!spool) return [];

  const out: string[] = [];
  const left = spoolRemainingWeight(spool);
  const need = Math.ceil(meta.filament_weight_total ?? 0);
  const weightKnown = spool.remaining_weight !== undefined || spool.remaining_filament !== undefined;
  if (weightKnown && need > left) out.push(i18n.t('spool_low', { left, need }));
  if (!sameMaterial(meta.filament_type, spool.filament?.material)) {
    out.push(i18n.t('spool_material_differs', { sliced: meta.filament_type, spool: spool.filament?.material ?? '' }));
  }
  return out;
}
