// Saved printers: the one behind this page ("local") plus remote Moonraker instances.
// The list lives in the local printer's Moonraker database, so it is entered once and
// shows up in every browser; localStorage keeps a copy for a fast start and offline use.
import { moonraker, homeTarget, targetBaseUrl, type Target } from './moonraker.svelte';
import { printCounts } from './printCounts.svelte';
import { storageGet, storageRemove, storageSet } from './storage';

export interface PrinterEntry {
  id: string;
  name: string;
  /** Empty for the local printer (reached through the page's own origin). */
  host: string;
  /** Empty means the default port of the page protocol (nginx in front of Moonraker). */
  port: string;
}

export type PrinterActivity = 'printing' | 'paused' | 'idle' | 'error' | 'offline' | 'unknown';

export interface PrinterStatus {
  activity: PrinterActivity;
  /** 0..1 while printing or paused. */
  progress?: number;
}

export const LOCAL_ID = 'local';

const LIST_KEY = 'moonlite_printers';
const SELECTED_KEY = 'moonlite_printer';
const LOCAL_NAME_KEY = 'moonlite_local_name';
const URL_PARAM = 'printer';
const DB_NAMESPACE = 'moonlite';
const DB_KEY = 'printers';
const STATUS_POLL_MS = 10_000;
const REQUEST_TIMEOUT_MS = 5_000;

function isEntry(v: any): v is PrinterEntry {
  return v && typeof v.id === 'string' && typeof v.name === 'string' && typeof v.host === 'string' && v.host !== '';
}

function sanitize(list: unknown): PrinterEntry[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter(isEntry)
    .filter((p) => p.id !== LOCAL_ID)
    .map((p) => ({ id: p.id, name: p.name, host: p.host, port: typeof p.port === 'string' ? p.port : '' }));
}

