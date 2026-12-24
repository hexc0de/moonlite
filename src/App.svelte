<script lang="ts">
  import Icon from './lib/components/Icon.svelte';
  import Header from './lib/components/Header.svelte';
  import FilesTab from './lib/components/FilesTab.svelte';
  import Dashboard from './lib/components/Dashboard.svelte';
  import SettingsDialog from './lib/components/SettingsDialog.svelte';
  import { moonraker } from './lib/moonraker.svelte';
  import { printers, LOCAL_ID } from './lib/printers.svelte';
  import { plugins, loadTab, isPluginTab, PLUGIN_TABS, type PluginTabId } from './lib/plugins.svelte';
  import KlippyBanner from './lib/components/KlippyBanner.svelte';
  import PendingConfigBanner from './lib/components/PendingConfigBanner.svelte';
  import Uploads from './lib/components/Uploads.svelte';
  import { uploads } from './lib/uploads.svelte';
  import Dialogs from './lib/components/Dialogs.svelte';
  import { i18n } from './lib/i18n.svelte';
  import { ui } from './lib/ui.svelte';
  import { printCounts } from './lib/printCounts.svelte';
  import { maintenance } from './lib/maintenance.svelte';
  import { printAlerts } from './lib/printAlerts.svelte';
  import { tick, untrack } from 'svelte';

  type Tab = 'dashboard' | 'files' | 'config' | PluginTabId;

  let currentTab = $state<Tab>('dashboard');

  // A tab whose plugin was switched off falls back to the dashboard.
  $effect(() => {
    if (isPluginTab(currentTab) && !plugins.enabled(currentTab)) currentTab = 'dashboard';
  });

  async function customizeDashboard() {
    ui.settingsOpen = false;
    await switchTab('dashboard');
    if (currentTab === 'dashboard') ui.dashboardEditing = true;
  }

  // Per-file print counters: recounted from the job history on every (re)connect.
  $effect(() => {
    if (moonraker.connected) untrack(() => printCounts.load());
  });

  // Print hours for the maintenance reminders.
  $effect(() => {
    if (moonraker.connected && plugins.enabled('maintenance')) untrack(() => maintenance.load());
  });

  /** Not needed at the start, so it is a chunk of its own. */
  const loadConfigTab = () => import('./lib/components/ConfigTab.svelte');

  const logoUrl = `${import.meta.env.BASE_URL}favicon.svg`;

  async function switchTab(tab: Tab) {
    if (tab === currentTab) return;
    if (currentTab === 'config' && ui.configDirty && !(await ui.confirm(i18n.t('confirm_discard_changes')))) {
      return;
    }
    currentTab = tab;
    ui.dashboardEditing = false;
  }

  // Header warning chips: open the dashboard and bring the card into view.
  async function showCard(id: 'system' | 'maintenance') {
    await switchTab('dashboard');
    if (currentTab !== 'dashboard') return;
    await tick();
    document.getElementById(`${id}-card`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  $effect(() => {
    document.title = printAlerts.title;
  });
  $effect(() => printAlerts.watch());

  function onBeforeUnload(e: BeforeUnloadEvent) {
    if (ui.configDirty || uploads.current) e.preventDefault();
  }
</script>

<svelte:window onbeforeunload={onBeforeUnload} />
<Dialogs />
<Uploads />
<SettingsDialog onCustomize={customizeDashboard} />

<!-- An open page after an update: the files it wants are gone from the printer. -->
{#snippet loadFailed()}
  <p class="load-failed">{i18n.t('tab_load_failed')}</p>
{/snippet}

<div class="mainsail-layout">
  <!-- Mainsail-style Left Sidebar -->
  <aside class="sidebar">
    <div class="sidebar-brand">
      <div class="logo">
        <img src={logoUrl} alt="Moonlite Logo" class="brand-icon" />
        <span>Moonlite</span>
      </div>
    </div>

    <nav class="nav-menu">
      <button 
        class="nav-link" 
        class:active={currentTab === 'dashboard'} 
        onclick={() => switchTab('dashboard')}
      >
        <span class="nav-icon"><Icon name="dashboard" /></span>
        <span class="nav-text">{i18n.t('nav_dashboard')}</span>
      </button>

      <button 
        class="nav-link" 
        class:active={currentTab === 'files'} 
        onclick={() => switchTab('files')}
      >
        <span class="nav-icon"><Icon name="folder" /></span>
        <span class="nav-text">{i18n.t('nav_files')}</span>
      </button>

      {#each PLUGIN_TABS as tab (tab.id)}
        {#if plugins.enabled(tab.id)}
          <button class="nav-link" class:active={currentTab === tab.id} onclick={() => switchTab(tab.id)}>
            <span class="nav-icon"><Icon name={tab.icon} /></span>
            <span class="nav-text">{i18n.t(tab.title)}</span>
          </button>
        {/if}
      {/each}

      <button 
        class="nav-link" 
        class:active={currentTab === 'config'} 
        onclick={() => switchTab('config')}
      >
        <span class="nav-icon"><Icon name="settings" /></span>
        <span class="nav-text">{i18n.t('nav_config')}</span>
      </button>
    </nav>

    <button class="nav-link settings-link" class:active={ui.settingsOpen} onclick={() => (ui.settingsOpen = true)}>
      <span class="nav-icon"><Icon name="sliders" /></span>
      <span class="nav-text">{i18n.t('settings_open')}</span>
    </button>

    <div class="sidebar-footer">
      <div class="printer-tag">
        <span class="dot-status" class:online={moonraker.connected}></span>
        <span class="printer-name">{printers.current.name}</span>
      </div>
      <div class="app-version">v{__APP_VERSION__}</div>
    </div>
  </aside>

  <!-- Right Main Area -->
  <div class="content-wrapper">
    <Header onShowCard={showCard} />

    {#if moonraker.error && !moonraker.connected}
      <div class="banner-error">
        <Icon name="alert" /> {moonraker.error}. {moonraker.address}
        {#if printers.currentId !== LOCAL_ID}
          <div class="banner-hint">{i18n.t('printer_cors_hint', { address: moonraker.address, origin: window.location.origin })}</div>
        {/if}
      </div>
    {:else if moonraker.connected && moonraker.state.klippy !== 'ready'}
      <KlippyBanner />
    {/if}
    <PendingConfigBanner />

    <main class="page-content">
      <!-- Recreated on a printer switch: no file list, editor or mesh of one printer survives into another. -->
      {#key printers.currentId}
      {#if currentTab === 'dashboard'}
        <Dashboard />
      {:else if currentTab === 'files'}
        <div class="tab-wrapper">
          <FilesTab onPrintStarted={() => switchTab('dashboard')} />
        </div>
      {:else if isPluginTab(currentTab)}
        {#key currentTab}
          <div class="tab-wrapper">
            {#await loadTab(currentTab) then Tab}
              <Tab onPrintStarted={() => switchTab('dashboard')} />
            {:catch}
              {@render loadFailed()}
            {/await}
          </div>
        {/key}
      {:else if currentTab === 'config'}
        <div class="tab-wrapper">
          {#await loadConfigTab() then { default: ConfigTab }}
            <ConfigTab />
          {:catch}
            {@render loadFailed()}
          {/await}
        </div>
      {/if}
      {/key}
    </main>
  </div>
</div>

<style>
  .mainsail-layout {
    display: flex;
    min-height: 100vh;
    background-color: #121316;
    width: 100%;
    max-width: 100%;
    overflow-x: hidden;
  }

  /* Left Sidebar (Mainsail style) */
  .sidebar {
    width: 210px;
    background: #18191c;
    border-right: 1px solid #282a30;
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    position: sticky;
    top: 0;
    height: 100vh;
    z-index: 20;
    transition: width 0.2s ease;
  }

  .sidebar-brand {
    padding: 14px 18px;
    border-bottom: 1px solid #282a30;
    display: flex;
    align-items: center;
  }

  .logo {
    font-size: 1.15rem;
    font-weight: 700;
    color: #f3f4f6;
    display: flex;
    align-items: center;
    gap: 10px;
    letter-spacing: -0.01em;
  }

  .logo span {
    color: #38bdf8;
    font-weight: 600;
  }

  .brand-icon {
    width: 26px;
    height: 26px;
    flex-shrink: 0;
  }

  .nav-menu {
    flex: 1;
    padding: 12px 10px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    overflow-y: auto;
  }

  .nav-link {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    background: none;
    border: 1px solid transparent;
    border-radius: 8px;
    color: #9ca3af;
    cursor: pointer;
    text-align: left;
    font-size: 0.9rem;
    font-weight: 500;
    transition: all 0.15s ease;
  }

  .nav-link:hover {
    background: #23252b;
    color: #f3f4f6;
  }

  .nav-link.active {
    background: rgba(2, 132, 199, 0.15);
    border-color: rgba(2, 132, 199, 0.3);
    color: #38bdf8;
    font-weight: 600;
  }

  .settings-link {
    margin: 0 10px 10px;
  }

  .nav-icon {
    font-size: 1.1rem;
    width: 24px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .sidebar-footer {
    padding: 14px 16px;
    border-top: 1px solid #282a30;
    background: #141518;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .printer-tag {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.8rem;
    color: #d1d5db;
    font-weight: 500;
  }

  .dot-status {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #ef4444;
  }
  .dot-status.online {
    background: #22c55e;
    box-shadow: 0 0 6px #22c55e;
  }

  .app-version {
    font-size: 0.7rem;
    color: #6b7280;
    font-family: monospace;
  }

  /* Right Content Area */
  .content-wrapper {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    height: 100vh;
    overflow-y: auto;
    width: calc(100% - 210px);
  }

  .page-content {
    flex: 1;
    display: flex;
    flex-direction: column;
    width: 100%;
    padding: 0;
  }

  .load-failed {
    margin: 40px 16px;
    text-align: center;
    color: #fca5a5;
  }

  .banner-hint {
    margin-top: 4px;
    font-weight: 400;
    color: #fca5a5;
  }

  .banner-error {
    background: #7f1d1d;
    color: #fecaca;
    padding: 10px 20px;
    font-size: 0.85rem;
    font-weight: 500;
    text-align: center;
    border-bottom: 1px solid #991b1b;
  }

  /* 3-Column Grid with Mainsail-style balanced side margins on wide screens */
  .tab-wrapper {
    max-width: 1720px;
    margin: 0 auto;
    width: 100%;
    box-sizing: border-box;
  }


  /* Responsive Breakpoints */

  @media (max-width: 820px) {
    .sidebar {
      width: 68px;
    }
    .content-wrapper {
      width: calc(100% - 68px);
    }
    .logo span, .nav-text, .sidebar-footer {
      display: none;
    }
    .sidebar-brand {
      justify-content: center;
      padding: 14px 0;
    }
    .nav-link {
      justify-content: center;
      padding: 12px 0;
    }
  }

</style>
