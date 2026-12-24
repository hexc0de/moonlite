// Commands for the Macros card: the printer's own gcode_macro sections plus a few built-ins.
// Names, descriptions and parameters come from Klipper's parsed config (configfile.settings).
import { moonraker } from './moonraker.svelte';

export interface MacroParam {
  name: string;
  /** Literal default found in the macro's template, e.g. "215" for params.TEMP|default(215). */
  fallback?: string;
}

export interface MacroDef {
  /** Command as Klipper knows it (upper case); also the id stored in the settings. */
  name: string;
  /** i18n key of the label; macros of the printer show their name instead. */
  title?: string;
  description?: string;
  params: MacroParam[];
  /** Would ruin a loaded job, so the print lock blocks it while paused as well. */
  maintenance?: boolean;
}

const BUILTINS: (MacroDef & { needs?: string })[] = [
  { name: 'Z_TILT_ADJUST', title: 'z_tilt_short', params: [], maintenance: true, needs: 'z_tilt' },
  { name: 'BED_MESH_CALIBRATE', title: 'nav_bedmesh', params: [], maintenance: true, needs: 'bed_mesh' },
  { name: 'M84', title: 'motors_off_short', params: [], maintenance: true },
];

/** Shown until the user picks something for this printer. */
export const DEFAULT_MACROS = BUILTINS.map((b) => b.name);

const RETRY_MS = 5_000;
/** Klipper's own text for macros without a description. */
const NO_DESCRIPTION = 'G-Code macro';

const PARAM = /\bparams(?:\.([A-Z_][A-Z0-9_]*)|\[\s*['"]([A-Z_][A-Z0-9_]*)['"]\s*\])/g;
const DEFAULT = /^\s*\|\s*(?:default|d)\(\s*(-?\d+(?:\.\d+)?|'[^']*'|"[^"]*"|true|false)\s*[,)]/i;

/** Parameters a macro template reads, in order of first use. Klipper upper-cases their names. */
export function parseParams(gcode: string): MacroParam[] {
  const found = new Map<string, MacroParam>();
  const template = gcode.replace(/\{#[\s\S]*?#\}/g, '');
  for (const m of template.matchAll(PARAM)) {
    const name = m[1] ?? m[2];
    const param = found.get(name) ?? { name };
    found.set(name, param);
    const literal = template.slice(m.index + m[0].length).match(DEFAULT)?.[1];
    if (literal !== undefined && param.fallback === undefined) param.fallback = literal.replace(/^['"]|['"]$/g, '');
  }
  return [...found.values()];
}

/**
 * Macros worth a button. Left out: names starting with "_" (helpers by Klipper convention)
 * and macros that override a command (rename_existing), which other code calls.
 */
export function parseMacros(config: Record<string, any>): MacroDef[] {
  const own = Object.entries(config)
    .filter(([section]) => section.toLowerCase().startsWith('gcode_macro '))
    .map(([section, v]) => ({ name: section.slice('gcode_macro '.length).trim().toUpperCase(), v }))
    .filter(({ name, v }) => !name.startsWith('_') && !v?.rename_existing)
    .map(({ name, v }): MacroDef => {
      const description = String(v?.description ?? '').trim();
      return {
        name,
        description: description && description !== NO_DESCRIPTION ? description : undefined,
        params: parseParams(String(v?.gcode ?? '')),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const names = new Set(own.map((m) => m.name));
  return [...BUILTINS.filter((b) => !names.has(b.name) && (!b.needs || b.needs in config)), ...own];
}

/** "LOAD_FILAMENT TEMP=240"; blank values are left out so the macro's own default applies. */
export function macroScript(name: string, values: Record<string, string> = {}): string {
  // Commands like M600 take "S1", all others take "NAME=value" (Klipper's is_traditional_gcode).
  const traditional = /^[A-Z]\d+(\.\d+)?$/.test(name);
  const args = Object.entries(values)
    .map(([k, v]) => [k, v.trim()])
    .filter(([, v]) => v !== '')
    .map(([k, v]) => {
      if (traditional) return `${k}${v}`;
      return /^[\w.,:+-]+$/.test(v) ? `${k}=${v}` : `${k}="${v.replace(/["\\]/g, '\\$&')}"`;
    });
  return [name, ...args].join(' ');
}

class MacroStore {
  private defs = $state.raw<MacroDef[]>([]);
  private loadedFor = $state.raw<symbol | null>(null);
  private loadingFor: symbol | null = null;

  /** Commands Klipper is still working on. */
  running = $state<string[]>([]);
  /** Last entered parameters per command, kept until the page is reloaded. */
  values = $state<Record<string, Record<string, string>>>({});

  /** null until the config of the current Klipper session has been read. */
  get available(): MacroDef[] | null {
    return this.loadedFor && this.loadedFor === moonraker.klippySession ? this.defs : null;
  }

  async load() {
    const session = moonraker.klippySession;
    if (!session || this.loadedFor === session || this.loadingFor === session) return;
    this.loadingFor = session;
    try {
      const res = await moonraker.call('printer.objects.query', { objects: { configfile: ['settings'] } });
      if (moonraker.klippySession !== session) return;
      this.defs = parseMacros(res?.status?.configfile?.settings ?? {});
      this.loadedFor = session;
    } catch {
      setTimeout(() => this.load(), RETRY_MS);
    } finally {
      if (this.loadingFor === session) this.loadingFor = null;
    }
  }

  locked(def: MacroDef): boolean {
    return def.maintenance ? moonraker.machineLocked : moonraker.motionLocked;
  }

  async run(def: MacroDef, values?: Record<string, string>) {
    if (this.running.includes(def.name)) return;
    this.running.push(def.name);
    try {
      const script = macroScript(def.name, values);
      await (def.maintenance ? moonraker.machineGcode(script) : moonraker.runMacro(script));
    } finally {
      this.running = this.running.filter((n) => n !== def.name);
    }
  }
}

export const macros = new MacroStore();
