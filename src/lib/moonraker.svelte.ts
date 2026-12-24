import { i18n } from './i18n.svelte';
import { errorMessage, ui } from './ui.svelte';

export interface PrinterState {
  klippy: string;
  klippyMessage: string;
  print: {
    state: string;
    filename: string;
    progress: number;
    print_duration: number;
    total_duration: number;
    estimated_time: number;
    filament_used: number;
    message: string;
    info?: { current_layer?: number | null; total_layer?: number | null };
    thumbnail?: string;
    /** Where the G-code lines begin and end in the file. */
    gcode_start_byte?: number;
    gcode_end_byte?: number;
    layer_count?: number;
    layer_height?: number;
    first_layer_height?: number;
    filament_type?: string;
    slicer?: string;
    /** Slicer plan for the whole file: length in mm, weight in g. */
    filament_total?: number;
    filament_weight_total?: number;
  };
  display_status: {
    progress: number;
    /** Text of the last M117; null after a bare M117. */
    message: string | null;
  };
  virtual_sdcard: {
    progress: number;
    file_position: number;
    file_size: number;
    is_active: boolean;
  };
  extruder: {
    temperature: number;
    target: number;
    power: number;
    /** Undefined until Klipper reports it. */
    pressure_advance?: number;
    smooth_time?: number;
  };
  heater_bed: {
    temperature: number;
    target: number;
    power: number;
  };
  toolhead: {
    position: [number, number, number, number];
    homed_axes: string;
    /** Live limits of SET_VELOCITY_LIMIT / M204: mm/s and mm/s². */
    max_velocity?: number;
    max_accel?: number;
    axis_minimum?: number[];
    axis_maximum?: number[];
  };
  fan: {
    speed: number;
  };
  gcode_move: {
    gcode_position: [number, number, number, number];
    /** Offsets set by SET_GCODE_OFFSET; index 2 is the babystep Z-offset. */
    homing_origin?: number[];
    speed_factor: number;
    extrude_factor: number;
  };
  /** Live extruder speed in mm/s of filament (negative while retracting). */
  motion: {
    live_extruder_velocity: number;
  };
  sensors: Record<string, { temperature?: number; target?: number; power?: number }>;
  /** Optional peripherals. A field stays undefined when the printer has no such object. */
  misc: {
    cameralight?: number;
    hotend_fan_speed?: number;
    board_fan_speed?: number;
    filament_detected?: boolean;
    /** The sensor pauses the print on a runout. Klipper switches it on again at every start. */
    filament_sensor_enabled?: boolean;
  };
}

/** A labelled part of the current file ([exclude_object], EXCLUDE_OBJECT_DEFINE lines of the slicer). */
export interface PrintObject {
  name: string;
  center?: [number, number];
  /** Outline on the bed, mm. */
  polygon?: [number, number][];
}

/** Variables of the SET_PRINT_STATS_INFO macro in mainsail.cfg: the pause waiting for a layer. */
export interface LayerPause {
  next: { enable: boolean; call: string };
  at: { enable: boolean; layer: number; call: string };
}

export interface ExcludeObjectState {
  objects: PrintObject[];
  excluded_objects: string[];
  current_object: string | null;
}

/** One Klipper micro-controller ("mcu", "mcu extra_mcu", ...). */
export interface McuStatus {
  /** Klipper object name, e.g. "mcu extra_mcu". */
  key: string;
  /** Short name for display, e.g. "extra_mcu". */
  name: string;
  /** Chip from mcu_constants, e.g. "stm32f103xe". */
  chip?: string;
  version?: string;
  /** Task load as a fraction: (avg + 3 * stddev) / 2.5 ms, as Mainsail/Fluidd compute it. */
  load: number;
  /** Fraction of time the MCU is awake. */
  awake: number;
  /** Measured clock, Hz. */
  freq?: number;
  /** Bytes re-sent to the MCU since Klipper started (lost or corrupted packets). */
  retransmits: number;
}

/** Host and MCU health from Moonraker's machine/server APIs and Klipper's mcu objects. */
export interface SystemState {
  /** Overall CPU usage, %. */
  cpu?: number;
  memTotal?: number; // kB
  memAvailable?: number; // kB
  cpuTemp?: number | null;
  /** Host boot time, epoch seconds (system_uptime is only in the initial proc_stats). */
  bootTime?: number;
  throttled?: { bits: number; flags: string[] } | null;
  network?: { iface: string; bandwidth: number }; // bytes/s
  /** Disk holding the gcodes folder, bytes. */
  disk?: { total: number; used: number; free: number };
  info: { arch?: string; cores?: number; distro?: string; kernel?: string; moonraker?: string; klipper?: string };
  mcus: McuStatus[];
}

export type SystemWarningId = 'disk' | 'memory' | 'cpu_temp' | 'throttled' | 'mcu_load';

export interface SystemWarning {
  id: SystemWarningId;
  /** Short value for the message, e.g. "0.78 GB" or "82%". */
  value: string;
}

/** Thresholds for the header warning chip. */
export const SYSTEM_LIMITS = {
  diskFreeBytes: 1024 ** 3, // < 1 GB free
  diskUsedPct: 85,
  memAvailablePct: 10,
  cpuTempC: 75,
  mcuLoad: 0.8,
};

/** Klipper's MCU task budget used to turn task time into a load fraction. */
const MCU_TASK_BUDGET_S = 0.0025;

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(0)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

export interface LogMessage {
  id: number;
  time: string;
  text: string;
  type: 'in' | 'out' | 'err';
}

export interface TempPoint {
  time: number;
  extruder: number;
  extruderTarget: number;
  bed: number;
  bedTarget: number;
}

export interface SpoolData {
  id: number;
  color_hex?: string;
  colors?: { r: number; g: number; b: number }[];
  remaining_filament?: number;
  filament?: {
    name?: string;
    material?: string;
    vendor?: { name: string };
    manufacturer?: string;
    color_hex?: string;
    weight?: number;
    /** Price of a full spool; a price of the spool itself comes first. */
    price?: number;
    settings_extruder_temp?: number;
    settings_bed_temp?: number;
  };
  remaining_weight?: number;
  price?: number;
  /** Gross weight: filament plus the empty spool (Spoolman 1.x). Spoolman 0.x has no net_weight and reports the net weight here. */
  initial_weight?: number;
  /** Net filament weight of a new spool (Spoolman 1.x). */
  net_weight?: number;
  remaining_length?: number;
  /** ISO date of the last extrusion from this spool. */
  last_used?: string | null;
  used_length?: number;
  used_weight?: number;
}

