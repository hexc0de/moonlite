<script lang="ts">
  // Asks before a config file is written: shows the lines that change.
  import Icon from './Icon.svelte';
  import { lineDiff } from '../lineDiff';
  import { i18n } from '../i18n.svelte';

  export interface ReviewAction {
    label: string;
    restart: boolean;
    disabled?: boolean;
  }

  let { title, before, after, warnings, actions, onanswer }: {
    title: string;
    before: string;
    after: string;
    warnings: string[];
    actions: ReviewAction[];
    /** The chosen action, or null when closed. */
    onanswer: (action: ReviewAction | null) => void;
  } = $props();

  let lines = $derived(lineDiff(before, after));
  let added = $derived(lines.filter((l) => l.type === 'add').length);
  let removed = $derived(lines.filter((l) => l.type === 'del').length);
  let panel = $state<HTMLElement | null>(null);

  $effect(() => panel?.focus());

  const SIGN = { add: '+', del: '−', same: '', gap: '' };
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onanswer(null)} />

<div class="backdrop" role="presentation" onclick={() => onanswer(null)}>
  <div
    class="review"
    role="dialog"
    aria-modal="true"
    aria-labelledby="review-title"
    tabindex="-1"
    bind:this={panel}
    onclick={(e) => e.stopPropagation()}
    onkeydown={(e) => e.key !== 'Escape' && e.stopPropagation()}
  >
    <header>
      <h3 id="review-title">{title}</h3>
      <span class="count"><span class="add">+{added}</span> <span class="del">−{removed}</span></span>
    </header>
    {#each warnings as w (w)}
      <p class="warning"><Icon name="alert" /> {w}</p>
    {/each}
    <div class="diff">
      {#each lines as line, i (i)}
        {#if line.type === 'gap'}
          <div class="gap">⋯</div>
        {:else}
          <div class="line {line.type}">
            <span class="no">{line.no}</span><span class="sign">{SIGN[line.type]}</span><code>{line.text || ' '}</code>
          </div>
        {/if}
      {/each}
    </div>
    <footer>
      <span class="note">{i18n.t('config_review_note')}</span>
      <button onclick={() => onanswer(null)}>{i18n.t('dialog_cancel')}</button>
      {#each actions as a (a.label)}
        <button class={a.restart ? 'restart' : 'save'} disabled={a.disabled} onclick={() => onanswer(a)}>{a.label}</button>
      {/each}
    </footer>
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

  .review {
    display: flex;
    flex-direction: column;
    width: min(820px, 100%);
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
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    padding: 14px 18px 10px;
  }
  h3 {
    margin: 0;
    min-width: 0;
    font-size: 0.95rem;
    color: #f3f4f6;
    overflow-wrap: anywhere;
  }
  .count {
    flex: none;
    font-family: monospace;
    font-size: 0.85rem;
  }
  .count .add {
    color: #4ade80;
  }
  .count .del {
    color: #f87171;
  }

  .warning {
    margin: 0 18px 8px;
    font-size: 0.8rem;
    color: #facc15;
  }

  .diff {
    flex: 1;
    min-height: 60px;
    overflow: auto;
    padding: 6px 0;
    background: #111215;
    border-block: 1px solid #282a30;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.78rem;
    line-height: 1.5;
  }
  .line {
    display: flex;
    color: #9ca3af;
  }
  .line.add {
    background: rgba(34, 197, 94, 0.14);
    color: #bbf7d0;
  }
  .line.del {
    background: rgba(239, 68, 68, 0.14);
    color: #fecaca;
  }
  .no {
    flex: none;
    width: 44px;
    padding-right: 8px;
    text-align: right;
    color: #6b7280;
    user-select: none;
  }
  .sign {
    flex: none;
    width: 16px;
    user-select: none;
  }
  code {
    min-width: 0;
    padding-right: 12px;
    font: inherit;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    tab-size: 4;
  }
  .gap {
    padding-left: 52px;
    color: #6b7280;
  }

  footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: center;
    gap: 8px;
    padding: 12px 18px;
  }
  .note {
    flex: 1 1 200px;
    font-size: 0.75rem;
    color: #9ca3af;
  }
  button {
    padding: 7px 14px;
    background: #2a2d34;
    border: 1px solid #3a3d46;
    border-radius: 6px;
    color: #d1d5db;
    font-size: 0.82rem;
    font-weight: 600;
    cursor: pointer;
  }
  button.save {
    background: #0284c7;
    border-color: #0284c7;
    color: #fff;
  }
  button.restart {
    background: #d97706;
    border-color: #d97706;
    color: #fff;
  }
  button:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
</style>
