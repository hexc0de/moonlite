// Interface settings shared by every browser: enabled plugins, dashboard layouts,
// collapsed cards, chosen macros, temperature presets and maintenance reminders. Stored in the
// Moonraker database of the printer behind the page, with a localStorage copy for a fast start.
import { dbGet, dbSet } from './homeDb';
import { sanitizeTasks, type MaintenanceTask } from './maintenanceTasks';
import { storageGet, storageSet } from './storage';
import { sanitizePresets, type TempPreset } from './tempPresets';

export type ColumnCount = 1 | 2 | 3 | 4;

export interface DashboardLayout {
  /** Widget ids per column, top to bottom. */
  columns: string[][];
  /** Widgets the user hid in this layout. */
  hidden: string[];
}

export interface UiSettings {
  /** Plugin id -> enabled; a missing id means the plugin's default. */
  plugins: Record<string, boolean>;
  /** Saved layout per column count; a missing one means the built-in default. */
  layouts: Partial<Record<ColumnCount, DashboardLayout>>;
  /** Ids of collapsed dashboard cards (the same in every layout). */
  collapsed: string[];
  /** Printer id -> commands on the Macros card, in order; a missing id means the defaults. */
  macros: Record<string, string[]>;
  /** Printer id -> maintenance reminders. */
  maintenance: Record<string, MaintenanceTask[]>;
  /** Temperature presets; undefined means the built-in ones. */
  presets?: TempPreset[];
}

const CACHE_KEY = 'moonlite_settings';
const DB_KEY = 'settings';
const SAVE_DELAY_MS = 600;

const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

function sanitize(raw: any): UiSettings {
  const out: UiSettings = { plugins: {}, layouts: {}, collapsed: [], macros: {}, maintenance: {} };
  if (!raw || typeof raw !== 'object') return out;
  if (raw.plugins && typeof raw.plugins === 'object') {
    for (const [id, on] of Object.entries(raw.plugins)) if (typeof on === 'boolean') out.plugins[id] = on;
  }
  if (raw.layouts && typeof raw.layouts === 'object') {
    for (const n of [1, 2, 3, 4] as ColumnCount[]) {
      const l = raw.layouts[n];
      if (l && Array.isArray(l.columns) && l.columns.every(isStringList) && isStringList(l.hidden)) {
        out.layouts[n] = { columns: l.columns, hidden: l.hidden };
      }
    }
  }
  if (isStringList(raw.collapsed)) out.collapsed = raw.collapsed;
  if (raw.macros && typeof raw.macros === 'object') {
    for (const [id, names] of Object.entries(raw.macros)) if (isStringList(names)) out.macros[id] = names;
  }
  if (raw.maintenance && typeof raw.maintenance === 'object') {
    for (const [id, tasks] of Object.entries(raw.maintenance)) out.maintenance[id] = sanitizeTasks(tasks);
  }
  out.presets = sanitizePresets(raw.presets);
  return out;
}

function readCache(): UiSettings {
  try {
    return sanitize(JSON.parse(storageGet(CACHE_KEY) ?? '{}'));
  } catch {
    return sanitize({});
  }
}

class SettingsStore {
  data = $state<UiSettings>(readCache());

  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  /** Parts changed here and not yet written: a late load must not overwrite them. */
  private changed = new Set<keyof UiSettings>();
  private saving = false;

  constructor() {
    void this.load();
    // Another browser may have changed something while this tab was in the background.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void this.load();
    });
  }

  private get dirty(): boolean {
    return this.changed.size > 0 || this.saving;
  }

  pluginEnabled(id: string, fallback = true): boolean {
    return this.data.plugins[id] ?? fallback;
  }

  setPlugin(id: string, enabled: boolean) {
    this.data.plugins[id] = enabled;
    this.save('plugins');
  }

  layout(n: ColumnCount): DashboardLayout | undefined {
    return this.data.layouts[n];
  }

  setLayout(n: ColumnCount, layout: DashboardLayout | undefined) {
    if (layout) this.data.layouts[n] = layout;
    else delete this.data.layouts[n];
    this.save('layouts');
  }

  resetLayouts() {
    this.data.layouts = {};
    this.save('layouts');
  }

  isCollapsed(id: string): boolean {
    return this.data.collapsed.includes(id);
  }

  toggleCollapsed(id: string) {
    this.data.collapsed = this.isCollapsed(id)
      ? this.data.collapsed.filter((c) => c !== id)
      : [...this.data.collapsed, id];
    this.save('collapsed');
  }

  macros(printerId: string): string[] | undefined {
    return this.data.macros[printerId];
  }

  setMacros(printerId: string, names: string[]) {
    this.data.macros[printerId] = names;
    this.save('macros');
  }

  maintenance(printerId: string): MaintenanceTask[] {
    return this.data.maintenance[printerId] ?? [];
  }

  setMaintenance(printerId: string, tasks: MaintenanceTask[]) {
    this.data.maintenance[printerId] = tasks;
    this.save('maintenance');
  }

  setPresets(presets: TempPreset[] | undefined) {
    this.data.presets = presets;
    this.save('presets');
  }

  private async load() {
    let value: unknown;
    try {
      value = await dbGet(DB_KEY);
    } catch {
      return; // Moonraker unreachable: keep the cached copy
    }
    if (this.dirty) return;
    if (value === undefined) {
      // First start with this database: publish what this browser had.
      if (storageGet(CACHE_KEY)) this.save(...(Object.keys(this.data) as (keyof UiSettings)[]));
      return;
    }
    this.adopt(value);
  }

  /** Takes over the stored settings; the page only redraws when something is different. */
  private adopt(value: unknown) {
    const next = sanitize(value);
    const json = JSON.stringify(next);
    if (json !== JSON.stringify(this.data)) this.data = next;
    storageSet(CACHE_KEY, json);
  }

  /** Writes the cache now and the database shortly after (drags change the layout often). */
  private save(...parts: (keyof UiSettings)[]) {
    for (const part of parts) this.changed.add(part);
    storageSet(CACHE_KEY, JSON.stringify($state.snapshot(this.data)));
    this.scheduleWrite();
  }

  private scheduleWrite() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      if (this.saving) this.scheduleWrite();
      else void this.write();
    }, SAVE_DELAY_MS);
  }

  /** Puts only the parts changed here over the stored settings, so an old tab cannot undo the rest. */
  private async write() {
    const parts = [...this.changed];
    this.changed.clear();
    this.saving = true;
    try {
      const stored = await dbGet(DB_KEY);
      const local = $state.snapshot(this.data) as UiSettings;
      const merged: Record<string, unknown> = stored && typeof stored === 'object' ? { ...stored } : {};
      for (const part of parts) merged[part] = local[part];
      await dbSet(DB_KEY, merged);
      if (this.changed.size === 0) this.adopt(merged);
    } catch (e) {
      for (const part of parts) this.changed.add(part); // goes along with the next change
      console.warn('Could not save the settings to Moonraker', e);
    } finally {
      this.saving = false;
    }
  }
}

export const settings = new SettingsStore();