export interface Thumbnail {
  width: number;
  height: number;
  relative_path: string;
}

/** Peripheral objects discovered via printer.objects.list (null when absent). */
interface PeripheralObjects {
  light: string | null;
  heaterFan: string | null;
  controllerFan: string | null;
  filamentSensor: string | null;
}

function isMcuObject(name: string): boolean {
  return name === 'mcu' || name.startsWith('mcu ');
}

/** A line of a software update (notify_update_response). */
export interface UpdateEvent {
  application?: string;
  message?: string;
  complete?: boolean;
}

/** JSON-RPC error returned by Moonraker/Klipper (as opposed to a local transport error). */
export class RpcError extends Error {
  code: number;
  constructor(message: string, code: number) {
    super(message);
    this.code = code;
  }
}

const CORE_OBJECTS = [
  'print_stats',
  'display_status',
  'virtual_sdcard',
  'extruder',
  'heater_bed',
  'toolhead',
  'fan',
  'gcode_move',
  'exclude_object',
];

const RPC_TIMEOUT_MS = 10_000;
const CONNECT_TIMEOUT_MS = 8_000;
const RECONNECT_MIN_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;
/** mainsail.cfg overrides this command to count layers and pause at the chosen one. */
const LAYER_PAUSE_OBJECT = 'gcode_macro SET_PRINT_STATS_INFO';
/** HelixScreen's macros keep the step of START_PRINT in this object. */
const START_PHASE_OBJECT = 'gcode_macro _HELIX_STATE';
const KLIPPY_RETRY_MS = 5_000;
const TEMP_SAMPLE_MS = 2_000;
const TEMP_HISTORY_POINTS = 60;
const LOG_LIMIT = 100;

function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

function dirname(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? '' : path.slice(0, idx + 1);
}

export interface Target {
  host: string;
  port: string;
}

/**
 * The Moonraker behind this page (the "local" printer):
 * - in production nginx proxies /websocket and /server on the page's own origin;
 * - in development the Vite dev server does the same when VITE_PRINTER_HOST is set
 *   (no CORS, works over HTTPS);
 * - a dev server without VITE_PRINTER_HOST talks to Moonraker on the page host, port 7125.
 */
export function homeTarget(): Target {
  if (import.meta.env.PROD || import.meta.env.VITE_PRINTER_HOST) {
    return { host: window.location.hostname, port: window.location.port };
  }
  return { host: window.location.hostname || 'localhost', port: '7125' };
}

/** http(s)://host[:port] for a Moonraker target, with the page's protocol. */
export function targetBaseUrl(target: Target): string {
  const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
  return `${protocol}//${target.port ? `${target.host}:${target.port}` : target.host}`;
}

function emptyPrint(): PrinterState['print'] {
  return {
    state: 'standby',
    filename: '',
    progress: 0,
    print_duration: 0,
    total_duration: 0,
    estimated_time: 0,
    filament_used: 0,
    message: '',
  };
}

function emptyExcludeObject(): ExcludeObjectState {
  return { objects: [], excluded_objects: [], current_object: null };
}

function initialState(): PrinterState {
  return {
  klippy: 'disconnected',
  klippyMessage: '',
  print: emptyPrint(),
  display_status: {
    progress: 0,
    message: '',
  },
  virtual_sdcard: {
    progress: 0,
    file_position: 0,
    file_size: 0,
    is_active: false,
  },
  extruder: { temperature: 0, target: 0, power: 0 },
  heater_bed: { temperature: 0, target: 0, power: 0 },
  toolhead: { position: [0, 0, 0, 0], homed_axes: '' },
  fan: { speed: 0 },
  gcode_move: {
    gcode_position: [0, 0, 0, 0],
    speed_factor: 1,
    extrude_factor: 1,
  },
  motion: { live_extruder_velocity: 0 },
  sensors: {},
  misc: {},
};
}

class MoonrakerClient {
  host = $state('');
  port = $state('');
  connected = $state(false);
  connecting = $state(false);
  error = $state<string | null>(null);
  /** Host name reported by Klipper (printer.info); empty until known. */
  printerName = $state('');

  // Safety Lock: on by default to prevent accidental clicks while printing!
  safetyLock = $state(true);

  state = $state<PrinterState>(initialState());

  /**
   * printer.cfg as Klipper parsed it, with its defaults (configfile.settings); section names in
   * lower case. A new object for every Klipper start or reconnect; null before the first one.
   */
  config = $state.raw<Record<string, any> | null>(null);

  /** Values waiting for SAVE_CONFIG: section -> options, or null for a section to be removed. */
  pendingConfig = $state.raw<Record<string, Record<string, string> | null>>({});

  /** Parts of the current file; raw because Klipper always sends whole lists. */
  excludeObject = $state.raw<ExcludeObjectState>(emptyExcludeObject());

  system = $state<SystemState>({ info: {}, mcus: [] });
  /** null = the printer has no macros to pause at a layer. */
  layerPause = $state<LayerPause | null>(null);
  /** Step of the print preparation, e.g. BED_MESH; null when the macros of the printer do not tell. */
  startPhase = $state<string | null>(null);
  /** Moonraker components (server.info), e.g. 'spoolman'; null until known. */
  components = $state<string[] | null>(null);
  /** Moonraker knows an enabled webcam; null until known. */
  hasCamera = $state<boolean | null>(null);

  logs = $state<LogMessage[]>([]);
  tempHistory = $state<TempPoint[]>([]);

  /** Bumped (debounced) whenever Moonraker reports a change in the file list. */
  filesVersion = $state(0);

  spoolman = $state<{
    spool_id: number | null;
    spool: SpoolData | null;
    loading: boolean;
  }>({
    spool_id: null,
    spool: null,
    loading: false,
  });

  private gcodeListeners = new Set<(text: string) => void>();
  private historyListeners = new Set<(event: { action: string; job?: any }) => void>();
  private updateListeners = new Set<(event: UpdateEvent | null) => void>();
  /** systemd unit of Klipper; differs on hosts with several printers. */
  private klipperService = 'klipper';

  private objects: PeripheralObjects = { light: null, heaterFan: null, controllerFan: null, filamentSensor: null };
  private reqId = 1;
  private pending = new Map<
    number,
    { resolve: (val: any) => void; reject: (err: any) => void; timer: ReturnType<typeof setTimeout> | null }
  >();
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectDelay = RECONNECT_MIN_MS;
  private klippyRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private filesTimer: ReturnType<typeof setTimeout> | null = null;
  private tempTimer: ReturnType<typeof setInterval> | null = null;
  private destroyed = false;
  private klippyInitRunning = false;

