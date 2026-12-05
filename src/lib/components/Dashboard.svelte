<script lang="ts">
  // Dashboard columns per available width, with an edit mode to drag cards between
  // columns and hide them. Every column count keeps its own layout.
  import Icon from './Icon.svelte';
  import WidgetHost from './WidgetHost.svelte';
  import { DEFAULT_LAYOUTS, WIDGETS, plugins, widget } from '../plugins.svelte';
  import { settings, type ColumnCount, type DashboardLayout } from '../settings.svelte';
  import { i18n } from '../i18n.svelte';
  import { ui } from '../ui.svelte';

  /** Width of the content area (not the window: the sidebar collapses on small screens). */
  let width = $state(0);
  let count = $derived<ColumnCount>(width >= 1700 ? 4 : width >= 890 ? 3 : width >= 700 ? 2 : width > 0 ? 1 : 3);

  let layout = $derived(normalize(settings.layout(count), count));
  let editing = $derived(ui.dashboardEditing);

  /**
   * Saved (or default) layout made consistent with the known widgets: unknown and
   * duplicate ids dropped, the column count fixed, and widgets the layout has never
   * seen (a new plugin) added to the shortest column.
   */
  function normalize(saved: DashboardLayout | undefined, n: ColumnCount): DashboardLayout {
    const base = saved ?? { columns: DEFAULT_LAYOUTS[n], hidden: [] };
    const seen = new Set<string>();
    const keep = (id: string) => !!widget(id) && !seen.has(id) && !!seen.add(id);
    const columns = base.columns.map((c) => c.filter(keep));
    while (columns.length < n) columns.push([]);
    if (columns.length > n) columns[n - 1].push(...columns.splice(n).flat());
    const hidden = base.hidden.filter(keep);
    for (const w of WIDGETS) if (!seen.has(w.id)) shortest(columns).push(w.id);
    return { columns, hidden };
  }

  function shortest(columns: string[][]): string[] {
    const size = (c: string[]) => c.filter((id) => plugins.widgetActive(id)).length;
    return columns.reduce((a, b) => (size(b) < size(a) ? b : a));
  }

  function copy(): DashboardLayout {
    return { columns: layout.columns.map((c) => [...c]), hidden: [...layout.hidden] };
  }

  function commit(next: DashboardLayout) {
    if (JSON.stringify(next) === JSON.stringify(layout)) return;
    settings.setLayout(count, next);
  }

  function without(l: DashboardLayout, id: string): DashboardLayout {
    return { columns: l.columns.map((c) => c.filter((x) => x !== id)), hidden: l.hidden.filter((x) => x !== id) };
  }

  /** Put the widget into a column, before another widget (null = at the end). */
  function moveTo(id: string, col: number, beforeId: string | null) {
    const next = without(copy(), id);
    const target = next.columns[col];
    const at = beforeId ? target.indexOf(beforeId) : -1;
    target.splice(at === -1 ? target.length : at, 0, id);
    commit(next);
  }

  function hide(id: string) {
    const next = without(copy(), id);
    next.hidden.push(id);
    commit(next);
  }

  function show(id: string) {
    const next = without(copy(), id);
    shortest(next.columns).push(id);
    commit(next);
  }

  function reset() {
    settings.setLayout(count, undefined);
  }

  // --- Dragging (pointer events: mouse, touch and pen alike) -------------------

  let gridEl = $state<HTMLElement | null>(null);
  let trayEl = $state<HTMLElement | null>(null);
  let drag = $state<{ id: string; x: number; y: number; dx: number; dy: number; w: number } | null>(null);
  /** Grid height held while dragging, so the hidden tray does not jump away from the pointer. */
  let heldHeight = $state<number | null>(null);

  function startDrag(e: PointerEvent, id: string) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    // On touch screens only the grip drags, so the page still scrolls under a finger.
    if (e.pointerType !== 'mouse' && !target.closest('.grip')) return;
    e.preventDefault();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    drag = { id, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width };
    heldHeight = gridEl?.offsetHeight ?? null;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  }

  function onMove(e: PointerEvent) {
    if (!drag) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    place(drag.id, e.clientX, e.clientY);
  }

  function endDrag() {
    drag = null;
    heldHeight = null;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', endDrag);
    window.removeEventListener('pointercancel', endDrag);
  }

  $effect(() => endDrag);

  function inside(el: HTMLElement | null, x: number, y: number): boolean {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  /** Moves the dragged card live to where the pointer is. */
  function place(id: string, x: number, y: number) {
    if (inside(trayEl, x, y)) {
      if (!layout.hidden.includes(id)) hide(id);
      return;
    }
    if (!gridEl) return;
    const cols = [...gridEl.querySelectorAll<HTMLElement>('[data-col]')];
    let col = 0;
    let best = Infinity;
    cols.forEach((c, i) => {
      const r = c.getBoundingClientRect();
      const d = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      if (d < best) {
        best = d;
        col = i;
      }
    });
    const tiles = [...cols[col].querySelectorAll<HTMLElement>('[data-id]')].filter((t) => t.dataset.id !== id);
    const before = tiles.find((t) => {
      const r = t.getBoundingClientRect();
      return y < r.top + r.height / 2;
    });
    moveTo(id, col, before?.dataset.id ?? null);
  }
</script>

<div class="dashboard" class:editing bind:clientWidth={width}>
  {#if editing}
    <div class="edit-bar">
      <div class="edit-text">
        <strong><Icon name="columns" /> {i18n.t('layout_editing', { n: count })}</strong>
        <span>{i18n.t('layout_hint')}</span>
      </div>
      <div class="edit-actions">
        <button class="btn btn-secondary" onclick={reset} disabled={!settings.layout(count)}>{i18n.t('layout_reset')}</button>
        <button class="btn btn-primary" onclick={() => (ui.dashboardEditing = false)}><Icon name="check" /> {i18n.t('layout_done')}</button>
      </div>
    </div>
  {/if}

  <div class="dashboard-grid cols-{count}" bind:this={gridEl} style:min-height={heldHeight ? `${heldHeight}px` : undefined}>
    {#each layout.columns as column, ci (`${count}-${ci}`)}
      <div class="grid-col" data-col={ci}>
        {#if editing}
          {#each column.filter((id) => plugins.widgetEnabled(id)) as id (id)}
            {@const def = widget(id)!}
            <div class="tile" class:dragging={drag?.id === id} data-id={id} onpointerdown={(e) => startDrag(e, id)} role="listitem">
              <span class="grip"><Icon name="grip" /></span>
              <Icon name={def.icon} />
              <span class="tile-title">{i18n.t(def.title)}</span>
              {#if !plugins.widgetActive(id)}<span class="tile-note">{i18n.t('plugin_unavailable')}</span>{/if}
              <button class="tile-btn" onclick={() => hide(id)} title={i18n.t('layout_hide')}><Icon name="eye-off" /></button>
            </div>
          {/each}
          <div class="col-drop"></div>
        {:else}
          {#each column.filter((id) => plugins.widgetActive(id)) as id (id)}
            <WidgetHost {id} />
          {/each}
        {/if}
      </div>
    {/each}
  </div>

  {#if editing}
    {@const hidden = layout.hidden.filter((id) => plugins.widgetEnabled(id))}
    <div class="tray" class:over={drag && layout.hidden.includes(drag.id)} bind:this={trayEl}>
      <div class="tray-title"><Icon name="eye-off" /> {i18n.t('layout_hidden')}</div>
      <div class="tray-items">
        {#each hidden as id (id)}
          {@const def = widget(id)!}
          <div class="tile" class:dragging={drag?.id === id} data-id={id} onpointerdown={(e) => startDrag(e, id)} role="listitem">
            <span class="grip"><Icon name="grip" /></span>
            <Icon name={def.icon} />
            <span class="tile-title">{i18n.t(def.title)}</span>
            <button class="tile-btn" onclick={() => show(id)} title={i18n.t('layout_show')}><Icon name="eye" /></button>
          </div>
        {:else}
          <span class="tray-empty">{i18n.t('layout_hidden_empty')}</span>
        {/each}
      </div>
    </div>
  {/if}
</div>

{#if drag}
  {@const def = widget(drag.id)!}
  <div class="ghost" style:left="{drag.x - drag.dx}px" style:top="{drag.y - drag.dy}px" style:width="{drag.w}px">
    <span class="grip"><Icon name="grip" /></span>
    <Icon name={def.icon} />
    <span class="tile-title">{i18n.t(def.title)}</span>
  </div>
{/if}

<style>
  .dashboard-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
    padding: 16px 28px;
    max-width: 1720px;
    margin: 0 auto;
    /* Each column is as tall as its own cards; a short column does not stretch its last card. */
    align-items: start;
  }
  .dashboard-grid.cols-4 {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    max-width: 2560px;
  }
  .dashboard-grid.cols-2 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 14px 18px;
  }
  .dashboard-grid.cols-1 {
    grid-template-columns: minmax(0, 1fr);
    padding: 10px;
    gap: 12px;
  }

  .grid-col {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-width: 0;
  }

  /* --- Edit mode --- */
  .editing .dashboard-grid {
    align-items: stretch;
  }
  .editing .grid-col {
    gap: 8px;
    min-height: 120px;
    padding: 8px;
    border: 1px dashed #374151;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.015);
  }
  .col-drop {
    flex: 1;
    min-height: 40px;
  }

  .edit-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    max-width: 2560px;
    margin: 16px auto 0;
    padding: 10px 16px;
    background: rgba(2, 132, 199, 0.12);
    border: 1px solid rgba(56, 189, 248, 0.35);
    border-radius: 10px;
    width: calc(100% - 56px);
    box-sizing: border-box;
  }
  .edit-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 0.8rem;
    color: #9ca3af;
  }
  .edit-text strong {
    display: flex;
    align-items: center;
    gap: 8px;
    color: #f3f4f6;
    font-size: 0.9rem;
  }
  .edit-actions {
    display: flex;
    gap: 8px;
  }

  .tile,
  .ghost {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    background: #1e2025;
    border: 1px solid #282a30;
    border-radius: 8px;
    color: #e5e7eb;
    font-size: 0.85rem;
    user-select: none;
    -webkit-user-select: none;
  }
  .tile {
    cursor: grab;
  }
  .tile:hover {
    border-color: #38bdf8;
  }
  .tile.dragging {
    opacity: 0.35;
    border-style: dashed;
    border-color: #38bdf8;
  }
  .grip {
    display: inline-flex;
    color: #6b7280;
    touch-action: none;
    cursor: grab;
  }
  .tile-title {
    flex: 1;
    min-width: 0;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .tile-note {
    font-size: 0.72rem;
    color: #9ca3af;
    white-space: nowrap;
  }
  .tile-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    background: none;
    border: none;
    border-radius: 4px;
    color: #9ca3af;
    cursor: pointer;
  }
  .tile-btn:hover {
    color: #f3f4f6;
    background: #2a2d34;
  }

  .ghost {
    position: fixed;
    z-index: 200;
    pointer-events: none;
    box-sizing: border-box;
    border-color: #38bdf8;
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.5);
    cursor: grabbing;
  }

  .tray {
    max-width: 2560px;
    margin: 0 auto 24px;
    width: calc(100% - 56px);
    box-sizing: border-box;
    padding: 12px;
    border: 1px dashed #374151;
    border-radius: 10px;
  }
  .tray.over {
    border-color: #38bdf8;
    background: rgba(2, 132, 199, 0.08);
  }
  .tray-title {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #9ca3af;
  }
  .tray-items {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    min-height: 44px;
    align-items: center;
  }
  .tray-items .tile {
    min-width: 220px;
  }
  .tray-empty {
    font-size: 0.8rem;
    color: #6b7280;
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

  @media (max-width: 700px) {
    .edit-bar,
    .tray {
      width: calc(100% - 20px);
    }
  }
</style>
