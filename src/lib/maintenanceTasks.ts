export interface MaintenanceTask {
  id: string;
  name: string;
  /** Interval in print hours. */
  hours: number;
  /** Total print hours of the printer when the work was last done (or the reminder was added). */
  doneAt: number;
  /** The same moment as a Unix time, s. */
  doneTime: number;
}

export const TASK_NAME_MAX = 60;
export const TASK_HOURS_MAX = 10_000;

/** A whole interval a reminder may have, else null. */
export function taskHours(v: unknown): number | null {
  return typeof v === 'number' && v >= 1 && v <= TASK_HOURS_MAX ? Math.round(v) : null;
}

export function sanitizeTasks(raw: unknown): MaintenanceTask[] {
  if (!Array.isArray(raw)) return [];
  const isCount = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  return raw
    .filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string')
    .filter((t) => taskHours(t.hours) !== null && isCount(t.doneAt) && isCount(t.doneTime))
    .map((t) => ({
      id: t.id,
      name: t.name.slice(0, TASK_NAME_MAX),
      hours: taskHours(t.hours)!,
      doneAt: t.doneAt,
      doneTime: t.doneTime,
    }));
}
