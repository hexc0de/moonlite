<script lang="ts">
  // Values Klipper keeps in memory until SAVE_CONFIG (Z-offset, PID, input shaper, bed mesh).
  import Icon from './Icon.svelte';
  import { moonraker } from '../moonraker.svelte';
  import { i18n } from '../i18n.svelte';
  import { ui } from '../ui.svelte';

  /** Longer values (mesh points) are only named. */
  const VALUE_LIMIT = 16;
  const OPTIONS_LIMIT = 4;

  /** Content of the pending list the user closed; any change brings the banner back. */
  let hidden = $state('');
  let saving = $state(false);

  let key = $derived(JSON.stringify(moonraker.pendingConfig));
  let sections = $derived(Object.entries(moonraker.pendingConfig).map(([name, options]) => `[${name}] ${describe(options)}`.trim()));
  let blocked = $derived(moonraker.isPrintActive ? 'hint_config_pending_print' : ui.configDirty ? 'hint_config_pending_edits' : null);

  function describe(options: Record<string, string> | null): string {
    if (!options) return i18n.t('config_pending_removed');
    const entries = Object.entries(options);
    if (entries.length > OPTIONS_LIMIT || entries.some(([, v]) => v.length > VALUE_LIMIT)) return '';
    return entries.map(([k, v]) => `${k} = ${v}`).join(', ');
  }

  async function save() {
    saving = true;
    await moonraker.saveConfig();
    saving = false;
  }
</script>

{#if moonraker.connected && moonraker.state.klippy === 'ready' && sections.length > 0 && hidden !== key}
  <div class="banner" role="status">
    <div class="text">
      <strong><Icon name="save" /> {i18n.t('config_pending')}</strong>
      {#each sections as s (s)}
        <code>{s}</code>
      {/each}
    </div>
    <div class="actions">
      <button class="save" disabled={blocked !== null || saving} onclick={save} title={blocked ? i18n.t(blocked) : 'SAVE_CONFIG'}>
        {i18n.t('config_pending_save')}
      </button>
      <button class="hide" onclick={() => (hidden = key)} title={i18n.t('dismiss')}><Icon name="close" /></button>
    </div>
  </div>
{/if}

<style>
  .banner {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px 16px;
    padding: 8px 20px;
    background: #172a3a;
    border-bottom: 1px solid #0c4a6e;
    color: #e0f2fe;
    font-size: 0.8rem;
  }

  .text {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
    min-width: 0;
  }

  code {
    font-size: 0.75rem;
    color: #bae6fd;
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    gap: 6px;
  }

  .save {
    padding: 6px 12px;
    background: #0284c7;
    border: none;
    border-radius: 6px;
    color: #fff;
    font-size: 0.78rem;
    font-weight: 600;
    cursor: pointer;
  }
  .save:hover:not(:disabled) {
    background: #0369a1;
  }
  .save:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .hide {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    background: none;
    border: none;
    border-radius: 4px;
    color: #7dd3fc;
    cursor: pointer;
  }
  .hide:hover {
    background: rgba(255, 255, 255, 0.08);
  }

  @media (max-width: 640px) {
    .banner {
      flex-direction: column;
      align-items: stretch;
      padding: 8px 12px;
    }
    .save {
      flex: 1;
    }
  }
</style>
