// Every print start asks first; the question also says when the sensor sees no filament or the
// active spool does not fit the file.
import { i18n } from './i18n.svelte';
import { moonraker } from './moonraker.svelte';
import { plugins } from './plugins.svelte';
import { sameMaterial, spoolRemainingWeight } from './spool';
import { ui } from './ui.svelte';

/** A slow Spoolman must not hold the question back. */
const SPOOL_CHECK_MS = 3_000;

/** Resolves to true when the print was confirmed and accepted by Klipper. */
export async function confirmAndPrint(filename: string, question: string): Promise<boolean> {
  const warnings = await spoolWarnings(filename);
  const { filament_detected, filament_sensor_enabled } = moonraker.state.misc;
  if (filament_detected === false && filament_sensor_enabled !== false) warnings.unshift(i18n.t('print_no_filament'));
  const opts = warnings.length ? { danger: true, okLabel: i18n.t('print_anyway'), backLabel: i18n.t('dialog_back') } : {};
  if (!(await ui.confirm([question, ...warnings].join('\n\n'), opts))) return false;
  return moonraker.startPrint(filename);
}

async function spoolWarnings(filename: string): Promise<string[]> {
  if (!plugins.enabled('spoolman') || !moonraker.components?.includes('spoolman')) return [];
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), SPOOL_CHECK_MS));
  const [meta] =
    (await Promise.race([
      Promise.all([
        moonraker.request('server.files.metadata', { filename }, { path: '/server/files/metadata' }).catch(() => null),
        moonraker.fetchSpoolmanData(), // the weight shown may date from before the last print
      ]),
      timeout,
    ])) ?? [];
  const spool = moonraker.spoolman.spool;
  if (!meta || !spool) return [];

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
