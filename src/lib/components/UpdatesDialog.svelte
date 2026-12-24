<script lang="ts">
  // Software of the printer's computer: what is outdated, what is new, update and go back.
  import Icon from './Icon.svelte';
  import { moonraker } from '../moonraker.svelte';
  import { i18n } from '../i18n.svelte';
  import { ui } from '../ui.svelte';
  import { updates, type Updatable } from '../updates.svelte';

  let { onclose }: { onclose: () => void } = $props();

  let printing = $derived(moonraker.isPrintActive);
  let blocked = $derived(printing || !!updates.running || !moonraker.connected);
  let opened = $state('');
  let panel = $state<HTMLElement | null>(null);
  let logBox = $state<HTMLElement | null>(null);

  $effect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel?.focus();
    return () => before?.focus();
  });

  $effect(() => {
    void updates.log.length;
    if (logBox) logBox.scrollTop = logBox.scrollHeight;
  });

  const title = (item: Updatable) => (item.system ? i18n.t('updates_system') : item.name);

  function versions(item: Updatable): string {
    if (item.system) return item.count ? i18n.t('updates_packages', { count: item.count }) : i18n.t('updates_current');
    if (!item.available) return item.version || '—';
    return `${item.version || '?'} → ${item.remote || '?'}`;
  }

  async function update(item: Updatable) {
    const lines = [i18n.t('updates_confirm', { name: title(item), versions: versions(item) })];
    if (item.system) lines.push(i18n.t('updates_confirm_system'));
    else if (item.name === 'klipper') lines.push(i18n.t('updates_confirm_klipper'));
    lines.push(i18n.t('updates_no_power_off'));
    if (await ask(lines, 'updates_update')) await updates.run(item);
  }

  async function rollBack(item: Updatable) {
    const lines = [i18n.t('updates_confirm_rollback', { name: item.name, version: item.rollback })];
    if (await ask(lines, 'updates_rollback')) await updates.rollBack(item);
  }

  async function ask(lines: string[], okLabel: string): Promise<boolean> {
    const ok = await ui.confirm(lines.join('\n\n'), { danger: true, okLabel: i18n.t(okLabel), backLabel: i18n.t('dialog_back') });
    // A print may have started while the question was open.
    if (ok && moonraker.isPrintActive) ui.notify(i18n.t('power_blocked'), 'error');
    return ok && !moonraker.isPrintActive;
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && !e.defaultPrevented && !ui.dialog && onclose()} />

