<script lang="ts">
  // Edit mode of the Macros card: chosen commands on top (in button order), the rest below.
  import Icon from './Icon.svelte';
  import type { MacroDef } from '../macros.svelte';
  import { i18n } from '../i18n.svelte';

  interface Props {
    chosen: string[];
    /** null while Klipper's config is not known yet. */
    available: MacroDef[] | null;
    label: (m: MacroDef) => string;
    onchange: (names: string[]) => void;
  }

  let { chosen, available, label, onchange }: Props = $props();

  let query = $state('');

  let byName = $derived(new Map((available ?? []).map((m) => [m.name, m])));
  let rest = $derived.by(() => {
    const q = query.trim().toLowerCase().replaceAll('_', ' ');
    return (available ?? []).filter((m) => {
      if (chosen.includes(m.name)) return false;
      return !q || `${m.name.replaceAll('_', ' ')} ${label(m)} ${m.description ?? ''}`.toLowerCase().includes(q);
    });
  });

  function move(index: number, delta: number) {
    const next = [...chosen];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    onchange(next);
  }
</script>

{#snippet text(name: string, m: MacroDef | undefined)}
  <span class="text">
    <span class="name">{m ? label(m) : name.replaceAll('_', ' ')}</span>
    {#if !m && available}
      <span class="desc missing">{i18n.t('macros_missing')}</span>
    {:else if m?.description}
      <span class="desc">{m.description}</span>
    {/if}
  </span>
{/snippet}

{#if chosen.length}
  <ul class="list chosen">
    {#each chosen as name, i (name)}
      <li>
        <label>
          <input type="checkbox" checked onchange={() => onchange(chosen.filter((n) => n !== name))} />
          {@render text(name, byName.get(name))}
        </label>
        <button class="arrow" disabled={i === 0} onclick={() => move(i, -1)} title={i18n.t('macro_up')}>
          <Icon name="arrow-up" />
        </button>
        <button class="arrow" disabled={i === chosen.length - 1} onclick={() => move(i, 1)} title={i18n.t('macro_down')}>
          <Icon name="arrow-down" />
        </button>
      </li>
    {/each}
  </ul>
{/if}

<input class="search" type="search" placeholder={i18n.t('macros_search')} aria-label={i18n.t('macros_search')} bind:value={query} />

<ul class="list rest">
  {#each rest as m (m.name)}
    <li>
      <label>
        <input type="checkbox" checked={false} onchange={() => onchange([...chosen, m.name])} />
        {@render text(m.name, m)}
      </label>
    </li>
  {:else}
    <li class="none">{i18n.t(available ? 'macros_none_found' : 'macros_loading')}</li>
  {/each}
</ul>

<style>
  .list {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .chosen {
    margin-bottom: 10px;
    padding-bottom: 8px;
    border-bottom: 1px solid #282a30;
  }
  .rest {
    max-height: 260px;
    margin-top: 6px;
    overflow-y: auto;
  }

  li {
    display: flex;
    align-items: center;
    gap: 4px;
    border-radius: 4px;
  }
  li:hover {
    background: rgba(255, 255, 255, 0.04);
  }

  label {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 8px;
    min-width: 0;
    min-height: 32px;
    padding: 3px 4px;
    cursor: pointer;
  }
  label input {
    flex-shrink: 0;
    width: 15px;
    height: 15px;
    margin: 0;
    accent-color: #0284c7;
  }

  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .name {
    font-size: 0.77rem;
    color: #e5e7eb;
    overflow-wrap: anywhere;
  }
  .desc {
    overflow: hidden;
    font-size: 0.69rem;
    color: #9ca3af;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .desc.missing {
    color: #facc15;
  }

  .arrow {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    padding: 0;
    background: none;
    border: none;
    border-radius: 4px;
    color: #9ca3af;
    cursor: pointer;
  }
  .arrow:hover:not(:disabled) {
    background: #2a2d34;
    color: #38bdf8;
  }
  .arrow:disabled {
    opacity: 0.25;
    cursor: default;
  }

  .search {
    width: 100%;
    box-sizing: border-box;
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

  .none {
    padding: 8px 4px;
    font-size: 0.78rem;
    color: #9ca3af;
  }
</style>