  // No connection until setTarget(): the printer list decides which Moonraker to use.

  /** Subscribe to notify_history_changed ({action: 'added' | 'finished', job}); returns an unsubscribe function. */
  onHistoryChanged(fn: (event: { action: string; job?: any }) => void): () => void {
    this.historyListeners.add(fn);
    return () => this.historyListeners.delete(fn);
  }

  /** Output of a running software update; null = the versions were checked anew. Returns an unsubscribe function. */
  onUpdateEvent(fn: (event: UpdateEvent | null) => void): () => void {
    this.updateListeners.add(fn);
    return () => this.updateListeners.delete(fn);
  }

  /** Every console answer of Klipper (may hold several lines); returns an unsubscribe function. */
  onGcodeResponse(fn: (text: string) => void): () => void {
    this.gcodeListeners.add(fn);
    return () => this.gcodeListeners.delete(fn);
  }

  // --- Addressing -----------------------------------------------------------

  /** True when Moonraker is reached through the page's own origin (nginx / Vite proxy). */
  get sameOrigin(): boolean {
    return this.host === window.location.hostname && this.port === window.location.port;
  }

  /** "host" or "host:port" */
  get address(): string {
    return this.port ? `${this.host}:${this.port}` : this.host;
  }

  get baseUrl(): string {
    return targetBaseUrl(this);
  }

  apiUrl(path: string): string {
    return `${this.baseUrl}${path}`;
  }

  /** URL of a file served by Moonraker, e.g. fileUrl('gcodes', 'dir/part.gcode'). */
  fileUrl(root: string, path: string): string {
    return `${this.baseUrl}/server/files/${root}/${encodePath(path)}`;
  }

  /**
   * Thumbnail URL for a G-code file. Moonraker reports `relative_path`
   * relative to the directory of the G-code file, not to the gcodes root.
   */
  thumbnailUrl(
    gcodePath: string,
    thumbnails: Thumbnail[] | undefined | null,
    prefer: 'largest' | 'small' = 'largest',
  ): string | undefined {
    if (!thumbnails || thumbnails.length === 0) return undefined;
    const sorted = [...thumbnails].sort((a, b) => b.width - a.width);
    const best =
      prefer === 'largest' ? sorted[0] : sorted.find((t) => t.width <= 160 && t.width >= 32) ?? sorted[sorted.length - 1];
    return this.fileUrl('gcodes', dirname(gcodePath) + best.relative_path);
  }

  /**
   * Connect to another Moonraker. Everything learned from the previous one (status,
   * temperatures, console, system info, spool) is dropped first, so no value of one
   * printer is ever shown for another.
   */
  setTarget(target: Target) {
    if (this.ws && target.host === this.host && target.port === this.port) return;
    this.disconnect();
    this.resetPrinterData();
    this.host = target.host;
    this.port = target.port;
    this.error = null;
    this.reconnectDelay = RECONNECT_MIN_MS;
    this.connect();
  }

  private resetPrinterData() {
    this.state = initialState();
    this.config = null;
    this.pendingConfig = {};
    this.excludeObject = emptyExcludeObject();
    this.system = { info: {}, mcus: [] };
    this.components = null;
    this.hasCamera = null;
    this.logs = [];
    this.tempHistory = [];
    this.printerName = '';
    this.spoolman = { spool_id: null, spool: null, loading: false };
    this.objects = { light: null, heaterFan: null, controllerFan: null, filamentSensor: null };
    if (this.filesTimer) clearTimeout(this.filesTimer);
    this.filesTimer = null;
  }

  // --- Connection lifecycle -------------------------------------------------

