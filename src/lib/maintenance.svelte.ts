// Maintenance reminders counted in print hours. The hours come from Moonraker's job history,
// the reminders live in the shared settings, separately for every printer.
import { moonraker } from './moonraker.svelte';
import { printers } from './printers.svelte';
import { settings } from './settings.svelte';
import type { MaintenanceTask } from './maintenanceTasks';

export interface TaskStatus {
  task: MaintenanceTask;
  /** Print hours since the work was last done. */
  used: number;
  /** Hours left; negative when overdue. */
  left: number;
}

/** Offered as a starting point: i18n key and interval in print hours. */
export const SUGGESTED_TASKS: { name: string; hours: number }[] = [
  { name: 'maint_rails', hours: 200 },
  { name: 'maint_nozzle', hours: 300 },
  { name: 'maint_belts', hours: 300 },
  { name: 'maint_fans', hours: 500 },
];

class Maintenance {
  /** Hours of all finished jobs, with the printer they belong to. */
  private finished = $state.raw<{ printer: string; hours: number } | null>(null);

  constructor() {
    moonraker.onHistoryChanged((event) => {
      if (event.action === 'finished') void this.load();
    });
  }

  async load() {
    const printer = printers.currentId;
    try {
      const res = await moonraker.request('server.history.totals', {}, { path: '/server/history/totals' });
      const seconds = res?.job_totals?.total_print_time;
      if (typeof seconds === 'number' && printer === printers.currentId) this.finished = { printer, hours: seconds / 3600 };
    } catch (e) {
      console.warn('Could not read the print hours', e);
    }
  }

  /** Print hours of the printer including the running job; null until known. */
  get hours(): number | null {
    if (this.finished?.printer !== printers.currentId) return null;
    const running = moonraker.isPrintActive ? moonraker.state.print.print_duration / 3600 : 0;
    return this.finished.hours + running;
  }

  get tasks(): MaintenanceTask[] {
    return settings.maintenance(printers.currentId);
  }

  /** Most urgent first; empty until the print hours are known. */
  get status(): TaskStatus[] {
    const hours = this.hours;
    if (hours === null) return [];
    return this.tasks
      .map((task) => {
        // Fewer hours than at the last time: the history totals were reset since.
        const used = hours >= task.doneAt ? hours - task.doneAt : hours;
        return { task, used, left: task.hours - used };
      })
      .sort((a, b) => a.left / a.task.hours - b.left / b.task.hours);
  }

  get due(): TaskStatus[] {
    return this.status.filter((s) => s.left <= 0);
  }

  /** The new reminder counts from now. */
  add(name: string, hours: number) {
    if (this.hours === null) return;
    // No crypto.randomUUID(): it does not exist on plain HTTP pages.
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    this.save([...this.tasks, { id, name, hours, doneAt: this.hours, doneTime: Date.now() / 1000 }]);
  }

  done(id: string) {
    if (this.hours !== null) this.change(id, { doneAt: this.hours, doneTime: Date.now() / 1000 });
  }

  change(id: string, patch: Partial<Omit<MaintenanceTask, 'id'>>) {
    this.save(this.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }

  remove(id: string) {
    this.save(this.tasks.filter((t) => t.id !== id));
  }

  private save(tasks: MaintenanceTask[]) {
    settings.setMaintenance(printers.currentId, tasks);
  }
}

export const maintenance = new Maintenance();
