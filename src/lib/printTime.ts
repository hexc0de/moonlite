import type { PrinterState } from './moonraker.svelte';

type Print = PrinterState['print'];

export function printPercent(print: Print): number {
  return Math.min(100, Math.max(0, Math.round((print.progress || 0) * 100)));
}

/** Seconds left: from the slicer's estimate, else extrapolated from the progress; 0 = unknown. */
export function remainingSeconds(print: Print): number {
  if (!(print.print_duration > 0)) return 0;
  if (print.estimated_time > 0) return Math.max(0, print.estimated_time - print.print_duration);
  if (print.progress > 0) return Math.max(0, print.print_duration / print.progress - print.print_duration);
  return 0;
}