  get isWsOpen(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  connect() {
    if (this.destroyed || this.ws) return;
    this.connecting = true;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${this.address}/websocket`;

    let socket: WebSocket;
    try {
      socket = new WebSocket(wsUrl);
    } catch (err) {
      this.error = errorMessage(err) || 'Connection failed';
      this.connecting = false;
      this.scheduleReconnect();
      return;
    }
    this.ws = socket;

    // A powered-off host on the LAN may never answer: give up after a while so the error
    // (and the hint for remote printers) shows instead of an endless "Connecting".
    const openTimer = setTimeout(() => {
      if (this.ws !== socket || socket.readyState !== WebSocket.CONNECTING) return;
      this.error = 'Connection timed out';
      socket.close();
    }, CONNECT_TIMEOUT_MS);

    // Every handler checks that it still belongs to the current socket, so a
    // late event from a socket we already replaced can never clobber state.
    socket.onopen = () => {
      clearTimeout(openTimer);
      if (this.ws !== socket) return;
      this.connected = true;
      this.connecting = false;
      this.error = null;
      this.reconnectDelay = RECONNECT_MIN_MS;
      this.addLog(`Connected to Moonraker at ${this.address}`, 'in');
      this.startTempSampling();
      this.initKlippy();
      this.fetchSpoolmanData();
      this.fetchSystemInfo();
    };

    socket.onmessage = (event) => {
      if (this.ws !== socket) return;
      this.handleMessage(event.data);
    };

    socket.onerror = () => {
      if (this.ws !== socket) return;
      this.error = 'WebSocket connection error';
    };

    socket.onclose = () => {
      clearTimeout(openTimer);
      if (this.ws !== socket) return;
      this.ws = null;
      this.handleSocketLost();
      this.scheduleReconnect();
    };
  }

  disconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    const socket = this.ws;
    this.ws = null;
    if (socket) {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;
      socket.close();
    }
    this.handleSocketLost();
  }

  destroy() {
    this.destroyed = true;
    this.disconnect();
  }

  private scheduleReconnect() {
    if (this.destroyed) return;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, this.reconnectDelay);
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, RECONNECT_MAX_MS);
  }

  private handleSocketLost() {
    this.connected = false;
    this.connecting = false;
    this.state.klippy = 'disconnected';
    this.stopTempSampling();
    if (this.klippyRetryTimer) clearTimeout(this.klippyRetryTimer);
    this.klippyRetryTimer = null;
    for (const [id, handler] of this.pending) {
      if (handler.timer) clearTimeout(handler.timer);
      handler.reject(new Error('WebSocket closed'));
      this.pending.delete(id);
    }
  }

  private startTempSampling() {
    if (this.tempTimer) return;
    this.tempTimer = setInterval(() => {
      this.tempHistory.push({
        time: Date.now(),
        extruder: Math.round(this.state.extruder?.temperature || 0),
        extruderTarget: Math.round(this.state.extruder?.target || 0),
        bed: Math.round(this.state.heater_bed?.temperature || 0),
        bedTarget: Math.round(this.state.heater_bed?.target || 0),
      });
      if (this.tempHistory.length > TEMP_HISTORY_POINTS) {
        this.tempHistory.splice(0, this.tempHistory.length - TEMP_HISTORY_POINTS);
      }
    }, TEMP_SAMPLE_MS);
  }

  private stopTempSampling() {
    if (this.tempTimer) clearInterval(this.tempTimer);
    this.tempTimer = null;
  }

  // --- Klippy init / subscriptions -------------------------------------------

  private scheduleKlippyRetry() {
    if (this.klippyRetryTimer) clearTimeout(this.klippyRetryTimer);
    if (!this.isWsOpen) return;
    this.klippyRetryTimer = setTimeout(() => {
      this.klippyRetryTimer = null;
      this.initKlippy();
    }, KLIPPY_RETRY_MS);
  }

  /**
   * Waits until Klippy is ready, then (re)subscribes. Called on connect, on
   * notify_klippy_ready, and by a slow retry timer while Klippy is not ready
   * (startup, shutdown, error, disconnected) in case a notification was missed.
   */
  private async initKlippy() {
    if (this.klippyInitRunning) return;
    this.klippyInitRunning = true;
    if (this.klippyRetryTimer) clearTimeout(this.klippyRetryTimer);
    this.klippyRetryTimer = null;

    try {
      const info = await this.call('printer.info');
      if (info?.hostname) this.printerName = info.hostname;
      if (info?.software_version) this.system.info.klipper = info.software_version;
      this.state.klippy = info?.state ?? 'unknown';
      this.state.klippyMessage = info?.state_message ?? '';

      if (info?.state !== 'ready') {
        this.scheduleKlippyRetry();
        return;
      }

      const list = await this.call('printer.objects.list');
      const available: string[] = list?.objects ?? [];
      const objects = this.buildSubscription(available);

      const sub = await this.call('printer.objects.subscribe', { objects });
      // Fresh full snapshot: drop values that may belong to a previous config/host.
      this.config = null;
      this.pendingConfig = {};
      this.state.print = emptyPrint();
      this.excludeObject = emptyExcludeObject();
      this.layerPause = null;
      this.startPhase = null;
      this.state.sensors = {};
      this.state.misc = {};
      this.state.motion = { live_extruder_velocity: 0 };
      this.system.mcus = [];
      if (sub?.status) {
        this.applyStatusUpdate(sub.status);
      }
    } catch (e) {
      if (this.isWsOpen) {
        this.addLog(`Klippy init: ${errorMessage(e)}`, 'err');
        this.scheduleKlippyRetry();
      }
    } finally {
      this.klippyInitRunning = false;
    }
  }

  private buildSubscription(available: string[]): Record<string, string[] | null> {
    const has = new Set(available);
    const find = (pred: (name: string) => boolean) => available.find(pred) ?? null;

    this.objects = {
      light: has.has('output_pin cameralight')
        ? 'output_pin cameralight'
        : find((n) => n.startsWith('output_pin ') && /light|led/i.test(n)),
      heaterFan: find((n) => n.startsWith('heater_fan ')),
      controllerFan: find((n) => n.startsWith('controller_fan ')),
      filamentSensor: find((n) => n.startsWith('filament_switch_sensor ') || n.startsWith('filament_motion_sensor ')),
    };

    const names = [
      ...CORE_OBJECTS.filter((n) => has.has(n)),
      ...available.filter((n) => n.startsWith('temperature_sensor ') || n.startsWith('temperature_host ')),
      ...Object.values(this.objects).filter((n): n is string => n !== null),
    ];
    const objects: Record<string, string[] | null> = Object.fromEntries(names.map((n) => [n, null]));
    // Only the extruder speed: live_position would push an update on every poll.
    if (has.has('motion_report')) objects.motion_report = ['live_extruder_velocity'];
    // `settings` never changes while Klipper runs, so it only comes with the first answer.
    if (has.has(LAYER_PAUSE_OBJECT)) objects[LAYER_PAUSE_OBJECT] = ['pause_next_layer', 'pause_at_layer'];
    if (has.has(START_PHASE_OBJECT)) objects[START_PHASE_OBJECT] = ['phase'];
    if (has.has('configfile')) objects.configfile = ['settings', 'save_config_pending_items'];
    for (const n of available) {
      if (isMcuObject(n)) objects[n] = ['mcu_version', 'mcu_constants', 'last_stats'];
    }
    return objects;
  }

  private handleMessage(raw: string) {
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      return; // ignore malformed
    }

    // RPC response
    if (typeof msg.id === 'number') {
      const handler = this.pending.get(msg.id);
      if (!handler) return;
      this.pending.delete(msg.id);
      if (handler.timer) clearTimeout(handler.timer);
      if (msg.error) {
        handler.reject(new RpcError(msg.error.message ?? 'RPC error', msg.error.code ?? -1));
      } else {
        handler.resolve(msg.result);
      }
      return;
    }

    switch (msg.method) {
      case 'notify_status_update': {
        const [status] = msg.params ?? [];
        this.applyStatusUpdate(status);
        break;
      }
      case 'notify_gcode_response': {
        const [response] = msg.params ?? [];
        if (response) {
          this.addLog(response, response.startsWith('!!') ? 'err' : 'in');
          this.gcodeListeners.forEach((fn) => fn(response));
        }
        break;
      }
      case 'notify_klippy_ready':
        this.addLog('Klippy: ready', 'in');
        this.initKlippy();
        break;
      case 'notify_klippy_shutdown':
        this.state.klippy = 'shutdown';
        this.state.klippyMessage = '';
        this.addLog('Klippy: shutdown', 'err');
        this.initKlippy(); // brings the reason
        break;
      case 'notify_klippy_disconnected':
        this.state.klippy = 'disconnected';
        this.state.klippyMessage = '';
        this.addLog('Klippy: disconnected', 'err');
        this.scheduleKlippyRetry();
        break;
      case 'notify_active_spool_set':
      case 'notify_spoolman_status_changed':
        this.fetchSpoolmanData();
        break;
      case 'notify_webcams_changed':
        this.applyWebcams(msg.params?.[0]?.webcams);
        break;
      case 'notify_history_changed': {
        const [event] = msg.params ?? [];
        if (event) this.historyListeners.forEach((fn) => fn(event));
        break;
      }
      case 'notify_update_response': {
        const [event] = msg.params ?? [];
        if (event) this.updateListeners.forEach((fn) => fn(event));
        break;
      }
      case 'notify_update_refreshed':
        this.updateListeners.forEach((fn) => fn(null));
        break;
      case 'notify_filelist_changed':
        if (this.filesTimer) clearTimeout(this.filesTimer);
        this.filesTimer = setTimeout(() => {
          this.filesTimer = null;
          this.filesVersion++;
          this.refreshDisk();
        }, 800);
        break;
      case 'notify_proc_stat_update': {
        const [stats] = msg.params ?? [];
        if (stats) this.applyProcStats(stats);
        break;
      }
      case 'notify_cpu_throttled': {
        const [state] = msg.params ?? [];
        if (state) this.system.throttled = state;
        break;
      }
    }
  }

  /** Moonraker sends deltas: only fields that changed are present in `update`. */
  private applyStatusUpdate(update: Record<string, any>) {
    if (!update) return;

    const ps = update.print_stats;
    if (ps) {
      const prevFilename = this.state.print.filename;
      Object.assign(this.state.print, ps);
      if ('filename' in ps && ps.filename !== prevFilename) {
        this.onFilenameChanged(ps.filename ?? '');
      }
    }
    if (update.display_status) {
      Object.assign(this.state.display_status, update.display_status);
      if (typeof update.display_status.progress === 'number') {
        this.state.print.progress = update.display_status.progress;
      }
    }
    if (update.virtual_sdcard) {
      Object.assign(this.state.virtual_sdcard, update.virtual_sdcard);
      // Fallback to virtual_sdcard progress if display_status hasn't reported it yet
      if (!this.state.print.progress && typeof update.virtual_sdcard.progress === 'number') {
        this.state.print.progress = update.virtual_sdcard.progress;
      }
    }
    if (update.extruder) Object.assign(this.state.extruder, update.extruder);
    if (update.heater_bed) Object.assign(this.state.heater_bed, update.heater_bed);
    if (update.toolhead) Object.assign(this.state.toolhead, update.toolhead);
    if (update.fan) Object.assign(this.state.fan, update.fan);
    if (update.gcode_move) Object.assign(this.state.gcode_move, update.gcode_move);
    if (update.motion_report) Object.assign(this.state.motion, update.motion_report);
    if (update.configfile?.settings) this.config = update.configfile.settings;
    if (update.configfile?.save_config_pending_items) this.pendingConfig = update.configfile.save_config_pending_items;
    if (update.exclude_object) this.excludeObject = { ...this.excludeObject, ...update.exclude_object };

    const lp = update[LAYER_PAUSE_OBJECT];
    if (lp?.pause_at_layer || lp?.pause_next_layer) {
      const at = lp.pause_at_layer ?? this.layerPause?.at;
      const next = lp.pause_next_layer ?? this.layerPause?.next;
      if (at && next) this.layerPause = { at, next };
    }

    const phase = update[START_PHASE_OBJECT]?.phase;
    if (typeof phase === 'string') this.startPhase = phase;

    // Dynamic temperature sensors
    for (const [key, val] of Object.entries(update)) {
      if (key.startsWith('temperature_sensor ') || key.startsWith('temperature_host ')) {
        this.state.sensors[key] = { ...(this.state.sensors[key] || {}), ...(val as object) };
      }
    }

    for (const [key, val] of Object.entries(update)) {
      if (isMcuObject(key) && val) this.applyMcuUpdate(key, val as Record<string, any>);
    }

    const { light, heaterFan, controllerFan, filamentSensor } = this.objects;
    const misc = this.state.misc;
    if (light && update[light] && 'value' in update[light]) misc.cameralight = update[light].value;
    if (heaterFan && update[heaterFan] && 'speed' in update[heaterFan]) misc.hotend_fan_speed = update[heaterFan].speed;
    if (controllerFan && update[controllerFan] && 'speed' in update[controllerFan]) {
      misc.board_fan_speed = update[controllerFan].speed;
    }
    const sensor = filamentSensor ? update[filamentSensor] : null;
    if (sensor && 'filament_detected' in sensor) misc.filament_detected = sensor.filament_detected;
    if (sensor && 'enabled' in sensor) misc.filament_sensor_enabled = sensor.enabled;
  }

  private applyMcuUpdate(key: string, val: Record<string, any>) {
    let mcu = this.system.mcus.find((m) => m.key === key);
    if (!mcu) {
      this.system.mcus.push({ key, name: key === 'mcu' ? 'mcu' : key.slice(4), load: 0, awake: 0, retransmits: 0 });
      mcu = this.system.mcus[this.system.mcus.length - 1];
    }
    if (val.mcu_version) mcu.version = val.mcu_version;
    if (val.mcu_constants?.MCU) mcu.chip = val.mcu_constants.MCU;
    const st = val.last_stats;
    if (st) {
      if (typeof st.mcu_task_avg === 'number') {
        mcu.load = (st.mcu_task_avg + 3 * (st.mcu_task_stddev ?? 0)) / MCU_TASK_BUDGET_S;
      }
      if (typeof st.mcu_awake === 'number') mcu.awake = st.mcu_awake / 5; // reported per 5 s window
      if (typeof st.freq === 'number') mcu.freq = st.freq;
      if (typeof st.bytes_retransmit === 'number') mcu.retransmits = st.bytes_retransmit;
    }
  }

  // --- Host system ------------------------------------------------------------

  /** One-time host details plus a first stats snapshot; later stats arrive via notify_proc_stat_update. */
  private async fetchSystemInfo() {
    const results = await Promise.allSettled([
      this.call('machine.proc_stats'),
      this.call('machine.system_info'),
      this.call('server.info'),
      this.call('server.webcams.list'),
    ]);
    const [stats, sys, server, cams] = results.map((r) => (r.status === 'fulfilled' ? r.value : null));
    if (stats) {
      this.applyProcStats(stats);
      if (typeof stats.system_uptime === 'number') this.system.bootTime = Date.now() / 1000 - stats.system_uptime;
      if ('throttled_state' in stats) this.system.throttled = stats.throttled_state;
    }
    const s = sys?.system_info;
    if (s) {
      this.klipperService = s.instance_ids?.klipper || 'klipper';
      this.system.info.arch = [s.cpu_info?.processor, s.cpu_info?.bits].filter(Boolean).join(', ') || undefined;
      this.system.info.cores = s.cpu_info?.cpu_count;
      this.system.info.distro = s.distribution?.name;
      this.system.info.kernel = s.distribution?.kernel_version;
    }
    if (server?.moonraker_version) this.system.info.moonraker = server.moonraker_version;
    if (Array.isArray(server?.components)) this.components = server.components;
    this.applyWebcams(cams?.webcams);
    this.refreshDisk();
  }

  /** Without a list (a Moonraker too old for the request) a camera cannot be ruled out. */
  private applyWebcams(list: unknown) {
    this.hasCamera = Array.isArray(list) ? list.some((cam) => cam?.enabled !== false) : true;
  }

  private applyProcStats(stats: Record<string, any>) {
    const sys = this.system;
    if (typeof stats.system_cpu_usage?.cpu === 'number') sys.cpu = stats.system_cpu_usage.cpu;
    if (stats.system_memory) {
      sys.memTotal = stats.system_memory.total;
      sys.memAvailable = stats.system_memory.available;
    }
    if ('cpu_temp' in stats) sys.cpuTemp = stats.cpu_temp;
    if (stats.network) {
      // The busiest real interface (skip loopback).
      const ifaces = Object.entries(stats.network as Record<string, any>).filter(([name]) => name !== 'lo');
      ifaces.sort((a, b) => (b[1].rx_bytes ?? 0) - (a[1].rx_bytes ?? 0));
      const [name, net] = ifaces[0] ?? [];
      if (name) sys.network = { iface: name, bandwidth: net.bandwidth ?? 0 };
    }
  }

  /** Disk usage of the gcodes folder's filesystem (Moonraker returns it with a directory listing). */
  async refreshDisk() {
    try {
      const res = await this.call('server.files.get_directory', { path: 'gcodes', extended: false });
      if (res?.disk_usage) this.system.disk = res.disk_usage;
    } catch {
      // optional
    }
  }

  get systemWarnings(): SystemWarning[] {
    const sys = this.system;
    const out: SystemWarning[] = [];
    if (sys.disk && sys.disk.total > 0) {
      const usedPct = (sys.disk.used / sys.disk.total) * 100;
      if (sys.disk.free < SYSTEM_LIMITS.diskFreeBytes || usedPct > SYSTEM_LIMITS.diskUsedPct) {
        out.push({ id: 'disk', value: formatBytes(sys.disk.free) });
      }
    }
    if (sys.memTotal && sys.memAvailable !== undefined) {
      const availPct = (sys.memAvailable / sys.memTotal) * 100;
      if (availPct < SYSTEM_LIMITS.memAvailablePct) out.push({ id: 'memory', value: `${Math.round(availPct)}%` });
    }
    if (typeof sys.cpuTemp === 'number' && sys.cpuTemp > SYSTEM_LIMITS.cpuTempC) {
      out.push({ id: 'cpu_temp', value: `${Math.round(sys.cpuTemp)}°C` });
    }
    // Low 4 bits = conditions active right now; higher bits only record that they happened since boot.
    if (sys.throttled && (sys.throttled.bits & 0xf) !== 0) {
      const now = sys.throttled.flags.filter((f) => !/^Previously/i.test(f));
      out.push({ id: 'throttled', value: now.join(', ') });
    }
    const busy = sys.mcus.filter((m) => m.load > SYSTEM_LIMITS.mcuLoad);
    if (busy.length) {
      out.push({ id: 'mcu_load', value: busy.map((m) => `${m.name} ${Math.round(m.load * 100)}%`).join(', ') });
    }
    return out;
  }

  private onFilenameChanged(filename: string) {
    const p = this.state.print;
    // Metadata of the previous file must not leak into the new one.
    p.thumbnail = undefined;
    p.estimated_time = 0;
    p.gcode_start_byte = undefined;
    p.gcode_end_byte = undefined;
    p.layer_count = undefined;
    p.layer_height = undefined;
    p.first_layer_height = undefined;
    p.filament_type = undefined;
    p.slicer = undefined;
    p.filament_total = undefined;
    p.filament_weight_total = undefined;
    if (filename) this.fetchFileMetadata(filename);
  }

  async fetchFileMetadata(filename: string) {
    if (!filename) return;
    try {
      const res = await this.request('server.files.metadata', { filename }, { path: '/server/files/metadata' });
      // Ignore a late answer for a file that is no longer the current one.
      if (!res || this.state.print.filename !== filename) return;
      const p = this.state.print;
      if (res.estimated_time) p.estimated_time = res.estimated_time;
      if (res.gcode_end_byte) {
        p.gcode_start_byte = res.gcode_start_byte;
        p.gcode_end_byte = res.gcode_end_byte;
      }
      if (res.layer_count) p.layer_count = res.layer_count;
      if (res.layer_height) p.layer_height = res.layer_height;
      if (res.first_layer_height) p.first_layer_height = res.first_layer_height;
      if (res.filament_type) p.filament_type = res.filament_type;
      if (res.slicer) p.slicer = res.slicer;
      if (res.filament_total) p.filament_total = res.filament_total;
      if (res.filament_weight_total) p.filament_weight_total = res.filament_weight_total;
      p.thumbnail = this.thumbnailUrl(filename, res.thumbnails, 'largest');
    } catch {
      // metadata optional
    }
  }

  // --- Transport --------------------------------------------------------------

  /** JSON-RPC over the WebSocket. `timeoutMs = 0` disables the timeout. */
  call(method: string, params: Record<string, any> = {}, timeoutMs = RPC_TIMEOUT_MS): Promise<any> {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error('WebSocket not connected'));
        return;
      }
      const id = ++this.reqId;
      const timer =
        timeoutMs > 0
          ? setTimeout(() => {
              if (this.pending.delete(id)) reject(new Error(`RPC timeout: ${method}`));
            }, timeoutMs)
          : null;
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ jsonrpc: '2.0', method, params, id }));
    });
  }

  /**
   * RPC over the WebSocket, or the equivalent HTTP endpoint while the socket
   * is not open (e.g. during a reconnect). RPC errors are never retried over HTTP.
   */
  async request(
    method: string,
    params: Record<string, any> = {},
    http?: { verb?: 'GET' | 'POST' | 'DELETE'; path: string },
  ): Promise<any> {
    if (this.isWsOpen || !http) return this.call(method, params);

    const verb = http.verb ?? 'GET';
    let url = this.apiUrl(http.path);
    const init: RequestInit = { method: verb };
    if (verb === 'POST') {
      init.headers = { 'Content-Type': 'application/json' };
      init.body = JSON.stringify(params);
    } else {
      const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
      if (qs) url += `?${qs}`;
    }
    const res = await fetch(url, init);
    if (!res.ok) throw new Error(`HTTP ${res.status} ${http.path}`);
    const json = await res.json();
    return json?.result;
  }

  // --- Logging & errors -------------------------------------------------------

  // Strictly limited log buffer
  addLog(text: string, type: 'in' | 'out' | 'err' = 'in') {
    const time = new Date().toLocaleTimeString();
    this.logs.push({ id: Date.now() + Math.random(), time, text, type });
    if (this.logs.length > LOG_LIMIT) {
      this.logs.splice(0, this.logs.length - LOG_LIMIT);
    }
  }

  clearLogs() {
    this.logs = [];
  }

  /** Shows an error to the user. Klipper already echoes G-code errors to the console ("!! ..."). */
  reportError(e: unknown, opts: { quiet?: boolean; echoed?: boolean } = {}) {
    const msg = errorMessage(e);
    if (!(opts.echoed && e instanceof RpcError)) this.addLog(msg, 'err');
    if (!opts.quiet) ui.notify(msg, 'error');
  }

  // --- Print state helpers ----------------------------------------------------

  /** Klipper stopped (emergency stop, an error, a crash). Its last print state stays, but the job is lost. */
  get klippyDown(): boolean {
    return this.connected && ['shutdown', 'error', 'disconnected'].includes(this.state.klippy);
  }

  get isPrinting(): boolean {
    return this.state.print.state === 'printing' && !this.klippyDown;
  }

  /** Printing or paused: a job is loaded and would be lost by restarts/motor-off. */
  get isPrintActive(): boolean {
    return (this.state.print.state === 'printing' || this.state.print.state === 'paused') && !this.klippyDown;
  }

  /** Manual moves/extrusion: allowed while paused (e.g. to inspect), not while printing. */
  get motionLocked(): boolean {
    return this.safetyLock && this.isPrinting;
  }

  /** Commands that would ruin a loaded job (M84, Z_TILT, BED_MESH_CALIBRATE). */
  get machineLocked(): boolean {
    return this.safetyLock && this.isPrintActive;
  }

  private guard(locked: boolean): boolean {
    if (!locked) return true;
    ui.notify(i18n.t('locked_printing'), 'error');
    return false;
  }

  // --- Actions (never throw; resolve to true on success) ---------------------

  /**
   * Runs a G-code script. Long-running commands (G28, BED_MESH_CALIBRATE, M109)
   * have no RPC timeout; a lost connection still rejects them.
   */
  async sendGcode(script: string, opts: { quiet?: boolean } = {}): Promise<boolean> {
    this.addLog(script, 'out');
    try {
      await this.call('printer.gcode.script', { script }, 0);
      return true;
    } catch (e) {
      this.reportError(e, { quiet: opts.quiet, echoed: true });
      return false;
    }
  }

  private async action(
    label: string,
    method: string,
    params: Record<string, any> = {},
    opts: { timeoutMs?: number; dropsConnection?: boolean } = {},
  ): Promise<boolean> {
    this.addLog(label, 'out');
    try {
      await this.call(method, params, opts.timeoutMs);
      return true;
    } catch (e) {
      // A reboot may cut its own answer off.
      if (opts.dropsConnection && !this.isWsOpen) return true;
      this.reportError(e);
      return false;
    }
  }

  startPrint(filename: string) {
    return this.action(`Start print: ${filename}`, 'printer.print.start', { filename });
  }

  /** When this tab last asked for a pause (ms), 0 = never. */
  pauseRequestedAt = 0;

  pausePrint() {
    this.pauseRequestedAt = Date.now();
    return this.action('PAUSE requested', 'printer.print.pause');
  }

  resumePrint() {
    return this.action('RESUME requested', 'printer.print.resume');
  }

  cancelPrint() {
    return this.action('CANCEL_PRINT requested', 'printer.print.cancel');
  }

  /** Stops printing one part; the rest of the job goes on. */
  excludePart(name: string) {
    return this.sendGcode(`EXCLUDE_OBJECT NAME="${name.replace(/["\\]/g, '\\$&')}"`);
  }

  emergencyStop() {
    return this.action('M112 EMERGENCY STOP requested', 'printer.emergency_stop');
  }

  setExtruderTemp(temp: number) {
    return this.sendGcode(`SET_HEATER_TEMPERATURE HEATER=extruder TARGET=${temp}`);
  }

  setBedTemp(temp: number) {
    return this.sendGcode(`SET_HEATER_TEMPERATURE HEATER=heater_bed TARGET=${temp}`);
  }

  async home(axes: string = '') {
    if (!this.guard(this.motionLocked)) return false;
    return this.sendGcode(axes ? `G28 ${axes.toUpperCase()}` : 'G28');
  }

  async move(axis: 'X' | 'Y' | 'Z', distance: number, speed: number = 3000) {
    if (!this.guard(this.motionLocked)) return false;
    const gcode = `SAVE_GCODE_STATE NAME=__moonlite_move\nG91\nG1 ${axis}${distance} F${speed}\nRESTORE_GCODE_STATE NAME=__moonlite_move`;
    return this.sendGcode(gcode);
  }

  babyStep(delta: number) {
    return this.sendGcode(`SET_GCODE_OFFSET Z_ADJUST=${delta} MOVE=1`);
  }

  /** Config option that holds the Z-offset, and the command that puts the babystep into it. */
  get zOffsetTarget(): { command: string; section: string; option: string } | null {
    const cfg = this.config;
    const axis = cfg?.stepper_z ? 'stepper_z' : cfg?.stepper_a ? 'stepper_a' : null;
    if (!cfg || !axis) return null;
    if (!String(cfg[axis].endstop_pin ?? '').startsWith('probe:')) {
      return { command: 'Z_OFFSET_APPLY_ENDSTOP', section: axis, option: 'position_endstop' };
    }
    const section = Object.keys(cfg).find((s) => cfg[s]?.z_offset !== undefined);
    return section ? { command: 'Z_OFFSET_APPLY_PROBE', section, option: 'z_offset' } : null;
  }

  /** Writes all pending values to printer.cfg; Klipper restarts, which would abort a loaded job. */
  async saveConfig(): Promise<boolean> {
    if (this.isPrintActive) {
      ui.notify(i18n.t('restart_blocked_printing'), 'error');
      return false;
    }
    this.addLog('SAVE_CONFIG', 'out');
    try {
      await this.call('printer.gcode.script', { script: 'SAVE_CONFIG' }, 0);
      return true;
    } catch (e) {
      // The restart may cut the answer off.
      if (errorMessage(e) === 'Klippy Disconnected') return true;
      this.reportError(e, { echoed: true });
      return false;
    }
  }

  async motorsOff() {
    if (!this.guard(this.machineLocked)) return false;
    return this.sendGcode('M84');
  }

  /** Calibration/maintenance macros that must not run during a job. */
  async machineGcode(script: string) {
    if (!this.guard(this.machineLocked)) return false;
    return this.sendGcode(script);
  }

  /** A macro of the printer: blocked while printing, allowed while paused (e.g. a filament change). */
  async runMacro(script: string) {
    if (!this.guard(this.motionLocked)) return false;
    return this.sendGcode(script);
  }

  /** Restarts and power-offs abort a loaded job, so they are refused while printing or paused. */
  private refusedForPrint(): boolean {
    if (this.isPrintActive) ui.notify(i18n.t('power_blocked'), 'error');
    return this.isPrintActive;
  }

  /** Klipper and its MCUs start again; also the way out of a shutdown or a config error. */
  async firmwareRestart() {
    if (this.refusedForPrint()) return false;
    return this.action('FIRMWARE_RESTART', 'printer.firmware_restart', {}, { timeoutMs: 0 });
  }

  /** For a Klipper process that is not running, so it cannot take commands. */
  async restartKlipperService() {
    if (this.refusedForPrint()) return false;
    return this.action('Restart the Klipper service', 'machine.services.restart', { service: this.klipperService });
  }

  async rebootHost() {
    if (this.refusedForPrint()) return false;
    return this.action('Reboot the host', 'machine.reboot', {}, { dropsConnection: true });
  }

  async shutdownHost() {
    if (this.refusedForPrint()) return false;
    return this.action('Shut down the host', 'machine.shutdown', {}, { dropsConnection: true });
  }

  /** Updates one item of Moonraker's update manager; answers when it is done. */
  async updateSoftware(name: string) {
    if (this.refusedForPrint()) return false;
    const own = ['klipper', 'moonraker', 'system'].includes(name);
    const params = own ? {} : { name };
    return this.action(`Update ${name}`, `machine.update.${own ? name : 'client'}`, params, { timeoutMs: 0, dropsConnection: true });
  }

  /** Back to the version before the last update. */
  async rollBackSoftware(name: string) {
    if (this.refusedForPrint()) return false;
    return this.action(`Roll back ${name}`, 'machine.update.rollback', { name }, { timeoutMs: 0, dropsConnection: true });
  }

  /** Takes the M117 text off the page and the printer's display. */
  clearMessage() {
    return this.sendGcode('M117');
  }

  cooldown() {
    return this.sendGcode('M104 S0\nM140 S0');
  }

  setSpeedFactor(pct: number) {
    return this.sendGcode(`M220 S${Math.round(pct)}`);
  }

  setFlowFactor(pct: number) {
    return this.sendGcode(`M221 S${Math.round(pct)}`);
  }

  /** Applies to the active extruder until a restart or the next SET_PRESSURE_ADVANCE. */
  setPressureAdvance(advance: number, smoothTime: number) {
    return this.sendGcode(`SET_PRESSURE_ADVANCE ADVANCE=${+advance.toFixed(4)} SMOOTH_TIME=${+smoothTime.toFixed(4)}`);
  }

  setPartFan(pct: number) {
    const s = Math.min(255, Math.max(0, Math.round((pct / 100) * 255)));
    return this.sendGcode(`M106 S${s}`);
  }

  setFilamentSensor(on: boolean) {
    const name = this.objects.filamentSensor?.split(' ').pop();
    if (name) this.sendGcode(`SET_FILAMENT_SENSOR SENSOR=${name} ENABLE=${on ? 1 : 0}`);
  }

  get hasLight(): boolean {
    // The reactive value alone: `objects` is not reactive, and testing it first would keep
    // a card drawn before the subscription from ever noticing the light.
    return this.state.misc.cameralight !== undefined;
  }

  toggleCameralight() {
    const light = this.objects.light;
    if (!light) return Promise.resolve(false);
    const pin = light.slice('output_pin '.length);
    const next = (this.state.misc.cameralight || 0) > 0 ? 0 : 1;
    return this.sendGcode(`SET_PIN PIN=${pin} VALUE=${next}`);
  }

  async extrude(length: number = 25, speed: number = 5) {
    if (!this.guard(this.motionLocked)) return false;
    return this.sendGcode(`M83\nG1 E${Math.abs(length)} F${speed * 60}`);
  }

  async retract(length: number = 25, speed: number = 10) {
    if (!this.guard(this.motionLocked)) return false;
    return this.sendGcode(`M83\nG1 E-${Math.abs(length)} F${speed * 60}`);
  }

  // --- Spoolman ---------------------------------------------------------------

  /** Spoolman's REST API through Moonraker. v2 proxy responses wrap the payload in { response, error }. */
  private async spoolmanGet(path: string): Promise<any> {
    const res = await this.request(
      'server.spoolman.proxy',
      { request_method: 'GET', path },
      { verb: 'POST', path: '/server/spoolman/proxy' },
    );
    return res?.response ?? res?.result ?? res;
  }

  /** All spools, archived ones only on request. Throws when Spoolman cannot be reached. */
  async fetchSpools(archived = false): Promise<SpoolData[]> {
    const list = await this.spoolmanGet(`/v1/spool${archived ? '?allow_archived=true' : ''}`);
    if (!Array.isArray(list)) throw new Error('Spoolman: unexpected answer');
    return list;
  }

  /** Currency set in Spoolman; '' when it does not tell. The settings look different from version to version. */
  async fetchCurrency(): Promise<string> {
    try {
      const res = await this.spoolmanGet('/v1/setting');
      if (typeof res?.currency_symbol === 'string') return res.currency_symbol;
      return String(JSON.parse(res?.currency?.value ?? '""'));
    } catch {
      return '';
    }
  }

  /** Moonraker books used filament on the active spool; null = on none. It answers with notify_active_spool_set. */
  setActiveSpool(id: number | null) {
    return this.action(`Active spool: ${id ?? '-'}`, 'server.spoolman.post_spool_id', id === null ? {} : { spool_id: id });
  }

  async fetchSpoolmanData() {
    this.spoolman.loading = true;
    try {
      let spoolId: number | null = null;
      try {
        const res = await this.request('server.spoolman.get_spool_id', {}, { path: '/server/spoolman/spool_id' });
        if (typeof res?.spool_id === 'number') spoolId = res.spool_id;
      } catch {
        // Spoolman component not configured
      }

      if (!spoolId) {
        this.spoolman.spool_id = null;
        this.spoolman.spool = null;
        return;
      }

      this.spoolman.spool_id = spoolId;
      const spool = await this.spoolmanGet(`/v1/spool/${spoolId}`);
      if (spool) this.spoolman.spool = spool;
    } catch (e) {
      console.warn('Spoolman fetch error:', e);
    } finally {
      this.spoolman.loading = false;
    }
  }
}

export const moonraker = new MoonrakerClient();
