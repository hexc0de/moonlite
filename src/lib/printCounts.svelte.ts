// What Moonraker's job history says: how many times each G-code file was printed and when last, how
// much filament went, and what the last prints tell about time and the printer model in the files.
// The job records are dropped after counting.
import { addUse, type FilamentUse, type UsedFilamentJob } from './filamentUse';
import { moonraker } from './moonraker.svelte';

export interface PrintCount {
  /** Jobs that finished with status "completed". */
  completed: number;
  /** Jobs that were cancelled or ended with an error. */
  failed: number;
  /** Start of the latest job with the file, Unix time in s; 0 = never printed. */
  last: number;
}

/** How long prints really take on this printer. */
export interface PrintPace {
  /** Print time compared with the slicer's estimate; 1 while too few prints are known. */
  factor: number;
  /** Seconds from the start of a job to its first extrusion. */
  prep: number;
}

const PAGE_SIZE = 250;
/** The pace is the median of the latest finished prints. */
const PACE_JOBS = 30;
const PACE_MIN_JOBS = 5;
const NEVER: PrintCount = { completed: 0, failed: 0, last: 0 };

interface CountedJob extends UsedFilamentJob {
  filename?: string;
  print_duration?: number;
  total_duration?: number;
  metadata?: UsedFilamentJob['metadata'] & { estimated_time?: number; printer_model?: string; uuid?: string };
}

class PrintCounts {
  /** filename -> counters. Replaced as a whole on change (raw state, not deeply reactive). */
  counts = $state.raw<Record<string, PrintCount>>({});
  loaded = $state(false);
  /** Entries in the history, whatever their result. */
  jobs = $state(0);
  /**
   * uuid of the file -> name it was printed under -> counters. Moonraker keeps the uuid when a file is
   * renamed or moved, while the history keeps the old name.
   */
  private byUuid = $state.raw<Record<string, Record<string, PrintCount>>>({});

  /** Latest finished prints, newest first. */
  private paces = $state.raw<PrintPace[]>([]);

  pace = $derived.by((): PrintPace => {
    if (this.paces.length < PACE_MIN_JOBS) return { factor: 1, prep: 0 };
    const factor = median(this.paces.map((p) => p.factor));
    return { factor: Math.min(2, Math.max(0.5, factor)), prep: median(this.paces.map((p) => p.prep)) };
  });

  /** Filament by month, material and spool. */
  usage = $state.raw<Record<string, FilamentUse>>({});

  /** Finished prints per printer model the files were sliced for. */
  models = $state.raw<Record<string, number>>({});

  private generation = 0;

  constructor() {
    moonraker.onHistoryChanged((event) => {
      if (event.action === 'added') this.jobs++;
      if (event.action !== 'finished' || !event.job) return;
      this.apply(event.job, 1);
      const models = { ...this.models };
      addModel(models, event.job);
      this.models = models;
      this.paces = [...paceOf(event.job), ...this.paces].slice(0, PACE_JOBS);
    });
  }

  /** Counters for a file, with the uuid also those of its earlier names; undefined until the history has been loaded. */
  get(filename: string, uuid?: string): PrintCount | undefined {
    if (!this.loaded) return undefined;
    let sum = this.counts[filename] ?? NEVER;
    for (const [name, c] of Object.entries((uuid && this.byUuid[uuid]) || {})) {
      if (name === filename) continue;
      sum = { completed: sum.completed + c.completed, failed: sum.failed + c.failed, last: Math.max(sum.last, c.last) };
    }
    return sum;
  }

  /** Forget the counters (another printer was selected); an unfinished load is ignored. */
  reset() {
    this.generation++;
    this.counts = {};
    this.byUuid = {};
    this.paces = [];
    this.models = {};
    this.usage = {};
    this.jobs = 0;
    this.loaded = false;
  }

  /** Recount from the full history (on connect / reconnect). */
  async load() {
    const gen = ++this.generation;
    const next: Record<string, PrintCount> = {};
    const byUuid: Record<string, Record<string, PrintCount>> = {};
    const paces: PrintPace[] = [];
    const models: Record<string, number> = {};
    const usage: Record<string, FilamentUse> = {};
    let total = 0;
    try {
      for (let start = 0; ; start += PAGE_SIZE) {
        const res = await moonraker.request(
          'server.history.list',
          { limit: PAGE_SIZE, start, order: 'desc' },
          { path: '/server/history/list' },
        );
        if (gen !== this.generation) return;
        const jobs: CountedJob[] = res?.jobs ?? [];
        for (const job of jobs) {
          add(next, job, 1);
          const uuid = job.metadata?.uuid;
          if (uuid) add((byUuid[uuid] ??= {}), job, 1);
          addModel(models, job);
          addUse(usage, job, 1);
          if (paces.length < PACE_JOBS) paces.push(...paceOf(job));
        }
        total += jobs.length;
        // `count` in the answer is the size of this page, not of the history.
        if (jobs.length < PAGE_SIZE) break;
      }
      this.counts = next;
      this.byUuid = byUuid;
      this.paces = paces;
      this.models = models;
      this.usage = usage;
      this.jobs = total;
      this.loaded = true;
    } catch (e) {
      console.warn('Failed to load print counts', e);
    }
  }

  /** Call after deleting a history entry, so the counters stay in sync without a reload. */
  forget(job: CountedJob) {
    this.jobs = Math.max(0, this.jobs - 1);
    this.apply(job, -1);
  }

  private apply(job: CountedJob, delta: 1 | -1) {
    if (!this.loaded) return;
    const next = { ...this.counts };
    add(next, job, delta);
    this.counts = next;
    const usage = { ...this.usage };
    addUse(usage, job, delta);
    this.usage = usage;
    const uuid = job.metadata?.uuid;
    if (uuid) {
      const names = { ...this.byUuid[uuid] };
      add(names, job, delta);
      this.byUuid = { ...this.byUuid, [uuid]: names };
    }
  }
}

function addModel(models: Record<string, number>, job: CountedJob) {
  const model = job.metadata?.printer_model;
  if (model && job.status === 'completed') models[model] = (models[model] ?? 0) + 1;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Empty for a job that says nothing about the pace: cancelled, or without an estimate. */
function paceOf(job: CountedJob): PrintPace[] {
  const estimate = job.metadata?.estimated_time;
  if (job.status !== 'completed' || !estimate || !job.print_duration) return [];
  return [{ factor: job.print_duration / estimate, prep: Math.max(0, (job.total_duration ?? 0) - job.print_duration) }];
}

function add(map: Record<string, PrintCount>, job: CountedJob, delta: 1 | -1) {
  if (!job.filename || !job.status || job.status === 'in_progress') return;
  const found = map[job.filename] ?? NEVER;
  // A deleted history entry does not make the print undone.
  const prev = { ...found, last: Math.max(found.last, delta > 0 ? (job.start_time ?? 0) : 0) };
  const entry =
    job.status === 'completed'
      ? { ...prev, completed: Math.max(0, prev.completed + delta) }
      : { ...prev, failed: Math.max(0, prev.failed + delta) };
  map[job.filename] = entry;
}

export const printCounts = new PrintCounts();
