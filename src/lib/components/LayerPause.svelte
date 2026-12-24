<script lang="ts">
  // Pause before a chosen layer (to insert a nut or change the colour), through the macros
  // SET_PAUSE_AT_LAYER / SET_PAUSE_NEXT_LAYER of mainsail.cfg. The macros keep the choice, so it
  // is the same in every browser and works with this page closed.
  import Icon from './Icon.svelte';
  import { moonraker } from '../moonraker.svelte';
  import { i18n } from '../i18n.svelte';

  let { currentLayer, totalLayers }: { currentLayer: number; totalLayers: number } = $props();

  let open = $state(false);
  let layer = $state<number | null>(null);
  let change = $state(false);
  let busy = $state(false);

  let pause = $derived(moonraker.layerPause);
  let armed = $derived(pause && (pause.next.enable || pause.at.enable) ? pause : null);
  /** The macros count the layers the slicer reports; without them nothing would ever pause. */
  let reported = $derived((moonraker.state.print.info?.current_layer ?? 0) > 0);
  let canChange = $derived(!!moonraker.config?.['gcode_macro m600']);
  let first = $derived(currentLayer + 1);
  let last = $derived(totalLayers || 100_000);
  let valid = $derived(layer !== null && Number.isInteger(layer) && layer >= first && layer <= last);

  function macro(): string {
    return change && canChange ? 'M600' : 'PAUSE';
  }

  async function send(script: string) {
    busy = true;
    if (await moonraker.sendGcode(script)) open = false;
    busy = false;
  }

  function submit(e: SubmitEvent) {
    e.preventDefault();
    if (valid) void send(`SET_PAUSE_AT_LAYER ENABLE=1 LAYER=${layer} MACRO=${macro()}`);
  }

  function clear() {
    void send('SET_PAUSE_NEXT_LAYER ENABLE=0\nSET_PAUSE_AT_LAYER ENABLE=0');
  }

  function describe(p: NonNullable<typeof armed>): string {
    const call = p.next.enable ? p.next.call : p.at.call;
    const kind = call === 'M600' ? 'change' : 'pause';
    return p.next.enable ? i18n.t(kind === 'change' ? 'layer_change_next' : 'layer_pause_next_armed') : i18n.t(`layer_${kind}_at`, { layer: p.at.layer });
  }
</script>

{#if armed}
  <div class="armed">
    <Icon name="pause" />
    <span>{describe(armed)}</span>
    <button class="clear" disabled={busy} onclick={clear} title={i18n.t('layer_pause_clear')}><Icon name="close" /></button>
  </div>
{:else if pause && moonraker.isPrintActive}
  {#if open}
    <form onsubmit={submit}>
      <label class="layer">
        {i18n.t('layer_pause_before')}
        <!-- svelte-ignore a11y_autofocus -->
        <input type="number" min={first} max={last} placeholder={String(first)} bind:value={layer} autofocus />
        {#if totalLayers}<span class="muted">/ {totalLayers}</span>{/if}
      </label>
      {#if canChange}
        <label class="change"><input type="checkbox" bind:checked={change} /> {i18n.t('layer_pause_change')}</label>
      {/if}
      <div class="buttons">
        <button type="submit" class="primary" disabled={busy || !valid}>{i18n.t('layer_pause_set')}</button>
        <button type="button" disabled={busy} onclick={() => send(`SET_PAUSE_NEXT_LAYER ENABLE=1 MACRO=${macro()}`)}>
          {i18n.t('layer_pause_next')}
        </button>
        <button type="button" onclick={() => (open = false)}>{i18n.t('dialog_cancel')}</button>
      </div>
      {#if !reported}<p>{i18n.t('layer_pause_unknown')}</p>{/if}
    </form>
  {:else}
    <button class="open" onclick={() => (open = true)}><Icon name="pause" /> {i18n.t('layer_pause')}</button>
  {/if}
{/if}

<style>
  .armed {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;
    padding: 6px 6px 6px 12px;
    background: rgba(234, 179, 8, 0.08);
    border: 1px solid rgba(234, 179, 8, 0.45);
    border-radius: 6px;
    color: #facc15;
    font-size: 0.8rem;
  }
  .armed span {
    flex: 1;
    min-width: 0;
  }

  .clear {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    background: none;
    border: none;
    border-radius: 4px;
    color: inherit;
    cursor: pointer;
  }
  .clear:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.08);
  }

  form {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
    margin-bottom: 12px;
    padding: 10px 12px;
    background: #151619;
    border: 1px solid #282a30;
    border-radius: 6px;
    color: #d1d5db;
    font-size: 0.8rem;
  }

  .layer,
  .change {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .change {
    cursor: pointer;
  }
  .change input {
    margin: 0;
    accent-color: #0284c7;
  }
  .muted {
    color: #9ca3af;
  }

  input[type='number'] {
    box-sizing: border-box;
    width: 72px;
    padding: 5px 7px;
    background: #111215;
    border: 1px solid #374151;
    border-radius: 4px;
    color: #f3f4f6;
    font-size: 0.82rem;
  }
  input[type='number']:focus {
    outline: none;
    border-color: #38bdf8;
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .buttons button,
  .open {
    padding: 6px 12px;
    background: #23252b;
    border: 1px solid #374151;
    border-radius: 5px;
    color: #d1d5db;
    font-size: 0.78rem;
    cursor: pointer;
  }
  .buttons button:hover:not(:disabled),
  .open:hover {
    border-color: #38bdf8;
    color: #38bdf8;
  }
  .buttons .primary {
    background: #0284c7;
    border-color: #0284c7;
    color: #fff;
  }
  .buttons .primary:hover:not(:disabled) {
    background: #0369a1;
    color: #fff;
  }
  button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .open {
    align-self: flex-start;
    margin-bottom: 12px;
  }

  p {
    flex-basis: 100%;
    margin: 0;
    font-size: 0.75rem;
    color: #facc15;
  }
</style>
