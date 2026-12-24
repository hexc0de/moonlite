<script lang="ts">
  // Buttons for the chosen commands. A macro with parameters opens a small form first.
  import { untrack } from 'svelte';
  import Icon from './Icon.svelte';
  import MacroPicker from './MacroPicker.svelte';
  import { DEFAULT_MACROS, macros, type MacroDef } from '../macros.svelte';
  import { moonraker } from '../moonraker.svelte';
  import { printers } from '../printers.svelte';
  import { settings } from '../settings.svelte';
  import { i18n } from '../i18n.svelte';
  import { ui } from '../ui.svelte';

  let editing = $state(false);
  let openName = $state<string | null>(null);

  let chosen = $derived(settings.macros(printers.currentId) ?? DEFAULT_MACROS);
  let ready = $derived(moonraker.connected && moonraker.state.klippy === 'ready');
  let buttons = $derived.by(() => {
    const byName = new Map((macros.available ?? []).map((m) => [m.name, m]));
    return chosen.map((name) => byName.get(name)).filter((m): m is MacroDef => !!m);
  });
  let open = $derived(buttons.find((m) => m.name === openName && m.params.length > 0) ?? null);

  $effect(() => {
    if (moonraker.klippySession) untrack(() => macros.load());
  });

  function label(m: MacroDef): string {
    return m.title ? i18n.t(m.title) : m.name.replaceAll('_', ' ');
  }

  function toggleEditing() {
    // The picker sits in the card body, so a collapsed card has to open first.
    if (settings.isCollapsed('macros')) {
      settings.toggleCollapsed('macros');
      editing = true;
      return;
    }
    editing = !editing;
  }

  function onButton(m: MacroDef) {
    if (m.params.length === 0) {
      void run(m);
      return;
    }
    macros.values[m.name] ??= {};
    openName = openName === m.name ? null : m.name;
  }

  async function run(m: MacroDef) {
    if (macros.locked(m) || macros.running.includes(m.name)) return;
    if (moonraker.isPrintActive) {
      const question = i18n.t('macro_confirm_active', { name: label(m) });
      const opts = { danger: true, okLabel: i18n.t('macro_run'), backLabel: i18n.t('dialog_back') };
      if (!(await ui.confirm(question, opts))) return;
    }
    openName = null;
    await macros.run(m, m.params.length ? $state.snapshot(macros.values[m.name]) : undefined);
  }

  function onSubmit(e: SubmitEvent, m: MacroDef) {
    e.preventDefault();
    void run(m);
  }

  function onFormKey(e: KeyboardEvent) {
    if (e.key === 'Escape') openName = null;
  }

  function focusFirst(node: HTMLElement) {
    node.querySelector('input')?.focus();
  }
</script>

