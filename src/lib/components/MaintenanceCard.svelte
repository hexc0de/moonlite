<script lang="ts">
  // Maintenance reminders: how many print hours are left until each one, and a "Done" button.
  import Icon from './Icon.svelte';
  import { maintenance, SUGGESTED_TASKS } from '../maintenance.svelte';
  import { TASK_HOURS_MAX, TASK_NAME_MAX, taskHours, type MaintenanceTask } from '../maintenanceTasks';
  import { i18n } from '../i18n.svelte';
  import { ui } from '../ui.svelte';

  const DEFAULT_HOURS = 200;

  let editing = $state(false);

  let hours = $derived(maintenance.hours);
  let suggestions = $derived(
    SUGGESTED_TASKS.filter((s) => !maintenance.tasks.some((t) => t.name === i18n.t(s.name))),
  );

  function whole(h: number): number {
    return Math.round(Math.abs(h));
  }

  function date(unix: number): string {
    return new Date(unix * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  async function markDone(task: MaintenanceTask) {
    if (await ui.confirm(i18n.t('maint_done_confirm', { name: task.name }))) maintenance.done(task.id);
  }

  function rename(task: MaintenanceTask, input: HTMLInputElement) {
    const name = input.value.trim();
    if (name) maintenance.change(task.id, { name });
    else input.value = task.name;
  }

  function setHours(task: MaintenanceTask, input: HTMLInputElement) {
    const next = taskHours(input.valueAsNumber);
    if (next !== null) maintenance.change(task.id, { hours: next });
    else input.value = String(task.hours);
  }
</script>

{#snippet suggested()}
  {#each suggestions as s (s.name)}
    <button class="chip" onclick={() => maintenance.add(i18n.t(s.name), s.hours)}>
      <Icon name="plus" /> {i18n.t(s.name)} · {i18n.t('maint_total', { hours: s.hours })}
    </button>
  {/each}
{/snippet}

<div class="card" id="maintenance-card">
  <div class="card-header">
    <h3><Icon name="brush-cleaning" /> {i18n.t('maint_title')}</h3>
    <div class="header-actions">
      {#if hours !== null}
        <span class="total" title={i18n.t('maint_total_hint')}>{i18n.t('maint_total', { hours: Math.floor(hours) })}</span>
        <button
          class="edit-btn"
          class:active={editing}
          onclick={() => (editing = !editing)}
          title={i18n.t(editing ? 'layout_done' : 'maint_edit')}
        >
          <Icon name={editing ? 'check' : 'edit'} />
        </button>
      {/if}
    </div>
  </div>

  {#if hours === null}
    <p class="note">{i18n.t('maint_no_hours')}</p>
  {:else if editing}
    {#if maintenance.tasks.length}
      <div class="rows">
        <span class="head">{i18n.t('maint_name')}</span>
        <span class="head">{i18n.t('maint_hours')}</span>
        <span></span>
        {#each maintenance.tasks as task (task.id)}
          <input
            type="text"
            maxlength={TASK_NAME_MAX}
            aria-label={i18n.t('maint_name')}
            value={task.name}
            onchange={(e) => rename(task, e.currentTarget)}
          />
          <input
            type="number"
            min="1"
            max={TASK_HOURS_MAX}
            aria-label={i18n.t('maint_hours')}
            value={task.hours}
            onchange={(e) => setHours(task, e.currentTarget)}
          />
          <button class="delete" onclick={() => maintenance.remove(task.id)} title={i18n.t('maint_delete')}><Icon name="trash" /></button>
        {/each}
      </div>
    {/if}
    <div class="chips">
      <button class="chip" onclick={() => maintenance.add(i18n.t('maint_new'), DEFAULT_HOURS)}><Icon name="plus" /> {i18n.t('maint_add')}</button>
      {@render suggested()}
    </div>
  {:else if maintenance.tasks.length === 0}
    <p class="note">{i18n.t('maint_empty')}</p>
    <div class="chips">{@render suggested()}</div>
  {:else}
    <ul>
      {#each maintenance.status as { task, used, left } (task.id)}
        <li class:due={left <= 0}>
          <div class="text">
            <div class="line">
              <span class="name">{task.name}</span>
              <span class="left">
                {left > 0 ? i18n.t('maint_left', { hours: Math.max(1, whole(left)) }) : i18n.t('maint_due', { hours: whole(left) })}
              </span>
            </div>
            <div class="bar"><i style:width="{Math.min(100, (used / task.hours) * 100)}%"></i></div>
            <div class="sub">{i18n.t('maint_every', { hours: task.hours, date: date(task.doneTime) })}</div>
          </div>
          <button class="done" onclick={() => markDone(task)}><Icon name="check" /> {i18n.t('maint_done')}</button>
        </li>
      {/each}
    </ul>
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
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 6px 8px;
    margin-bottom: 10px;
  }

  h3 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    color: #f3f4f6;
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .total {
    font-family: monospace;
    font-size: 0.78rem;
    color: #9ca3af;
  }

  .edit-btn {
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
  .edit-btn:hover,
  .edit-btn.active {
    border-color: #38bdf8;
    color: #38bdf8;
  }

  .note {
    margin: 0 0 8px;
    font-size: 0.78rem;
    line-height: 1.4;
    color: #9ca3af;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    padding: 8px 10px;
    background: #151619;
    border: 1px solid #282a30;
    border-radius: 6px;
  }
  li.due {
    border-color: rgba(234, 179, 8, 0.45);
  }

  .text {
    flex: 1 1 180px;
    min-width: 0;
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 2px 10px;
    font-size: 0.82rem;
  }
  .name {
    min-width: 0;
    overflow-wrap: anywhere;
    color: #f3f4f6;
  }
  .left {
    font-size: 0.75rem;
    color: #9ca3af;
  }
  .due .left {
    color: #facc15;
  }

  .bar {
    height: 5px;
    margin: 5px 0 4px;
    overflow: hidden;
    background: #111215;
    border-radius: 3px;
  }
  .bar i {
    display: block;
    height: 100%;
    background: #38bdf8;
  }
  .due .bar i {
    background: #facc15;
  }

  .sub {
    font-size: 0.7rem;
    color: #6b7280;
  }

  .done {
    display: flex;
    flex: none;
    align-items: center;
    gap: 4px;
    padding: 5px 10px;
    background: #23252b;
    border: 1px solid #374151;
    border-radius: 5px;
    color: #d1d5db;
    font-size: 0.75rem;
    cursor: pointer;
  }
  .done:hover {
    border-color: #22c55e;
    color: #22c55e;
  }

  .rows {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 76px 28px;
    align-items: center;
    gap: 5px 6px;
    margin-bottom: 8px;
  }
  .head {
    font-size: 0.7rem;
    color: #9ca3af;
  }

  input {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    padding: 5px 7px;
    background: #111215;
    border: 1px solid #374151;
    border-radius: 4px;
    color: #f3f4f6;
    font-size: 0.78rem;
  }
  input:focus {
    outline: none;
    border-color: #38bdf8;
  }

  .delete {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    background: none;
    border: none;
    border-radius: 4px;
    color: #9ca3af;
    cursor: pointer;
  }
  .delete:hover {
    background: #2a2d34;
    color: #f87171;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chip {
    padding: 5px 10px;
    background: #151619;
    border: 1px solid #282a30;
    border-radius: 4px;
    color: #d1d5db;
    font-size: 0.75rem;
    text-align: left;
    cursor: pointer;
  }
  .chip:hover {
    border-color: #38bdf8;
    color: #38bdf8;
  }
</style>
