<script lang="ts">
  // Edit mode of the temperature presets; every change is saved right away.
  import Icon from './Icon.svelte';
  import { DEFAULT_PRESETS, PRESET_NAME_MAX, PRESET_TEMP_MAX, presetTemp, type TempPreset } from '../tempPresets';
  import { settings } from '../settings.svelte';
  import { i18n } from '../i18n.svelte';

  let presets = $derived(settings.data.presets ?? DEFAULT_PRESETS);

  function change(index: number, patch: Partial<TempPreset>) {
    settings.setPresets(presets.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  }

  function valueOf(e: Event): string {
    return (e.currentTarget as HTMLInputElement).value;
  }
</script>

{#snippet temp(index: number, heater: 'extruder' | 'bed')}
  <input
    type="number"
    min="1"
    max={PRESET_TEMP_MAX}
    placeholder="—"
    aria-label={i18n.t(heater)}
    value={presets[index][heater]}
    onchange={(e) => {
      const t = presetTemp(Number(valueOf(e)));
      (e.currentTarget as HTMLInputElement).value = t === null ? '' : String(t);
      change(index, { [heater]: t });
    }}
  />
{/snippet}

<div class="rows">
  <span class="head">{i18n.t('preset_name')}</span>
  <span class="head" title={i18n.t('extruder')}><Icon name="nozzle" /> °C</span>
  <span class="head" title={i18n.t('bed')}><Icon name="bed" /> °C</span>
  <span></span>
  {#each presets as p, i (i)}
    <input
      type="text"
      maxlength={PRESET_NAME_MAX}
      aria-label={i18n.t('preset_name')}
      value={p.name}
      onchange={(e) => change(i, { name: valueOf(e).trim() })}
    />
    {@render temp(i, 'extruder')}
    {@render temp(i, 'bed')}
    <button class="delete" onclick={() => settings.setPresets(presets.filter((_, n) => n !== i))} title={i18n.t('preset_delete')}>
      <Icon name="trash" />
    </button>
  {/each}
</div>
<div class="actions">
  <button onclick={() => settings.setPresets([...presets, { name: '', extruder: null, bed: null }])}>
    <Icon name="plus" /> {i18n.t('preset_add')}
  </button>
  {#if settings.data.presets}
    <button onclick={() => settings.setPresets(undefined)}>{i18n.t('presets_reset')}</button>
  {/if}
</div>

<style>
  .rows {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 62px 62px 28px;
    align-items: center;
    gap: 5px 6px;
  }

  .head {
    font-size: 0.7rem;
    color: #9ca3af;
  }

  input {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    padding: 5px 7px;
    background: #111215;
    border: 1px solid #374151;
    border-radius: 4px;
    color: #f3f4f6;
    font-size: 0.78rem;
  }
  input[type='number'] {
    font-family: monospace;
  }
  input:focus {
    outline: none;
    border-color: #38bdf8;
  }

  .delete {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    background: none;
    border: none;
    border-radius: 4px;
    color: #9ca3af;
    cursor: pointer;
  }
  .delete:hover {
    background: #2a2d34;
    color: #f87171;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 4px;
  }
  .actions button {
    padding: 5px 10px;
    background: #1e2025;
    border: 1px solid #282a30;
    border-radius: 4px;
    color: #d1d5db;
    font-size: 0.75rem;
    cursor: pointer;
  }
  .actions button:hover {
    border-color: #38bdf8;
    color: #38bdf8;
  }
</style>
