export interface TempPreset {
  name: string;
  /** °C; null = the preset has no button for this heater. */
  extruder: number | null;
  bed: number | null;
}

export const DEFAULT_PRESETS: TempPreset[] = [
  { name: 'PLA', extruder: 210, bed: 60 },
  { name: 'PETG', extruder: 235, bed: 75 },
  { name: 'ABS', extruder: 250, bed: 105 },
];

export const PRESET_NAME_MAX = 14;
export const PRESET_TEMP_MAX = 500;

/** A whole temperature a preset may hold, else null. */
export function presetTemp(v: unknown): number | null {
  return typeof v === 'number' && v > 0 && v <= PRESET_TEMP_MAX ? Math.round(v) : null;
}

export function sanitizePresets(raw: unknown): TempPreset[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .filter((p) => p && typeof p.name === 'string')
    .map((p) => ({ name: p.name.slice(0, PRESET_NAME_MAX), extruder: presetTemp(p.extruder), bed: presetTemp(p.bed) }));
}
