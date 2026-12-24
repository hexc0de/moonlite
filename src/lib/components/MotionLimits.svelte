<script lang="ts">
  // Klipper's live velocity and acceleration limits (SET_VELOCITY_LIMIT). The fields follow the
  // printer until edited; a draft stays until ✓/Enter applies it or ✕/Esc drops it.
  import Icon from './Icon.svelte';
  import { moonraker } from '../moonraker.svelte';
  import { i18n } from '../i18n.svelte';

  type Limit = 'max_accel' | 'max_velocity';
  const LIMITS: { key: Limit; param: string; label: string; step: number }[] = [
    { key: 'max_accel', param: 'ACCEL', label: 'limit_accel', step: 100 },
    { key: 'max_velocity', param: 'VELOCITY', label: 'limit_velocity', step: 10 },
  ];

  let drafts = $state<Partial<Record<Limit, number>>>({});

  let live = $derived(moonraker.state.toolhead);
  let config = $derived(moonraker.config?.printer);
  let edited = $derived(LIMITS.filter(({ key }) => drafts[key] !== undefined && drafts[key] !== live[key]));
  // The config values are what the machine was set up for, so they are the upper bound here.
  let valid = $derived(edited.every(({ key }) => drafts[key]! >= 1 && drafts[key]! <= max(key)));
  let changed = $derived(config && LIMITS.some(({ key }) => Math.round(live[key] ?? 0) !== Math.round(config[key])));

  function max(key: Limit): number {
    return Number(config?.[key] ?? Infinity);
  }

  function discard() {
    drafts = {};
  }

  async function apply() {
    if (edited.length === 0 || !valid) return;
    const args = edited.map(({ key, param }) => `${param}=${drafts[key]}`).join(' ');
    if (await moonraker.sendGcode(`SET_VELOCITY_LIMIT ${args}`)) discard();
  }

  async function reset() {
    const args = LIMITS.map(({ key, param }) => `${param}=${config![key]}`).join(' ');
    if (await moonraker.sendGcode(`SET_VELOCITY_LIMIT ${args}`)) discard();
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Enter') void apply();
    else if (e.key === 'Escape') discard();
  }
</script>

{#if live.max_accel !== undefined && live.max_velocity !== undefined}
  <div class="limits">
    <div class="row">
      {#each LIMITS as { key, label, step } (key)}
        <label>
          <span>{i18n.t(label)}</span>
          <input
            type="number"
            min="1"
            max={max(key)}
            {step}
            title={Number.isFinite(max(key)) ? i18n.t('limit_max_hint', { max: max(key) }) : undefined}
            class:dirty={edited.some((l) => l.key === key)}
            value={drafts[key] ?? Math.round(live[key] ?? 0)}
            oninput={(e) => (drafts[key] = e.currentTarget.valueAsNumber)}
            onkeydown={onKey}
          />
        </label>
      {/each}
      <button disabled={edited.length === 0 || !valid} onclick={apply} title={i18n.t('temp_apply')}><Icon name="check" /></button>
      {#if edited.length > 0}
        <button onclick={discard} title={i18n.t('temp_clear')}><Icon name="close" /></button>
      {:else}
        <button disabled={!changed} onclick={reset} title={i18n.t('limit_reset')}><Icon name="restart" /></button>
      {/if}
    </div>
    {#if moonraker.isPrintActive}
      <p>{i18n.t('limit_slicer_note')}</p>
    {/if}
  </div>
{/if}

<style>
  .limits {
    margin-top: 10px;
    padding: 8px 10px;
    background: #111215;
    border: 1px solid #282a30;
    border-radius: 6px;
  }

  .row {
    display: flex;
    align-items: flex-end;
    gap: 8px;
  }

  label {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    font-size: 0.7rem;
    color: #9ca3af;
  }

  input {
    box-sizing: border-box;
    width: 100%;
    padding: 4px 6px;
    background: #1e2025;
    border: 1px solid #374151;
    border-radius: 4px;
    color: #f3f4f6;
    font-family: monospace;
    font-size: 0.82rem;
  }
  input:focus {
    outline: none;
    border-color: #38bdf8;
  }
  input.dirty {
    border-color: #f59e0b;
  }

  button {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    padding: 0;
    background: #1e2025;
    border: 1px solid #374151;
    border-radius: 4px;
    color: #d1d5db;
    cursor: pointer;
  }
  button:hover:not(:disabled) {
    border-color: #38bdf8;
    color: #38bdf8;
  }
  button:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }

  p {
    margin: 6px 0 0;
    font-size: 0.7rem;
    line-height: 1.35;
    color: #9ca3af;
  }
</style>
