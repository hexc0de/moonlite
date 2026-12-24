// Dashboard widgets and built-in plugins. The core widgets are part of the main bundle;
// everything a plugin brings (cards, tabs) is loaded on demand, so a disabled plugin
// is never downloaded.
import type { Component } from 'svelte';
import type { IconName } from './icons';
import StatusCard from './components/StatusCard.svelte';
import TempCard from './components/TempCard.svelte';
import JogCard from './components/JogCard.svelte';
import ControlsCard from './components/ControlsCard.svelte';
import MiscCard from './components/MiscCard.svelte';
import MacrosCard from './components/MacrosCard.svelte';
import ConsoleCard from './components/ConsoleCard.svelte';
import { moonraker } from './moonraker.svelte';
import { printers } from './printers.svelte';
import { settings, type ColumnCount } from './settings.svelte';
import { storageGet } from './storage';

type AnyComponent = Component<any>;
type Loader = () => Promise<{ default: AnyComponent }>;

export interface PluginDef {
  id: string;
  /** i18n keys */
  title: string;
  description: string;
  icon: IconName;
  /** Moonraker component the plugin needs (server.info → components). */
  requires?: string;
  /** Any other condition the printer has to meet. */
  available?: () => boolean;
}

export interface WidgetDef {
  id: string;
  /** i18n key of the card title */
  title: string;
  icon: IconName;
  plugin?: string;
  component?: AnyComponent;
  load?: Loader;
}

export type PluginTabId = 'history' | 'bedmesh' | 'calibration';

export const PLUGINS: PluginDef[] = [
  {
    id: 'camera',
    title: 'plugin_camera',
    description: 'plugin_camera_desc',
    icon: 'camera',
    // An address typed into the card counts too: that camera may be unknown to Moonraker.
    available: () => !!moonraker.hasCamera || storageGet(printers.cameraKey()) !== null,
  },
  { id: 'spoolman', title: 'spoolman_title', description: 'plugin_spoolman_desc', icon: 'spool', requires: 'spoolman' },
  { id: 'system', title: 'system_title', description: 'plugin_system_desc', icon: 'cpu' },
  {
    id: 'maintenance',
    title: 'maint_title',
    description: 'plugin_maintenance_desc',
    icon: 'brush-cleaning',
    requires: 'history',
  },
  { id: 'history', title: 'nav_history', description: 'plugin_history_desc', icon: 'history' },
  { id: 'bedmesh', title: 'nav_bedmesh', description: 'plugin_bedmesh_desc', icon: 'bed-mesh' },
  { id: 'calibration', title: 'nav_calibration', description: 'plugin_calibration_desc', icon: 'wrench' },
];

export const WIDGETS: WidgetDef[] = [
  { id: 'status', title: 'print_status', icon: 'printer', component: StatusCard },
  { id: 'temps', title: 'temperatures', icon: 'flame', component: TempCard },
  { id: 'jog', title: 'toolhead', icon: 'move', component: JogCard },
  { id: 'controls', title: 'extruder', icon: 'nozzle', component: ControlsCard },
  { id: 'misc', title: 'misc_title', icon: 'sliders', component: MiscCard },
  { id: 'macros', title: 'macros_title', icon: 'play', component: MacrosCard },
  { id: 'console', title: 'console', icon: 'terminal', component: ConsoleCard },
  { id: 'camera', title: 'plugin_camera', icon: 'camera', plugin: 'camera', load: () => import('./components/CameraCard.svelte') },
  { id: 'spoolman', title: 'spoolman_title', icon: 'spool', plugin: 'spoolman', load: () => import('./components/SpoolmanCard.svelte') },
  { id: 'system', title: 'system_title', icon: 'cpu', plugin: 'system', load: () => import('./components/SystemCard.svelte') },
  { id: 'maintenance', title: 'maint_title', icon: 'brush-cleaning', plugin: 'maintenance', load: () => import('./components/MaintenanceCard.svelte') },
];

const TAB_LOADERS: Record<PluginTabId, Loader> = {
  history: () => import('./components/HistoryTab.svelte'),
  bedmesh: () => import('./components/BedMeshTab.svelte'),
  calibration: () => import('./components/CalibrationTab.svelte'),
};

export function isPluginTab(id: string): id is PluginTabId {
  return id in TAB_LOADERS;
}

/** Plugins that bring a tab, in menu order. */
export const PLUGIN_TABS = PLUGINS.filter((p): p is PluginDef & { id: PluginTabId } => isPluginTab(p.id));

/** Built-in layouts per column count, balanced so the columns end at about the same height. */
export const DEFAULT_LAYOUTS: Record<ColumnCount, string[][]> = {
  4: [
    ['status', 'jog'],
    ['temps', 'misc', 'macros'],
    ['controls', 'spoolman', 'system', 'maintenance'],
    ['camera', 'console'],
  ],
  // The camera sits under the print status: it starts switched off (one line), and when on
  // it is the view you watch next to the progress.
  3: [
    ['status', 'jog', 'camera'],
    ['temps', 'misc', 'macros', 'spoolman'],
    ['controls', 'console', 'system', 'maintenance'],
  ],
  2: [
    ['status', 'jog', 'controls', 'console'],
    ['temps', 'misc', 'macros', 'spoolman', 'camera', 'system', 'maintenance'],
  ],
  1: [['status', 'temps', 'jog', 'controls', 'misc', 'macros', 'spoolman', 'camera', 'console', 'system', 'maintenance']],
};

const widgetById = new Map(WIDGETS.map((w) => [w.id, w]));

export function widget(id: string): WidgetDef | undefined {
  return widgetById.get(id);
}

// One import per module, shared by every place that shows it.
const loaded = new Map<Loader, Promise<AnyComponent>>();
function load(loader: Loader): Promise<AnyComponent> {
  let p = loaded.get(loader);
  if (!p) {
    p = loader().then((m) => m.default);
    p.catch(() => loaded.delete(loader)); // let a later render retry after a failed download
    loaded.set(loader, p);
  }
  return p;
}

export function loadWidget(def: WidgetDef): Promise<AnyComponent> {
  return def.component ? Promise.resolve(def.component) : load(def.load!);
}

export function loadTab(id: PluginTabId): Promise<AnyComponent> {
  return load(TAB_LOADERS[id]);
}

class PluginState {
  enabled(id: string): boolean {
    return settings.pluginEnabled(id);
  }

  /** false when the printer lacks what the plugin needs (unknown counts as missing). */
  available(id: string): boolean {
    const def = PLUGINS.find((p) => p.id === id);
    if (def?.requires && !moonraker.components?.includes(def.requires)) return false;
    return def?.available?.() ?? true;
  }

  active(id: string): boolean {
    return this.enabled(id) && this.available(id);
  }

  /** The widget belongs to the core or to an enabled plugin. */
  widgetEnabled(id: string): boolean {
    const p = widget(id)?.plugin;
    return !p || this.enabled(p);
  }

  /** Shown on the dashboard right now. */
  widgetActive(id: string): boolean {
    const p = widget(id)?.plugin;
    return !p || this.active(p);
  }
}

export const plugins = new PluginState();
