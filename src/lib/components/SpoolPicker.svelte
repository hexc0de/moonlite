<script lang="ts">
  // List of Spoolman's spools inside the Spoolman card; a click makes one active.
  import Icon from './Icon.svelte';
  import { moonraker, type SpoolData } from '../moonraker.svelte';
  import { spoolColor, spoolRemainingWeight } from '../spool';
  import { i18n } from '../i18n.svelte';
  import { errorMessage } from '../ui.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  let spools = $state.raw<SpoolData[] | null>(null);
  let error = $state('');
  let query = $state('');
  let busy = $state(false);

  let activeId = $derived(moonraker.spoolman.spool_id);

  // Last used first; empty spools go to the end.
  let shown = $derived.by(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (spools ?? [])
      .filter((s) => {
        const text = `${s.id} ${title(s)} ${s.filament?.material ?? ''} ${vendor(s)}`.toLowerCase();
        return words.every((w) => text.includes(w));
      })
      .sort((a, b) => Number(isEmpty(a)) - Number(isEmpty(b)) || (b.last_used ?? '').localeCompare(a.last_used ?? ''));
  });

  load();

  async function load() {
    error = '';
    try {
      spools = await moonraker.fetchSpools();
    } catch (e) {
      error = errorMessage(e);
    }
  }

  function title(s: SpoolData): string {
    return s.filament?.name || i18n.t('spoolman_unnamed');
  }

  function vendor(s: SpoolData): string {
    return s.filament?.vendor?.name || s.filament?.manufacturer || '';
  }

  function isEmpty(s: SpoolData): boolean {
    return spoolRemainingWeight(s) <= 0;
  }

  async function choose(id: number | null) {
    if (id === activeId) {
      onclose();
      return;
    }
    busy = true;
    const ok = await moonraker.setActiveSpool(id);
    busy = false;
    if (ok) onclose();
  }
</script>

{#if error}
  <div class="note">
    {i18n.t('spool_list_error', { error })}
    <button class="retry" onclick={load}><Icon name="refresh" /> {i18n.t('refresh')}</button>
  </div>
{:else if spools === null}
  <div class="note">{i18n.t('spoolman_loading')}</div>
{:else}
  <input class="search" type="search" placeholder={i18n.t('spool_search')} aria-label={i18n.t('spool_search')} bind:value={query} />
  <ul>
    {#each shown as s (s.id)}
      <li>
        <button class="row" class:active={s.id === activeId} class:empty={isEmpty(s)} disabled={busy} onclick={() => choose(s.id)}>
          <span class="dot" style="background: {spoolColor(s)}"></span>
          <span class="text">
            <span class="name">{title(s)}</span>
            <span class="sub">{[s.filament?.material, vendor(s), `#${s.id}`].filter(Boolean).join(' · ')}</span>
          </span>
          <span class="weight">{spoolRemainingWeight(s)}g</span>
          {#if s.id === activeId}<Icon name="check" />{/if}
        </button>
      </li>
    {:else}
      <li class="note">{i18n.t('spool_list_empty')}</li>
    {/each}
    {#if activeId !== null}
      <li>
        <button class="row" disabled={busy} onclick={() => choose(null)}>
          <span class="dot none"></span>
          <span class="text">
            <span class="name">{i18n.t('spool_none')}</span>
            <span class="sub">{i18n.t('spool_none_hint')}</span>
          </span>
        </button>
      </li>
    {/if}
  </ul>
{/if}

<style>
  .note {
    padding: 10px 4px;
    font-size: 0.8rem;
    color: #9ca3af;
    overflow-wrap: anywhere;
  }

  .retry {
    margin-left: 6px;
    padding: 4px 8px;
    background: #151619;
    border: 1px solid #282a30;
    border-radius: 4px;
    color: #38bdf8;
    font-size: 0.75rem;
    cursor: pointer;
  }

  .search {
    width: 100%;
    box-sizing: border-box;
    margin-bottom: 6px;
    padding: 7px 10px;
    background: #111215;
    border: 1px solid #374151;
    border-radius: 4px;
    color: #f3f4f6;
    font-size: 0.8rem;
  }
  .search:focus {
    outline: none;
    border-color: #38bdf8;
  }

  ul {
    max-height: 300px;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 42px;
    padding: 5px 8px;
    background: none;
    border: 1px solid transparent;
    border-radius: 6px;
    color: #e5e7eb;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .row:hover:not(:disabled) {
    background: #2a2d34;
  }
  .row.active {
    border-color: #0284c7;
    color: #38bdf8;
  }
  .row.empty {
    opacity: 0.5;
  }

  .dot {
    flex-shrink: 0;
    width: 16px;
    height: 16px;
    border: 1px solid #4b5563;
    border-radius: 50%;
  }
  .dot.none {
    border-style: dashed;
  }

  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  .name {
    overflow: hidden;
    font-size: 0.8rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub {
    overflow: hidden;
    font-size: 0.7rem;
    color: #9ca3af;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .weight {
    flex-shrink: 0;
    font-family: monospace;
    font-size: 0.78rem;
    color: #d1d5db;
  }
</style>
