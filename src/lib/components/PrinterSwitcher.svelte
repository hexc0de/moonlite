<script lang="ts">
  // Header printer switcher: saved printers with their status, add / edit / remove.
  import Icon from './Icon.svelte';
  import { printers, LOCAL_ID, type PrinterEntry, type PrinterStatus } from '../printers.svelte';
  import { i18n } from '../i18n.svelte';
  import { ui } from '../ui.svelte';

  let open = $state(false);
  let mode = $state<'list' | 'form'>('list');

  // Form state: editId null means a new printer.
  let editId = $state<string | null>(null);
  let nameIn = $state('');
  let hostIn = $state('');
  let portIn = $state('');
  let checking = $state(false);
  /** The last check failed: the next save keeps the address without checking again. */
  let failed = $state(false);

  let current = $derived(printers.current);

  $effect(() => {
    if (!open) return;
    const close = () => {
      if (!checking) open = false;
    };
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  });

  function toggle(e: MouseEvent) {
    e.stopPropagation();
    open = !open;
    mode = 'list';
  }

  async function choose(id: string) {
    if (id === printers.currentId) {
      open = false;
      return;
    }
    if (ui.configDirty && !(await ui.confirm(i18n.t('confirm_discard_changes')))) return;
    open = false;
    printers.select(id);
  }

  function startAdd() {
    editId = null;
    nameIn = hostIn = portIn = '';
    failed = false;
    mode = 'form';
  }

  function startEdit(p: PrinterEntry) {
    editId = p.id;
    nameIn = p.name;
    hostIn = p.host;
    portIn = p.port;
    failed = false;
    mode = 'form';
  }

  /** Accepts "host", "host:port" or a pasted URL. */
  function parseAddress(): { host: string; port: string } {
    let host = hostIn.trim().replace(/^[a-z]+:\/\//i, '').replace(/\/.*$/, '');
    let port = portIn.trim();
    const m = host.match(/^(.+):(\d+)$/);
    if (m && !host.includes(']')) {
      host = m[1];
      port ||= m[2];
    }
    return { host, port: port === '80' ? '' : port };
  }

  async function save() {
    const { host, port } = parseAddress();
    if (!host) return;
    let probedName = '';
    if (!failed) {
      checking = true;
      const res = await printers.probe(host, port);
      checking = false;
      if (!res.ok) {
        failed = true;
        return;
      }
      probedName = res.hostname;
    }
    const entry = { name: nameIn.trim() || probedName || host, host, port };
    if (editId) {
      printers.update(editId, entry);
      mode = 'list';
    } else {
      const id = printers.add(entry);
      await choose(id);
      mode = 'list';
    }
  }

  async function removeCurrentForm() {
    if (!editId) return;
    const p = printers.remote.find((r) => r.id === editId);
    if (!p || !(await ui.confirm(i18n.t('printer_remove_confirm', { name: p.name }), { danger: true }))) return;
    if (editId === printers.currentId && ui.configDirty && !(await ui.confirm(i18n.t('confirm_discard_changes')))) return;
    printers.remove(editId);
    mode = 'list';
  }

  function statusText(s: PrinterStatus): string {
    switch (s.activity) {
      case 'printing':
        return `${Math.round((s.progress ?? 0) * 100)}%`;
      case 'paused':
        return i18n.t('printer_paused');
      case 'idle':
        return i18n.t('printer_idle');
      case 'error':
        return i18n.t('printer_error');
      case 'offline':
        return i18n.t('printer_offline');
      default:
        return '…';
    }
  }

  let unreachableText = $derived.by(() => {
    const { host, port } = parseAddress();
    return i18n.t('printer_unreachable', {
      address: port ? `${host}:${port}` : host,
      origin: window.location.origin,
    });
  });
</script>

<div class="switcher">
  <button class="trigger" class:open onclick={toggle} title={i18n.t('printer_switch_hint')}>
    <span class="dot {printers.statusOf(current.id).activity}"></span>
    <span class="name">{current.name}</span>
    <span class="addr">{printers.address(current)}</span>
    <span class="chevron"><Icon name="chevron-down" /></span>
  </button>

  {#if open}
    <div class="menu" role="menu" tabindex="-1" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.key === 'Escape' && !checking && (open = false)}>
      {#if mode === 'list'}
        {#each printers.all as p (p.id)}
          {@const status = printers.statusOf(p.id)}
          <div class="item" class:selected={p.id === printers.currentId}>
            <button class="item-main" onclick={() => choose(p.id)}>
              <span class="dot {status.activity}"></span>
              <span class="item-text">
                <span class="item-name">{p.name}</span>
                <span class="item-addr">{printers.address(p)}</span>
              </span>
              {#if printers.multiple}<span class="item-status {status.activity}">{statusText(status)}</span>{/if}
            </button>
            {#if p.id !== LOCAL_ID}
              <button class="icon-btn" onclick={() => startEdit(p)} title={i18n.t('printer_edit')}><Icon name="edit" /></button>
            {:else}
              <span class="icon-spacer"></span>
            {/if}
          </div>
        {/each}
        <button class="add" onclick={startAdd}><Icon name="plus" /> {i18n.t('printer_add')}</button>
      {:else}
        <form class="form" onsubmit={(e) => { e.preventDefault(); save(); }}>
          <div class="form-title">{i18n.t(editId ? 'printer_edit' : 'printer_add')}</div>
          <div class="addr-row">
            <!-- svelte-ignore a11y_autofocus -->
            <input class="input host" bind:value={hostIn} oninput={() => (failed = false)} placeholder={i18n.t('printer_address')} autofocus />
            <input class="input port" bind:value={portIn} oninput={() => (failed = false)} placeholder="80" inputmode="numeric" />
          </div>
          <input class="input" bind:value={nameIn} placeholder={i18n.t('printer_name_auto')} />
          {#if failed}<div class="form-error">{unreachableText}</div>{/if}
          <div class="form-actions">
            {#if editId}
              <button type="button" class="btn btn-danger-ghost" onclick={removeCurrentForm} title={i18n.t('printer_delete')}><Icon name="trash" /></button>
            {/if}
            <span class="spacer"></span>
            <button type="button" class="btn btn-secondary" onclick={() => (mode = 'list')} disabled={checking}>{i18n.t('dialog_cancel')}</button>
            <button type="submit" class="btn btn-primary" disabled={checking || !hostIn.trim()}>
              {checking ? i18n.t('printer_checking') : i18n.t(failed ? 'printer_save_anyway' : 'printer_save')}
            </button>
          </div>
        </form>
      {/if}
    </div>
  {/if}
</div>

<style>
  .switcher {
    position: relative;
  }

  .trigger {
    display: flex;
    align-items: center;
    gap: 7px;
    background: #23252b;
    border: 1px solid #374151;
    color: #f3f4f6;
    padding: 5px 10px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 0.82rem;
    max-width: 340px;
  }
  .trigger:hover,
  .trigger.open {
    border-color: #38bdf8;
  }
  .name {
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .addr {
    color: #9ca3af;
    font-family: monospace;
    font-size: 0.75rem;
    white-space: nowrap;
  }
  .chevron {
    display: inline-flex;
    color: #9ca3af;
    transition: transform 0.15s ease;
  }
  .trigger.open .chevron {
    transform: rotate(180deg);
  }

  .dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #6b7280;
  }
  .dot.idle { background: #22c55e; }
  .dot.printing { background: #38bdf8; box-shadow: 0 0 6px #38bdf8; }
  .dot.paused { background: #facc15; }
  .dot.error { background: #f97316; }
  .dot.offline { background: #ef4444; }

  .menu {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    width: 340px;
    background: #18191c;
    border: 1px solid #282a30;
    border-radius: 8px;
    padding: 4px;
    box-shadow: 0 10px 25px rgba(0, 0, 0, 0.5);
    z-index: 50;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .item {
    display: flex;
    align-items: center;
    border-radius: 5px;
  }
  .item:hover {
    background: #23252b;
  }
  .item.selected {
    background: rgba(2, 132, 199, 0.15);
  }
  .item-main {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    background: none;
    border: none;
    color: #d1d5db;
    padding: 7px 10px;
    cursor: pointer;
    text-align: left;
    font-size: 0.82rem;
  }
  .item.selected .item-name {
    color: #38bdf8;
  }
  .item-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .item-name {
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .item-addr {
    color: #6b7280;
    font-family: monospace;
    font-size: 0.72rem;
  }
  .item-status {
    font-size: 0.75rem;
    color: #9ca3af;
    white-space: nowrap;
  }
  .item-status.printing { color: #38bdf8; font-family: monospace; }
  .item-status.paused { color: #facc15; }
  .item-status.error { color: #fb923c; }
  .item-status.offline { color: #f87171; }

  .icon-btn,
  .icon-spacer {
    flex: none;
    width: 28px;
    height: 28px;
    margin-right: 4px;
  }
  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: none;
    color: #6b7280;
    border-radius: 4px;
    cursor: pointer;
  }
  .icon-btn:hover {
    color: #f3f4f6;
    background: #2a2d34;
  }

  .add {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 2px;
    padding: 8px 10px;
    background: none;
    border: none;
    border-top: 1px solid #282a30;
    color: #38bdf8;
    font-size: 0.82rem;
    cursor: pointer;
    text-align: left;
  }
  .add:hover {
    background: #23252b;
  }

  .form {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px;
  }
  .form-title {
    font-size: 0.85rem;
    font-weight: 600;
    color: #f3f4f6;
  }
  .addr-row {
    display: flex;
    gap: 6px;
  }
  .input {
    background: #23252b;
    border: 1px solid #374151;
    color: #f3f4f6;
    padding: 6px 8px;
    border-radius: 5px;
    font-size: 0.82rem;
    min-width: 0;
  }
  .input:focus {
    outline: none;
    border-color: #38bdf8;
  }
  .input.host {
    flex: 1;
  }
  .input.port {
    width: 64px;
  }
  .form-error {
    font-size: 0.75rem;
    line-height: 1.4;
    color: #fca5a5;
    background: rgba(239, 68, 68, 0.1);
    border: 1px solid rgba(239, 68, 68, 0.3);
    border-radius: 5px;
    padding: 6px 8px;
    overflow-wrap: anywhere;
  }
  .form-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .spacer {
    flex: 1;
  }
  .btn {
    border: none;
    padding: 5px 12px;
    border-radius: 5px;
    font-size: 0.8rem;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .btn:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .btn-primary { background: #0284c7; color: white; }
  .btn-primary:hover:not(:disabled) { background: #0369a1; }
  .btn-secondary { background: #374151; color: white; }
  .btn-secondary:hover:not(:disabled) { background: #4b5563; }
  .btn-danger-ghost { background: none; color: #f87171; padding: 5px 8px; }
  .btn-danger-ghost:hover { background: rgba(239, 68, 68, 0.15); }

  @media (max-width: 600px) {
    .addr {
      display: none;
    }
    /* Full screen width: the trigger is not at the left edge, a 340px menu would overflow. */
    .menu {
      position: fixed;
      top: auto;
      left: 12px;
      right: 12px;
      width: auto;
    }
  }
</style>
