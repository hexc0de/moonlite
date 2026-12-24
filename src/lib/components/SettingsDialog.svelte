<script lang="ts">
  // Moonlite settings: dashboard layout, sounds and built-in plugins.
  import Icon from './Icon.svelte';
  import { PLUGINS, plugins } from '../plugins.svelte';
  import { settings } from '../settings.svelte';
  import { moonraker } from '../moonraker.svelte';
  import { i18n } from '../i18n.svelte';
  import { printAlerts } from '../printAlerts.svelte';
  import { ui } from '../ui.svelte';

  let { onCustomize }: { onCustomize: () => void } = $props();

  let savedLayouts = $derived(Object.keys(settings.data.layouts).length);

  function close() {
    ui.settingsOpen = false;
  }

  async function resetAll() {
    if (await ui.confirm(i18n.t('layout_reset_all_confirm'), { danger: true })) settings.resetLayouts();
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && ui.settingsOpen && !ui.dialog) close();
  }
</script>

<svelte:window onkeydown={onKeydown} />

{#if ui.settingsOpen}
  <div class="backdrop" role="presentation" onclick={close}>
    <div
      class="panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      tabindex="-1"
      onclick={(e) => e.stopPropagation()}
      onkeydown={(e) => e.key !== 'Escape' && e.stopPropagation()}
    >
      <div class="panel-header">
        <h2 id="settings-title"><Icon name="sliders" /> {i18n.t('settings_title')}</h2>
        <button class="icon-btn" onclick={close} title={i18n.t('dismiss')}><Icon name="close" /></button>
      </div>

      <section>
        <h3><Icon name="dashboard" /> {i18n.t('settings_dashboard')}</h3>
        <p class="desc">{i18n.t('settings_dashboard_desc')}</p>
        <div class="row-actions">
          <button class="btn btn-primary" onclick={onCustomize}><Icon name="columns" /> {i18n.t('layout_edit')}</button>
          <button class="btn btn-secondary" onclick={resetAll} disabled={!savedLayouts}>{i18n.t('layout_reset_all')}</button>
        </div>
      </section>

      <section>
        <h3><Icon name="bell" /> {i18n.t('sounds_title')}</h3>
        <p class="desc">{i18n.t('sounds_desc')}</p>
        <div class="row-actions">
          <label class="sound-switch">
            <span class="switch">
              <input type="checkbox" checked={printAlerts.sounds} onchange={(e) => printAlerts.setSounds(e.currentTarget.checked)} />
              <span class="slider"></span>
            </span>
            {i18n.t('sounds_enable')}
          </label>
          <button class="btn btn-secondary" onclick={() => printAlerts.play('done')}>{i18n.t('sounds_test')}</button>
        </div>
      </section>

      <section>
        <h3><Icon name="puzzle" /> {i18n.t('plugins_title')}</h3>
        <p class="desc">{i18n.t('plugins_desc')}</p>
        <ul class="plugin-list">
          {#each PLUGINS as p (p.id)}
            {@const on = plugins.enabled(p.id)}
            <li class="plugin" class:off={!on}>
              <span class="plugin-icon"><Icon name={p.icon} /></span>
              <div class="plugin-text">
                <div class="plugin-name">
                  {i18n.t(p.title)}
                  {#if on && moonraker.connected && moonraker.components && !plugins.available(p.id)}
                    <span class="note">{i18n.t('plugin_unavailable')}</span>
                  {/if}
                </div>
                <div class="plugin-desc">{i18n.t(p.description)}</div>
              </div>
              <label class="switch" title={i18n.t(on ? 'plugin_disable' : 'plugin_enable')}>
                <input type="checkbox" checked={on} onchange={(e) => settings.setPlugin(p.id, e.currentTarget.checked)} />
                <span class="slider"></span>
              </label>
            </li>
          {/each}
        </ul>
      </section>
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.55);
    z-index: 90;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding: 8vh 16px 16px;
    overflow-y: auto;
  }
  .panel {
    width: min(560px, 100%);
    background: #18191c;
    border: 1px solid #282a30;
    border-radius: 12px;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
    padding: 18px 20px 20px;
    color: #e5e7eb;
  }
  .panel-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 6px;
  }
  h2 {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0;
    font-size: 1.1rem;
    color: #f3f4f6;
  }
  section {
    padding: 14px 0 4px;
    border-top: 1px solid #282a30;
    margin-top: 10px;
  }
  h3 {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0 0 4px;
    font-size: 0.92rem;
    color: #f3f4f6;
  }
  .desc {
    margin: 0 0 12px;
    font-size: 0.8rem;
    color: #9ca3af;
    line-height: 1.45;
  }
  .row-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .sound-switch {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-right: 6px;
    font-size: 0.85rem;
    cursor: pointer;
  }

  .plugin-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .plugin {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    background: #1e2025;
    border: 1px solid #282a30;
    border-radius: 8px;
  }
  .plugin.off .plugin-icon,
  .plugin.off .plugin-text {
    opacity: 0.55;
  }
  .plugin-icon {
    display: inline-flex;
    color: #38bdf8;
  }
  .plugin-text {
    flex: 1;
    min-width: 0;
  }
  .plugin-name {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    font-weight: 600;
    font-size: 0.86rem;
    color: #f3f4f6;
  }
  .note {
    font-size: 0.7rem;
    font-weight: 500;
    color: #facc15;
    background: rgba(234, 179, 8, 0.12);
    border: 1px solid rgba(234, 179, 8, 0.3);
    border-radius: 9999px;
    padding: 1px 8px;
  }
  .plugin-desc {
    font-size: 0.78rem;
    color: #9ca3af;
    margin-top: 2px;
  }

  .switch {
    position: relative;
    flex: none;
    width: 38px;
    height: 22px;
    cursor: pointer;
  }
  .switch input {
    position: absolute;
    opacity: 0;
    width: 0;
    height: 0;
  }
  .slider {
    position: absolute;
    inset: 0;
    background: #374151;
    border-radius: 9999px;
    transition: background 0.15s ease;
  }
  .slider::before {
    content: '';
    position: absolute;
    width: 16px;
    height: 16px;
    left: 3px;
    top: 3px;
    background: #f3f4f6;
    border-radius: 50%;
    transition: transform 0.15s ease;
  }
  .switch input:checked + .slider {
    background: #0284c7;
  }
  .switch input:checked + .slider::before {
    transform: translateX(16px);
  }
  .switch input:focus-visible + .slider {
    outline: 2px solid #38bdf8;
    outline-offset: 2px;
  }

  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    background: none;
    border: none;
    border-radius: 6px;
    color: #9ca3af;
    cursor: pointer;
  }
  .icon-btn:hover {
    color: #f3f4f6;
    background: #23252b;
  }
  .btn {
    border: none;
    padding: 6px 14px;
    border-radius: 6px;
    font-weight: 500;
    cursor: pointer;
    font-size: 0.82rem;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .btn:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .btn-primary { background: #0284c7; color: white; }
  .btn-primary:hover { background: #0369a1; }
  .btn-secondary { background: #374151; color: white; }
  .btn-secondary:hover:not(:disabled) { background: #4b5563; }
</style>
