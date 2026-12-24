<script lang="ts">
  // Host and MCU health: compact bars always, versions and link details on expand.
  import Icon from './Icon.svelte';
  import { moonraker, formatBytes, SYSTEM_LIMITS } from '../moonraker.svelte';
  import { i18n } from '../i18n.svelte';
  import { storageGet, storageSet } from '../storage';
  import PowerButtons from './PowerButtons.svelte';
  import { untrack } from 'svelte';
  import { updates } from '../updates.svelte';

  /** detailsOpen: always show versions (Configuration tab), without the expand toggle. */
  let { detailsOpen = false }: { detailsOpen?: boolean } = $props();

  const EXPANDED_KEY = 'moonlite_system_expanded';

  let expandedPref = $state(storageGet(EXPANDED_KEY) === '1');
  let expanded = $derived(detailsOpen || expandedPref);
  let sys = $derived(moonraker.system);
  let powerOpen = $state(false);
  let updatesOpen = $state(false);
  let canUpdate = $derived(!!moonraker.components?.includes('update_manager'));

  // Versions change rarely: asked once per connection; the update itself reports when it is done.
  $effect(() => {
    if (moonraker.connected && canUpdate) untrack(() => updates.load());
  });

  let updatesText = $derived.by(() => {
    if (updates.running) return i18n.t('updates_running');
    const programs = updates.available.filter((i) => !i.system).length;
    const packages = updates.available.find((i) => i.system)?.count ?? 0;
    const parts = [
      programs ? i18n.t('updates_programs', { count: programs }) : '',
      packages ? i18n.t('updates_packages', { count: packages }) : '',
    ].filter(Boolean);
    return parts.join(', ') || i18n.t('updates_current');
  });

  function toggle() {
    expandedPref = !expandedPref;
    storageSet(EXPANDED_KEY, expandedPref ? '1' : '0');
  }

  // Uptime only needs minute precision.
  let now = $state(Date.now() / 1000);
  $effect(() => {
    const t = setInterval(() => (now = Date.now() / 1000), 30_000);
    return () => clearInterval(t);
  });

  let uptime = $derived(sys.bootTime ? formatUptime(now - sys.bootTime) : null);

  let memUsed = $derived(
    sys.memTotal !== undefined && sys.memAvailable !== undefined ? sys.memTotal - sys.memAvailable : undefined,
  );
  let memPct = $derived(sys.memTotal && memUsed !== undefined ? (memUsed / sys.memTotal) * 100 : 0);
  let memWarn = $derived(sys.memTotal ? 100 - memPct < SYSTEM_LIMITS.memAvailablePct : false);

  let diskPct = $derived(sys.disk && sys.disk.total ? (sys.disk.used / sys.disk.total) * 100 : 0);
  let diskWarn = $derived(
    !!sys.disk && (sys.disk.free < SYSTEM_LIMITS.diskFreeBytes || diskPct > SYSTEM_LIMITS.diskUsedPct),
  );
  let cpuTempWarn = $derived(typeof sys.cpuTemp === 'number' && sys.cpuTemp > SYSTEM_LIMITS.cpuTempC);

  function formatUptime(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const d = Math.floor(m / 1440);
    const h = Math.floor((m % 1440) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m % 60}m`;
    return `${m}m`;
  }

  function formatMb(kb: number): string {
    return `${Math.round(kb / 1024)}`;
  }

  function formatMhz(hz?: number): string {
    return hz ? `${Math.round(hz / 1e6)} MHz` : '';
  }

  function formatRate(bytesPerSec: number): string {
    return bytesPerSec >= 1024 ** 2
      ? `${(bytesPerSec / 1024 ** 2).toFixed(1)} MB/s`
      : `${(bytesPerSec / 1024).toFixed(1)} kB/s`;
  }

  function pct(v: number): string {
    return v < 1 && v > 0 ? `${v.toFixed(1)}%` : `${Math.round(v)}%`;
  }
</script>

<div class="card" id="system-card">
  <div class="card-header">
    <div class="title-with-icon">
      <h3><Icon name="cpu" /> {i18n.t('system_title')}</h3>
      <button
        class="power-btn"
        class:active={powerOpen}
        aria-expanded={powerOpen}
        onclick={() => (powerOpen = !powerOpen)}
        title={i18n.t('power_menu')}
      >
        <Icon name="power" />
      </button>
    </div>
    {#if detailsOpen}
      {#if uptime}<span class="uptime" title={i18n.t('system_uptime')}>{i18n.t('system_up', { time: uptime })}</span>{/if}
    {:else}
      <button class="expand-btn" onclick={toggle} title={i18n.t(expanded ? 'system_less' : 'system_more')}>
        {#if uptime}<span class="uptime" title={i18n.t('system_uptime')}>{i18n.t('system_up', { time: uptime })}</span>{/if}
        <span class="chevron" class:open={expanded}><Icon name="chevron-down" /></span>
      </button>
    {/if}
  </div>

  {#if powerOpen}<PowerButtons />{/if}

  <div class="section-label">
    {i18n.t('system_host')}{#if sys.info.arch}<span class="muted"> · {sys.info.arch}{sys.info.cores ? `, ${i18n.t('system_cores', { n: sys.info.cores })}` : ''}</span>{/if}
  </div>

  <div class="rows">
    <div class="row" title={i18n.t('system_cpu_hint')}>
      <span class="label">CPU</span>
      <div class="bar"><i style:width="{Math.min(100, sys.cpu ?? 0)}%"></i></div>
      <span class="val">
        {sys.cpu !== undefined ? pct(sys.cpu) : '—'}
        {#if typeof sys.cpuTemp === 'number'}<span class:warn={cpuTempWarn}> · {Math.round(sys.cpuTemp)}°C</span>{/if}
      </span>
    </div>

    <div class="row" title={i18n.t('system_ram_hint')}>
      <span class="label">{i18n.t('system_ram')}</span>
      <div class="bar"><i class:warn={memWarn} style:width="{memPct}%"></i></div>
      <span class="val" class:warn={memWarn}>
        {memUsed !== undefined && sys.memTotal ? `${formatMb(memUsed)} / ${formatMb(sys.memTotal)} MB` : '—'}
      </span>
    </div>

    <div class="row" title={sys.disk ? i18n.t('disk_usage', { used: formatBytes(sys.disk.used), total: formatBytes(sys.disk.total) }) : ''}>
      <span class="label">{i18n.t('system_disk')}</span>
      <div class="bar"><i class:warn={diskWarn} style:width="{diskPct}%"></i></div>
      <span class="val" class:warn={diskWarn}>
        {sys.disk ? i18n.t('disk_free', { free: formatBytes(sys.disk.free) }) : '—'}
      </span>
    </div>
  </div>

  {#if sys.mcus.length}
    <div class="section-label">MCU <span class="muted">· {i18n.t('system_mcu_load')}</span></div>
    <div class="rows">
      {#each sys.mcus as mcu (mcu.key)}
        {@const load = mcu.load * 100}
        {@const warn = mcu.load > SYSTEM_LIMITS.mcuLoad}
        <div class="row" title="{mcu.chip ? `${mcu.chip}: ` : ''}{i18n.t('system_mcu_hint', { awake: (mcu.awake * 100).toFixed(1) })}">
          <span class="label">{mcu.name}</span>
          <div class="bar"><i class:warn style:width="{Math.min(100, load)}%"></i></div>
          <span class="val" class:warn>
            {pct(load)}{#if mcu.freq} · {formatMhz(mcu.freq)}{/if}
          </span>
        </div>
      {/each}
    </div>
  {/if}

  {#if canUpdate && updates.loaded}
    <button class="updates-row" class:fresh={updates.available.length > 0} onclick={() => (updatesOpen = true)}>
      <span><Icon name="download" /> {i18n.t('updates_title')}</span>
      <span class="updates-text">{updatesText}</span>
      <Icon name="chevron-right" />
    </button>
  {/if}

  {#if expanded}
    <dl class="details">
      {#if sys.info.klipper}<dt>Klipper</dt><dd>{sys.info.klipper}</dd>{/if}
      {#if sys.info.moonraker}<dt>Moonraker</dt><dd>{sys.info.moonraker}</dd>{/if}
      {#if sys.info.distro}<dt>{i18n.t('system_os')}</dt><dd>{sys.info.distro}{sys.info.kernel ? ` · ${sys.info.kernel}` : ''}</dd>{/if}
      {#each sys.mcus as mcu (mcu.key)}
        <dt>{mcu.name}</dt>
        <dd>
          {mcu.version ?? '—'}{mcu.chip ? ` · ${mcu.chip}` : ''}
          <span class="muted" title={i18n.t('system_retransmit_hint')}> · {i18n.t('system_retransmits', { n: mcu.retransmits })}</span>
        </dd>
      {/each}
      {#if sys.network}<dt>{sys.network.iface}</dt><dd>{formatRate(sys.network.bandwidth)}</dd>{/if}
    </dl>
  {/if}
</div>

{#if updatesOpen}
  {#await import('./UpdatesDialog.svelte') then { default: UpdatesDialog }}
    <UpdatesDialog onclose={() => (updatesOpen = false)} />
  {/await}
{/if}

<style>
  .card {
    background: #1e2025;
    border-radius: 10px;
    padding: 14px 16px;
    border: 1px solid #282a30;
  }

  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }

  .title-with-icon {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  h3 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    color: #f3f4f6;
  }

  .power-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    padding: 0;
    background: #151619;
    border: 1px solid #282a30;
    border-radius: 4px;
    color: #9ca3af;
    font-size: 0.8rem;
    cursor: pointer;
  }
  .power-btn:hover,
  .power-btn.active {
    border-color: #38bdf8;
    color: #38bdf8;
  }

  .expand-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    background: none;
    border: none;
    color: #9ca3af;
    font-size: 0.75rem;
    cursor: pointer;
    padding: 2px 4px;
    border-radius: 4px;
  }
  .expand-btn:hover {
    color: #f3f4f6;
    background: #23252b;
  }
  .uptime {
    font-size: 0.75rem;
    color: #9ca3af;
  }
  .chevron {
    display: inline-flex;
    transition: transform 0.15s ease;
  }
  .chevron.open {
    transform: rotate(180deg);
  }

  .section-label {
    font-size: 0.7rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #9ca3af;
    margin: 10px 0 4px;
  }
  .section-label .muted {
    text-transform: none;
    letter-spacing: 0;
    font-weight: 400;
  }
  .muted {
    color: #6b7280;
  }

  .rows {
    display: flex;
    flex-direction: column;
  }

  .row {
    display: grid;
    grid-template-columns: minmax(36px, 72px) minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    padding: 4px 0;
    font-size: 0.82rem;
  }

  .label {
    color: #d1d5db;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bar {
    height: 6px;
    border-radius: 3px;
    background: #151619;
    border: 1px solid #282a30;
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    background: #38bdf8;
    transition: width 0.4s ease;
  }
  .bar i.warn {
    background: #facc15;
  }

  .val {
    min-width: 104px;
    text-align: right;
    font-family: monospace;
    font-size: 0.78rem;
    color: #e5e7eb;
    white-space: nowrap;
  }
  .warn {
    color: #facc15;
  }

  .updates-row {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    margin-top: 10px;
    padding: 7px 10px;
    background: #151619;
    border: 1px solid #282a30;
    border-radius: 5px;
    color: #d1d5db;
    font-size: 0.78rem;
    text-align: left;
    cursor: pointer;
  }
  .updates-row:hover {
    border-color: #38bdf8;
  }
  .updates-text {
    flex: 1;
    min-width: 0;
    text-align: right;
    color: #6b7280;
  }
  .fresh .updates-text {
    color: #38bdf8;
  }

  .details {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 4px 12px;
    margin: 12px 0 0;
    padding-top: 10px;
    border-top: 1px solid #282a30;
    font-size: 0.78rem;
  }
  .details dt {
    color: #9ca3af;
  }
  .details dd {
    margin: 0;
    color: #e5e7eb;
    font-family: monospace;
    overflow-wrap: anywhere;
  }
</style>