function readCache(): PrinterEntry[] {
  try {
    return sanitize(JSON.parse(storageGet(LIST_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

function requestedId(): string {
  const fromUrl = new URLSearchParams(window.location.search).get(URL_PARAM);
  return fromUrl || storageGet(SELECTED_KEY) || LOCAL_ID;
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'printer'
  );
}

async function fetchJson(url: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  return res.json();
}

/** Result of checking an address before it is saved. */
export type ProbeResult = { ok: true; hostname: string } | { ok: false };

class PrinterList {
  remote = $state<PrinterEntry[]>(readCache());
  currentId = $state(LOCAL_ID);
  /** Host name of the local printer, remembered from its last connection. */
  localName = $state(storageGet(LOCAL_NAME_KEY) ?? '');
  /** Last polled status of every printer that is not the current one. */
  statuses = $state<Record<string, PrinterStatus>>({});

  /** Entries found in the old single-address setting, merged into the shared list once. */
  private legacy: PrinterEntry[] = [];
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  /** A requested printer the cached list does not know yet; looked up again in the shared list. */
  private pendingId: string | null = null;

  constructor() {
    this.migrateLegacyHost();
    const wanted = requestedId();
    this.currentId = this.resolve(wanted);
    // Keep ?printer= in the address until the shared list says whether that printer exists.
    if (this.currentId !== wanted) this.pendingId = wanted;
    else this.syncUrl();
    this.applyTarget();
    void this.loadShared();

    $effect.root(() => {
      // Remember the local printer's host name for the switcher while another one is shown.
      $effect(() => {
        const name = moonraker.printerName;
        if (this.currentId === LOCAL_ID && name && name !== this.localName) {
          this.localName = name;
          storageSet(LOCAL_NAME_KEY, name);
        }
      });
      // Statuses of the other printers: only needed once there is more than one.
      $effect(() => {
        if (this.remote.length === 0) return;
        void this.currentId;
        this.pollStatuses();
        this.pollTimer = setInterval(() => this.pollStatuses(), STATUS_POLL_MS);
        return () => {
          if (this.pollTimer) clearInterval(this.pollTimer);
          this.pollTimer = null;
        };
      });
    });
  }

  get local(): PrinterEntry {
    return { id: LOCAL_ID, name: this.localName || window.location.hostname || 'Moonraker', host: '', port: '' };
  }

  get all(): PrinterEntry[] {
    return [this.local, ...this.remote];
  }

  get current(): PrinterEntry {
    return this.all.find((p) => p.id === this.currentId) ?? this.local;
  }

  get multiple(): boolean {
    return this.remote.length > 0;
  }

  target(p: PrinterEntry): Target {
    return p.id === LOCAL_ID ? homeTarget() : { host: p.host, port: p.port };
  }

  /** "host[:port]" shown under the name. */
  address(p: PrinterEntry): string {
    if (p.id === LOCAL_ID) return window.location.host;
    return p.port ? `${p.host}:${p.port}` : p.host;
  }

  /** Live status for the current printer, last polled status for the others. */
  statusOf(id: string): PrinterStatus {
    if (id !== this.currentId) return this.statuses[id] ?? { activity: 'unknown' };
    if (!moonraker.connected) return { activity: moonraker.connecting ? 'unknown' : 'offline' };
    const st = moonraker.state;
    if (st.klippy !== 'ready') return { activity: 'error' };
    const progress = st.display_status?.progress || st.print.progress || 0;
    if (st.print.state === 'printing') return { activity: 'printing', progress };
    if (st.print.state === 'paused') return { activity: 'paused', progress };
    return { activity: 'idle' };
  }

  /** localStorage key of the camera address, separate for every printer. */
  cameraKey(): string {
    return this.currentId === LOCAL_ID ? 'klipper_camera_path' : `klipper_camera_path:${this.currentId}`;
  }

  select(id: string) {
    this.pendingId = null;
    const next = this.resolve(id);
    if (next === this.currentId) return;
    this.currentId = next;
    storageSet(SELECTED_KEY, next);
    this.syncUrl();
    printCounts.reset();
    this.applyTarget();
  }

  /** Adds a printer and returns its id. */
  add(entry: Omit<PrinterEntry, 'id'>): string {
    const id = this.uniqueId(entry.name || entry.host);
    this.remote = [...this.remote, { ...entry, id }];
    void this.save();
    return id;
  }

  update(id: string, entry: Omit<PrinterEntry, 'id'>) {
    const prev = this.remote.find((p) => p.id === id);
    if (!prev) return;
    this.remote = this.remote.map((p) => (p.id === id ? { ...entry, id } : p));
    if (id === this.currentId && (prev.host !== entry.host || prev.port !== entry.port)) this.applyTarget();
    void this.save();
  }

  remove(id: string) {
    if (id === LOCAL_ID) return;
    if (id === this.currentId) this.select(LOCAL_ID);
    this.remote = this.remote.filter((p) => p.id !== id);
    delete this.statuses[id];
    storageRemove(`klipper_camera_path:${id}`);
    void this.save();
  }

  /** Checks that Moonraker answers at the address (which also proves CORS lets this page in). */
  async probe(host: string, port: string): Promise<ProbeResult> {
    const base = targetBaseUrl({ host, port });
    try {
      await fetchJson(`${base}/server/info`);
    } catch {
      return { ok: false };
    }
    try {
      const info = await fetchJson(`${base}/printer/info`);
      return { ok: true, hostname: info?.result?.hostname ?? '' };
    } catch {
      return { ok: true, hostname: '' }; // Moonraker is up, Klipper is not
    }
  }

  // --- internals --------------------------------------------------------------

  private resolve(id: string): string {
    return id === LOCAL_ID || this.remote.some((p) => p.id === id) ? id : LOCAL_ID;
  }

  private uniqueId(name: string): string {
    const base = slugify(name);
    const taken = new Set([LOCAL_ID, ...this.remote.map((p) => p.id)]);
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    return id;
  }

  private applyTarget() {
    moonraker.setTarget(this.target(this.current));
  }

  /** ?printer=<id> in the address, so a tab or a bookmark stays on its printer. */
  private syncUrl() {
    const url = new URL(window.location.href);
    if (this.currentId === LOCAL_ID) url.searchParams.delete(URL_PARAM);
    else url.searchParams.set(URL_PARAM, this.currentId);
    if (url.href !== window.location.href) history.replaceState(history.state, '', url);
  }

  /** The address saved by the old header editor becomes a regular entry. */
  private migrateLegacyHost() {
    const host = storageGet('klipper_host');
    if (!host) return;
    const port = storageGet('klipper_port') ?? '7125';
    storageRemove('klipper_host');
    storageRemove('klipper_port');
    let entry = this.remote.find((p) => p.host === host && p.port === port);
    if (!entry) {
      entry = { id: this.uniqueId(host), name: host, host, port };
      this.remote = [...this.remote, entry];
      this.writeCache();
    }
    this.legacy.push(entry);
    if (!new URLSearchParams(window.location.search).get(URL_PARAM)) storageSet(SELECTED_KEY, entry.id);
  }

  private get dbUrl(): string {
    return `${targetBaseUrl(homeTarget())}/server/database/item`;
  }

  /** Reads the shared list; the first time it is missing, the local copy becomes the shared list. */
  private async loadShared() {
    await this.readShared();
    // The requested printer may only be known now (a link opened in a fresh browser).
    // A printer removed in another browser falls back to the local one.
    const wanted = this.pendingId ?? this.currentId;
    this.pendingId = null;
    if (this.resolve(wanted) !== this.currentId) this.select(wanted);
    else this.syncUrl();
  }

  private async readShared() {
    let shared: PrinterEntry[] | null = null;
    try {
      const res = await fetchJson(`${this.dbUrl}?namespace=${DB_NAMESPACE}&key=${DB_KEY}`);
      shared = sanitize(res?.result?.value);
    } catch (e: any) {
      if (e?.status !== 404) return; // local Moonraker unreachable: keep the cached copy
    }

    if (shared === null) {
      if (this.remote.length) await this.save();
      return;
    }

    const missing = this.legacy.filter((l) => !shared.some((p) => p.host === l.host && p.port === l.port));
    this.remote = [...shared, ...missing];
    this.writeCache();
    if (missing.length) await this.save();
  }

  private writeCache() {
    storageSet(LIST_KEY, JSON.stringify(this.remote));
  }

  private async save() {
    this.writeCache();
    try {
      await fetchJson(this.dbUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ namespace: DB_NAMESPACE, key: DB_KEY, value: $state.snapshot(this.remote) }),
      });
    } catch (e) {
      console.warn('Could not save the printer list to Moonraker', e);
    }
  }

  private async pollStatuses() {
    if (document.hidden) return;
    const others = this.all.filter((p) => p.id !== this.currentId);
    await Promise.all(
      others.map(async (p) => {
        this.statuses[p.id] = await this.queryStatus(p);
      }),
    );
  }

  private async queryStatus(p: PrinterEntry): Promise<PrinterStatus> {
    const base = targetBaseUrl(this.target(p));
    let res: any;
    try {
      res = await fetchJson(`${base}/printer/objects/query?webhooks=state&print_stats=state&display_status=progress`);
    } catch (e: any) {
      // Moonraker answered but Klipper is not ready
      return { activity: typeof e?.status === 'number' ? 'error' : 'offline' };
    }
    const st = res?.result?.status ?? {};
    if (st.webhooks?.state !== 'ready') return { activity: 'error' };
    const progress = st.display_status?.progress ?? 0;
    if (st.print_stats?.state === 'printing') return { activity: 'printing', progress };
    if (st.print_stats?.state === 'paused') return { activity: 'paused', progress };
    return { activity: 'idle' };
  }
}

export const printers = new PrinterList();