<div class="backdrop" role="presentation" onclick={onclose}>
  <div
    class="updates"
    role="dialog"
    aria-modal="true"
    aria-labelledby="updates-title"
    tabindex="-1"
    bind:this={panel}
    onclick={(e) => e.stopPropagation()}
    onkeydown={() => {}}
  >
    <header>
      <h3 id="updates-title">{i18n.t('updates_title')}</h3>
      <button class="icon" disabled={updates.loading || blocked} onclick={() => updates.load(true)} title={i18n.t('updates_check')}>
        <span class:spin={updates.loading}><Icon name="refresh" /></span>
      </button>
      <button class="icon" onclick={onclose} title={i18n.t('dismiss')}><Icon name="close" /></button>
    </header>

    {#if printing}<p class="note">{i18n.t('updates_blocked')}</p>{/if}
    {#if updates.error}<p class="note error">{updates.error}</p>{/if}

    <div class="list">
      {#each updates.items as item (item.name)}
        <div class="item" class:available={item.available}>
          <div class="head">
            <div class="name">
              <strong>{title(item)}</strong>
              <span class="versions">{versions(item)}</span>
            </div>
            {#if updates.running === item.name || updates.running === `rollback_${item.name}` || updates.running === 'full'}
              <span class="running"><span class="spin"><Icon name="refresh" /></span> {i18n.t('updates_running')}</span>
            {:else}
              {#if item.rollback}
                <button class="plain" disabled={blocked} onclick={() => rollBack(item)} title={i18n.t('updates_rollback_hint', { version: item.rollback })}>
                  {i18n.t('updates_rollback')}
                </button>
              {/if}
              {#if item.available}
                <button class="primary" disabled={blocked || !!item.problem} onclick={() => update(item)}>{i18n.t('updates_update')}</button>
              {:else if !item.system}
                <span class="current"><Icon name="check" /> {i18n.t('updates_current')}</span>
              {/if}
            {/if}
          </div>
          {#if item.problem}<p class="problem"><Icon name="alert" /> {i18n.t('updates_problem')} {item.problem}</p>{/if}
          {#if item.available && item.changes.length}
            <button class="changes-toggle" aria-expanded={opened === item.name} onclick={() => (opened = opened === item.name ? '' : item.name)}>
              <Icon name={opened === item.name ? 'chevron-down' : 'chevron-right'} />
              {i18n.t(item.system ? 'updates_show_packages' : 'updates_show_changes', { count: item.count })}
            </button>
            {#if opened === item.name}
              {#if item.system}
                <p class="packages">{item.changes.join(', ')}</p>
              {:else}
                <ul>{#each item.changes as change, i (i)}<li>{change}</li>{/each}</ul>
              {/if}
            {/if}
          {/if}
        </div>
      {:else}
        <p class="note">{i18n.t(updates.loading ? 'updates_loading' : 'updates_none')}</p>
      {/each}
    </div>

    {#if updates.log.length}
      <pre bind:this={logBox}>{updates.log.join('\n')}</pre>
    {/if}
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 90;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: rgba(0, 0, 0, 0.55);
  }

  .updates {
    display: flex;
    flex-direction: column;
    width: min(620px, 100%);
    max-height: 100%;
    overflow: hidden;
    background: #1e2025;
    border: 1px solid #2f323a;
    border-radius: 10px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
    outline: none;
  }

  header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 14px 12px 18px;
    border-bottom: 1px solid #282a30;
  }
  h3 {
    flex: 1;
    margin: 0;
    font-size: 0.95rem;
    color: #f3f4f6;
  }

  .note {
    margin: 0;
    padding: 12px 18px;
    font-size: 0.8rem;
    color: #9ca3af;
  }
  .note.error {
    color: #fca5a5;
  }

  .list {
    flex: 1 1 auto;
    min-height: 80px;
    overflow-y: auto;
  }

  .item {
    padding: 10px 18px;
    border-bottom: 1px solid #282a30;
  }
  .item:last-child {
    border-bottom: none;
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .name {
    flex: 1 1 200px;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .name strong {
    display: block;
    font-size: 0.85rem;
    color: #f3f4f6;
  }
  .versions {
    font-family: monospace;
    font-size: 0.75rem;
    color: #9ca3af;
  }
  .available .versions {
    color: #38bdf8;
  }

  .current,
  .running {
    font-size: 0.75rem;
    color: #6b7280;
  }
  .running {
    color: #38bdf8;
  }

  .problem {
    margin: 6px 0 0;
    font-size: 0.75rem;
    color: #facc15;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  .changes-toggle {
    margin-top: 4px;
    padding: 2px 0;
    background: none;
    border: none;
    color: #9ca3af;
    font-size: 0.75rem;
    cursor: pointer;
  }
  ul {
    margin: 4px 0 0;
    padding-left: 20px;
    font-size: 0.75rem;
    color: #d1d5db;
    overflow-wrap: anywhere;
  }
  .packages {
    margin: 4px 0 0;
    font-size: 0.75rem;
    color: #d1d5db;
    overflow-wrap: anywhere;
  }

  .plain,
  .primary,
  .icon {
    padding: 6px 12px;
    background: #2a2d34;
    border: 1px solid #3a3d46;
    border-radius: 6px;
    color: #d1d5db;
    font-size: 0.78rem;
    cursor: pointer;
  }
  .primary {
    background: #0284c7;
    border-color: #0284c7;
    color: #fff;
    font-weight: 600;
  }
  .icon {
    display: flex;
    padding: 7px;
  }
  button:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  pre {
    flex: 0 1 180px;
    min-height: 90px;
    margin: 0;
    padding: 10px 18px;
    overflow: auto;
    background: #111215;
    border-top: 1px solid #282a30;
    font-size: 0.72rem;
    color: #9ca3af;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .spin {
    display: inline-block;
    animation: rotate 1s linear infinite;
  }
  @keyframes rotate {
    to {
      transform: rotate(360deg);
    }
  }
</style>
