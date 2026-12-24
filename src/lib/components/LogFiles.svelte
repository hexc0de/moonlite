<script lang="ts">
  // Log files of the printer to download. The list is read when the panel is opened.
  import Icon from './Icon.svelte';
  import { moonraker, formatBytes } from '../moonraker.svelte';
  import { i18n } from '../i18n.svelte';
  import { errorMessage } from '../ui.svelte';

  interface LogFile {
    path: string;
    size: number;
    modified: number;
  }

  /** The two that explain most failures come first. */
  const FIRST = ['klippy.log', 'moonraker.log'];

  let open = $state(false);
  let files = $state.raw<LogFile[] | null>(null);
  let error = $state('');
  let showOld = $state(false);

  // A rotated log has something after ".log": klippy.log.2026-01-31, install.log.1
  let current = $derived(
    (files ?? []).filter((f) => f.path.endsWith('.log')).sort((a, b) => rank(a) - rank(b) || a.path.localeCompare(b.path)),
  );
  let old = $derived((files ?? []).filter((f) => !f.path.endsWith('.log')).sort((a, b) => b.modified - a.modified));

  function rank(f: LogFile): number {
    const i = FIRST.indexOf(f.path);
    return i === -1 ? FIRST.length : i;
  }

  async function load() {
    error = '';
    try {
      const res = await moonraker.request('server.files.list', { root: 'logs' }, { path: '/server/files/list' });
      files = Array.isArray(res) ? res : [];
    } catch (e) {
      error = errorMessage(e);
    }
  }

  function toggle() {
    open = !open;
    if (open) void load();
  }
</script>

{#snippet row(f: LogFile)}
  <!-- Moonraker sends logs as attachments, so the link also downloads from another printer. -->
  <a href={moonraker.fileUrl('logs', f.path)} download={f.path.split('/').pop()} title={i18n.t('log_download', { name: f.path })}>
    <Icon name="download" />
    <span class="name">{f.path}</span>
    <span class="size">{formatBytes(f.size)}</span>
  </a>
{/snippet}

<div class="logs">
  <button class="head" aria-expanded={open} onclick={toggle}>
    <span>{i18n.t('logs_title')}</span>
    <span class="chevron" class:open><Icon name="chevron-down" /></span>
  </button>
  {#if open}
    <div class="list">
      {#if error}
        <p>{error}</p>
      {:else if files === null}
        <p>{i18n.t('logs_loading')}</p>
      {:else if files.length === 0}
        <p>{i18n.t('logs_empty')}</p>
      {:else}
        {#each current as f (f.path)}{@render row(f)}{/each}
        {#if old.length}
          <button class="more" onclick={() => (showOld = !showOld)}>
            {i18n.t(showOld ? 'logs_hide_old' : 'logs_show_old', { count: old.length })}
          </button>
          {#if showOld}
            {#each old as f (f.path)}{@render row(f)}{/each}
          {/if}
        {/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  .logs {
    display: flex;
    flex: none;
    flex-direction: column;
    max-height: 45%;
    overflow: hidden;
    background: #18191c;
    border: 1px solid #282a30;
    border-radius: 8px;
  }

  .head {
    display: flex;
    flex: none;
    justify-content: space-between;
    align-items: center;
    padding: 12px 14px;
    background: none;
    border: none;
    color: #9ca3af;
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
  }
  .head:hover {
    color: #f3f4f6;
  }

  .chevron {
    display: inline-flex;
    transition: transform 0.15s ease;
  }
  .chevron.open {
    transform: rotate(180deg);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    overflow-y: auto;
    padding: 6px;
    border-top: 1px solid #282a30;
  }

  a {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    padding: 7px 10px;
    border-radius: 5px;
    color: #d1d5db;
    font-size: 0.8rem;
    text-decoration: none;
  }
  a:hover {
    background: #23252b;
    color: #38bdf8;
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .size {
    flex: none;
    font-family: monospace;
    font-size: 0.72rem;
    color: #9ca3af;
  }

  .more {
    flex: none;
    padding: 7px 10px;
    background: none;
    border: none;
    color: #38bdf8;
    font-size: 0.75rem;
    text-align: left;
    cursor: pointer;
  }

  p {
    margin: 6px 10px;
    font-size: 0.78rem;
    color: #9ca3af;
  }
</style>
