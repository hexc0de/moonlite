// Klipper's calibration commands for the Calibration tab. PID and shaper results end up in
// Klipper's pending config (see PendingConfigBanner); the shaper comparison exists only as
// console text, so it is collected from there.
import { moonraker } from './moonraker.svelte';

export interface ShaperFit {
  name: string;
  freq: number;
  /** Remaining vibrations, %. */
  vibrations: number;
  smoothing: number;
  /** mm/s², from the line after the fit. */
  maxAccel?: number;
}

export interface ShaperResult {
  fits: ShaperFit[];
  best: string | null;
}

export interface Screw {
  id: string;
  name: string;
  x: number;
  y: number;
}

export interface ScrewResult {
  z: number;
  sign: 'CW' | 'CCW';
  /** "MM:SS" on a clock face: 01:15 = one and a quarter turns. */
  adjust: string;
  is_base: boolean;
}

export interface HeaterPid {
  /** Config section, e.g. "heater_generic chamber". */
  section: string;
  /** Name for HEATER=. */
  name: string;
  maxTemp: number;
  current: Pid | null;
  /** Waiting for SAVE_CONFIG. */
  found: Pid | null;
}

export type Pid = [kp: number, ki: number, kd: number];

const FIT = /Fitted shaper '([^']+)' frequency = ([\d.]+) Hz \(vibrations = ([\d.]+)%, smoothing ~= ([\d.]+)/;
const FIT_ACCEL = /too much smoothing with '([^']+)', suggested max_accel <= ([\d.]+)/;
const FIT_START = /best input shaper parameters for (\w+) axis/;
const RECOMMENDED = /Recommended shaper_type_(\w+) = (\w+)/;
const FREQUENCY = /Testing frequency ([\d.]+) Hz/;

function readPid(options: Record<string, unknown> | null | undefined): Pid | null {
  const byKey = new Map(Object.entries(options ?? {}).map(([k, v]) => [k.toLowerCase(), Number(v)]));
  const pid = ['pid_kp', 'pid_ki', 'pid_kd'].map((k) => byKey.get(k));
  return pid.every((v) => v !== undefined && Number.isFinite(v)) ? (pid as Pid) : null;
}

class CalibrationStore {
  /** Command in progress: "screws", "shaper" or a heater section. */
  running = $state<string | null>(null);
  /** Frequency the resonance test is at, Hz. */
  frequency = $state<number | null>(null);
  /** Axis in lower case -> fits of the last test. */
  shapers = $state<Record<string, ShaperResult>>({});
  screwResults = $state.raw<Record<string, ScrewResult>>({});

  private axis = '';
  private printerId = '';

  screws: Screw[] = $derived.by(() => {
    const cfg = moonraker.config?.screws_tilt_adjust ?? {};
    return Object.keys(cfg)
      .filter((k) => /^screw\d+$/.test(k) && Array.isArray(cfg[k]))
      .map((id) => ({ id, name: String(cfg[`${id}_name`] ?? id), x: cfg[id][0], y: cfg[id][1] }));
  });

  heaters: HeaterPid[] = $derived.by(() => {
    const cfg = moonraker.config ?? {};
    return Object.keys(cfg)
      .filter((s) => /^(extruder\d*|heater_bed|heater_generic .+)$/.test(s) && cfg[s]?.heater_pin)
      .map((section) => ({
        section,
        name: section.split(' ').pop()!,
        maxTemp: Number(cfg[section].max_temp ?? 0),
        current: readPid(cfg[section]),
        found: readPid(moonraker.pendingConfig[section]),
      }));
  });

  hasAccelerometer = $derived(!!moonraker.config?.resonance_tester);

  constructor() {
    moonraker.onGcodeResponse((text) => text.split('\n').forEach((line) => this.parse(line)));
  }

  /** Called when the tab opens: results of one printer are not shown for another. */
  open(printerId: string) {
    if (printerId !== this.printerId) {
      this.printerId = printerId;
      this.running = null;
      this.frequency = null;
      this.shapers = {};
      this.screwResults = {};
    }
    void this.loadScrews();
  }

  private parse(line: string) {
    let m: RegExpMatchArray | null;
    if ((m = line.match(FREQUENCY))) {
      this.frequency = Number(m[1]);
    } else if ((m = line.match(FIT_START))) {
      this.frequency = null;
      this.axis = m[1].toLowerCase();
      this.shapers[this.axis] = { fits: [], best: null };
    } else if ((m = line.match(FIT))) {
      this.shapers[this.axis]?.fits.push({
        name: m[1],
        freq: Number(m[2]),
        vibrations: Number(m[3]),
        smoothing: Number(m[4]),
      });
    } else if ((m = line.match(FIT_ACCEL))) {
      const fit = this.shapers[this.axis]?.fits.find((f) => f.name === m![1]);
      if (fit) fit.maxAccel = Number(m[2]);
    } else if ((m = line.match(RECOMMENDED))) {
      const result = this.shapers[m[1].toLowerCase()];
      if (result) result.best = m[2];
    }
  }

  private async loadScrews() {
    if (this.screws.length === 0) return;
    const id = this.printerId;
    try {
      const res = await moonraker.call('printer.objects.query', { objects: { screws_tilt_adjust: ['results'] } });
      if (id === this.printerId) this.screwResults = res?.status?.screws_tilt_adjust?.results ?? {};
    } catch {
      // the last results stay
    }
  }

  /** Never during a job, whatever the print lock says. */
  private async run(what: string, script: string): Promise<boolean> {
    if (this.running || moonraker.isPrintActive) return false;
    this.running = what;
    try {
      return await moonraker.sendGcode(script);
    } finally {
      this.running = null;
      this.frequency = null;
    }
  }

  private homed(script: string): string {
    const axes = moonraker.state.toolhead.homed_axes ?? '';
    return ['x', 'y', 'z'].every((a) => axes.includes(a)) ? script : `G28\n${script}`;
  }

  async runScrews() {
    if (await this.run('screws', this.homed('SCREWS_TILT_CALCULATE'))) await this.loadScrews();
  }

  runPid(heater: HeaterPid, target: number) {
    return this.run(heater.section, `PID_CALIBRATE HEATER=${heater.name} TARGET=${target}`);
  }

  runShaper(axis: 'X' | 'Y' | null) {
    return this.run('shaper', this.homed(axis ? `SHAPER_CALIBRATE AXIS=${axis}` : 'SHAPER_CALIBRATE'));
  }
}

export const calibration = new CalibrationStore();
