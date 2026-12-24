<script lang="ts">
  // Shown while Klipper is not ready: why it stopped, and the button that starts it again.
  import Icon from './Icon.svelte';
  import { moonraker } from '../moonraker.svelte';
  import { i18n } from '../i18n.svelte';

  /** A normal restart passes through "disconnected" and "startup" in a few seconds. */
  const PATIENCE_MS = 12_000;

  let klippy = $derived(moonraker.state.klippy);
  let stopped = $derived(klippy === 'shutdown' || klippy === 'error');
  let overdue = $state(false);
  let busy = $state(false);

  $effect(() => {
    void klippy;
    overdue = false;
    const t = setTimeout(() => (overdue = true), PATIENCE_MS);
    return () => clearTimeout(t);
  });

  let title = $derived.by(() => {
    switch (klippy) {
      case 'shutdown':
      case 'error':
      case 'startup':
      case 'disconnected':
        return i18n.t(`klippy_${klippy}`);
      default:
        return `Klippy: ${klippy}`;
    }
  });

  async function run(action: () => Promise<boolean>) {
    busy = true;
    await action();
    busy = false;
  }
</script>

<div class="banner" class:stopped role="status">
  <div class="text">
    <strong><Icon name="alert" /> {title}</strong>
    {#if moonraker.state.klippyMessage}<p>{moonraker.state.klippyMessage.trim()}</p>{/if}
  </div>
  {#if klippy === 'disconnected' && overdue}
    <button disabled={busy} onclick={() => run(() => moonraker.restartKlipperService())}>
      <Icon name="restart" /> {i18n.t('klippy_start')}
    </button>
  {:else if stopped || (klippy !== 'disconnected' && overdue)}
    <button disabled={busy} onclick={() => run(() => moonraker.firmwareRestart())} title={i18n.t('klippy_restart_hint')}>
      <Icon name="restart" /> {i18n.t('klippy_restart')}
    </button>
  {/if}
</div>

<style>
  .banner {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: 8px 20px;
    padding: 10px 20px;
    background: #713f12;
    border-bottom: 1px solid #a16207;
    color: #fde68a;
    font-size: 0.85rem;
  }
  .banner.stopped {
    background: #7f1d1d;
    border-color: #991b1b;
    color: #fecaca;
  }

  .text {
    min-width: 0;
    max-width: 900px;
  }

  p {
    margin: 4px 0 0;
    font-size: 0.8rem;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  button {
    flex: none;
    padding: 8px 16px;
    background: #f3f4f6;
    border: none;
    border-radius: 6px;
    color: #111215;
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
  }
  button:hover:not(:disabled) {
    background: #fff;
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
</style>
