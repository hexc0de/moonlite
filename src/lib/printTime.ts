// How long the running print, or a file about to be printed, will take.
import { moonraker, type PrinterState } from './moonraker.svelte';
import { printCounts } from './printCounts.svelte';

type Print = PrinterState['print'];

export function printPercent(print: Print): number {
  return Math.min(100, Math.max(0, Math.round((print.progress || 0) * 100)));
}

/** The slicer's estimate corrected by how long the last prints really took. */
export function expectedSeconds(estimate: number): number {
  return estimate * printCounts.pace.factor;
}

/** Printed share of the G-code lines; the thumbnails and settings around them take no time. */
function gcodeShare(): number {
  const { file_position, file_size, progress } = moonraker.state.virtual_sdcard;
  const start = moonraker.state.print.gcode_start_byte ?? 0;
  const end = moonraker.state.print.gcode_end_byte ?? file_size;
  if (!(end > start) || !file_position) return progress || 0;
  return Math.min(1, Math.max(0, (file_position - start) / (end - start)));
}

/**
 * Seconds left of the running job; 0 = unknown.
 * Most of the time the corrected estimate is the better guide. Near the end the place in the file is:
 * it cannot run out before the print does, so it takes over with the 4th power of the printed share.
 */
export function remainingSeconds(): number {
  const print = moonraker.state.print;
  if (print.state !== 'printing' && print.state !== 'paused') return 0;
  const total = expectedSeconds(print.estimated_time);
  const spent = print.print_duration;
  // Heating, cleaning and probing: Klipper counts the print time from the first extrusion.
  if (!(spent > 0)) return total > 0 ? Math.max(0, printCounts.pace.prep - print.total_duration) + total : 0;
  const share = gcodeShare();
  const byShare = share > 0 ? (spent * (1 - share)) / share : 0;
  if (!(total > 0)) return byShare;
  const weight = share ** 4;
  return (1 - weight) * Math.max(0, total - spent) + weight * byShare;
}

/** Time of day that many seconds from now, with the weekday when it is not today. */
export function clockIn(seconds: number): string {
  const at = new Date(Date.now() + seconds * 1000);
  const today = at.toDateString() === new Date().toDateString();
  return at.toLocaleString([], { hour: '2-digit', minute: '2-digit', ...(today ? {} : { weekday: 'short' }) });
}

export function shortDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
}
