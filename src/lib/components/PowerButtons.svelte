<script lang="ts">
  // Restart Klipper, reboot or shut down the computer of the printer. Every button asks first.
  import Icon from './Icon.svelte';
  import { moonraker } from '../moonraker.svelte';
  import { i18n } from '../i18n.svelte';
  import { ui } from '../ui.svelte';

  /** Cutting the power stops the hotend fan; above this the heat may creep up and clog the nozzle, °C. */
  const HOT_NOZZLE = 50;

  let blocked = $derived(moonraker.isPrintActive);

  async function ask(question: string, okLabel: string, action: () => Promise<boolean>) {
    if (await ui.confirm(question, { danger: true, okLabel: i18n.t(okLabel), backLabel: i18n.t('dialog_back') })) await action();
  }

  function shutdown() {
    const nozzle = Math.round(moonraker.state.extruder?.temperature ?? 0);
    const lines = [i18n.t('power_shutdown_confirm')];
    if (nozzle > HOT_NOZZLE) lines.push(i18n.t('power_hot', { temp: nozzle }));
    return ask(lines.join('\n\n'), 'power_shutdown', () => moonraker.shutdownHost());
  }
</script>

<div class="power" title={blocked ? i18n.t('power_blocked') : undefined}>
  <button
    disabled={blocked}
    onclick={() => ask(i18n.t('power_restart_confirm'), 'klippy_restart', () => moonraker.firmwareRestart())}
  >
    <Icon name="restart" /> {i18n.t('klippy_restart')}
  </button>
  <button disabled={blocked} onclick={() => ask(i18n.t('power_reboot_confirm'), 'power_reboot', () => moonraker.rebootHost())}>
    <Icon name="refresh" /> {i18n.t('power_reboot')}
  </button>
  <button disabled={blocked} onclick={shutdown}><Icon name="power" /> {i18n.t('power_shutdown')}</button>
</div>

<style>
  .power {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 10px;
  }

  button {
    padding: 6px 10px;
    background: #151619;
    border: 1px solid #374151;
    border-radius: 5px;
    color: #d1d5db;
    font-size: 0.75rem;
    text-align: left;
    cursor: pointer;
  }
  button:hover:not(:disabled) {
    border-color: #f87171;
    color: #f87171;
  }
  button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
</style>