<div class="card">
  <div class="card-header">
    <h3><Icon name="play" /> {i18n.t('macros_title')}</h3>
    <button class="edit-btn" class:active={editing} onclick={toggleEditing} title={i18n.t(editing ? 'layout_done' : 'macros_edit')}>
      <Icon name={editing ? 'check' : 'edit'} />
    </button>
  </div>

  {#if editing}
    <MacroPicker {chosen} available={macros.available} {label} onchange={(names) => settings.setMacros(printers.currentId, names)} />
  {:else if macros.available === null}
    <div class="empty">{i18n.t(ready ? 'macros_loading' : 'macros_offline')}</div>
  {:else if buttons.length === 0}
    <div class="empty">
      {i18n.t('macros_empty')}
      <button class="link" onclick={toggleEditing}>{i18n.t('macros_edit')}</button>
    </div>
  {:else}
    <div class="grid">
      {#each buttons as m (m.name)}
        {@const locked = macros.locked(m)}
        {@const busy = macros.running.includes(m.name)}
        <button
          class="m-btn"
          class:open={open?.name === m.name}
          disabled={!ready || locked || busy}
          aria-expanded={m.params.length ? open?.name === m.name : undefined}
          aria-busy={busy}
          onclick={() => onButton(m)}
          title={locked ? i18n.t('locked_printing') : [m.name, m.description].filter(Boolean).join('\n')}
        >
          {#if busy}<span class="spin"><Icon name="refresh" /></span>{/if}
          <span>{label(m)}{m.params.length ? '…' : ''}</span>
        </button>
      {/each}
    </div>

    {#if open}
      {@const m = open}
      {#key m.name}
        <form class="form" onsubmit={(e) => onSubmit(e, m)} use:focusFirst>
          <div class="form-head">
            <div>
              <div class="form-title">{label(m)}</div>
              {#if m.description}<div class="form-desc">{m.description}</div>{/if}
            </div>
            <button type="button" class="edit-btn" onclick={() => (openName = null)} title={i18n.t('dismiss')}>
              <Icon name="close" />
            </button>
          </div>
          <div class="fields">
            {#each m.params as p (p.name)}
              <label class="field">
                <span>{p.name}</span>
                <input
                  type="text"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder={p.fallback ?? ''}
                  bind:value={() => macros.values[m.name]?.[p.name] ?? '', (v) => ((macros.values[m.name] ??= {})[p.name] = v)}
                  onkeydown={onFormKey}
                />
              </label>
            {/each}
          </div>
          <button type="submit" class="run-btn" disabled={!ready || macros.locked(m) || macros.running.includes(m.name)}>
            <Icon name="play" /> {i18n.t('macro_run')}
          </button>
        </form>
      {/key}
    {/if}
  {/if}
</div>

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
    margin-bottom: 12px;
  }

  h3 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    color: #f3f4f6;
  }

  .edit-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    background: #151619;
    border: 1px solid #282a30;
    border-radius: 4px;
    color: #9ca3af;
    font-size: 0.8rem;
    cursor: pointer;
  }
  .edit-btn:hover,
  .edit-btn.active {
    border-color: #38bdf8;
    color: #38bdf8;
  }

  .empty {
    padding: 10px 0 4px;
    font-size: 0.8rem;
    color: #9ca3af;
  }

  .link {
    padding: 0 2px;
    background: none;
    border: none;
    color: #38bdf8;
    font: inherit;
    cursor: pointer;
  }
  .link:hover {
    text-decoration: underline;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    gap: 6px;
  }

  .m-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    min-width: 0;
    min-height: 34px;
    padding: 5px 6px;
    background: #151619;
    border: 1px solid #282a30;
    border-radius: 4px;
    color: #d1d5db;
    font-size: 0.74rem;
    font-weight: 500;
    line-height: 1.2;
    overflow-wrap: anywhere;
    cursor: pointer;
    transition: all 0.1s ease;
  }
  .m-btn:hover:not(:disabled),
  .m-btn.open {
    background: #2a2d34;
    border-color: #38bdf8;
    color: #38bdf8;
  }
  .m-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .m-btn[aria-busy='true'] {
    opacity: 0.8;
    border-color: #0284c7;
    color: #38bdf8;
    cursor: progress;
  }

  .form {
    margin-top: 8px;
    padding: 10px 12px 12px;
    background: #151619;
    border: 1px solid #282a30;
    border-radius: 6px;
  }

  .form-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 8px;
    margin-bottom: 8px;
  }

  .form-title {
    font-size: 0.82rem;
    font-weight: 600;
    color: #f3f4f6;
  }

  .form-desc {
    margin-top: 2px;
    font-size: 0.74rem;
    line-height: 1.35;
    color: #9ca3af;
  }

  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
    gap: 8px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    font-size: 0.68rem;
    color: #9ca3af;
    overflow-wrap: anywhere;
  }

  .field input {
    width: 100%;
    box-sizing: border-box;
    margin-top: auto;
    padding: 6px 8px;
    background: #111215;
    border: 1px solid #374151;
    border-radius: 4px;
    color: #f3f4f6;
    font-family: monospace;
    font-size: 0.82rem;
  }
  .field input:focus {
    outline: none;
    border-color: #38bdf8;
  }
  .field input::placeholder {
    color: #6b7280;
  }

  .run-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-top: 10px;
    padding: 7px 16px;
    background: #0284c7;
    border: none;
    border-radius: 6px;
    color: #fff;
    font-size: 0.82rem;
    font-weight: 600;
    cursor: pointer;
  }
  .run-btn:hover:not(:disabled) {
    background: #0369a1;
  }
  .run-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .spin {
    display: inline-block;
    animation: rotate 1s linear infinite;
  }
  @keyframes rotate {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
</style>
