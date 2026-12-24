<script lang="ts">
  import Icon from './Icon.svelte';
  import { moonraker, type PrintObject } from '../moonraker.svelte';
  import { i18n } from '../i18n.svelte';
  import { storageGet, storageSet } from '../storage';
  import { ui } from '../ui.svelte';

  const OPEN_KEY = 'moonlite_parts_open';

  let open = $state(storageGet(OPEN_KEY) !== '0');
  let hovered = $state<string | null>(null);
  /** Parts whose EXCLUDE_OBJECT is on its way, so a second click cannot send it again. */
  let pending = $state<string[]>([]);

  /** "ORCACUBE_V2.DRC_ID_0_COPY_0" -> "ORCACUBE_V2": drop what slicers append to the model name. */
  function shortName(name: string): string {
    return name.replace(/_ID_\d+_COPY_\d+$/i, '').replace(/\.(stl|3mf|step|stp|obj|drc|amf)$/i, '') || name;
  }

  function centerOf(o: PrintObject): [number, number] | null {
    if (o.center) return o.center;
    if (!o.polygon?.length) return null;
    const xs = o.polygon.map((p) => p[0]);
    const ys = o.polygon.map((p) => p[1]);
    return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  }

  let job = $derived(moonraker.excludeObject);
  let parts = $derived.by(() => {
    const excluded = new Set(job.excluded_objects);
    return job.objects.map((o, i) => ({
      name: o.name,
      label: `${i + 1}. ${shortName(o.name)}`,
      num: i + 1,
      polygon: o.polygon,
      center: centerOf(o),
      excluded: excluded.has(o.name),
      current: job.current_object === o.name,
    }));
  });
  type Part = (typeof parts)[number];

  let left = $derived(parts.filter((p) => !p.excluded).length);
  let hasMap = $derived(parts.some((p) => p.center));

  /** Travel limits of the toolhead, widened if a part lies outside them. */
  let bed = $derived.by(() => {
    const min = moonraker.state.toolhead.axis_minimum;
    const max = moonraker.state.toolhead.axis_maximum;
    const pts = parts.flatMap((p) => p.polygon ?? (p.center ? [p.center] : []));
    if (min && max) pts.push([min[0], min[1]], [max[0], max[1]]);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x || 1, h: Math.max(...ys) - y || 1 };
  });
  let unit = $derived(Math.max(bed.w, bed.h) / 100);

  // SVG grows downwards, the bed grows towards the back.
  const flipY = (y: number) => 2 * bed.y + bed.h - y;
  const outline = (polygon: [number, number][]) => polygon.map(([x, y]) => `${x},${flipY(y)}`).join(' ');

  function toggle() {
    open = !open;
    storageSet(OPEN_KEY, open ? '1' : '0');
  }

  async function exclude(part: Part) {
    if (part.excluded || pending.includes(part.name)) return;
    const file = moonraker.state.print.filename;
    // Klipper runs an all-excluded file to its end without printing, so the last part ends the job.
    const last = left === 1;
    const question = last ? i18n.t('part_last_confirm') : i18n.t('part_exclude_confirm', { name: part.label });
    // Named buttons: "Cancel / OK" would be ambiguous under a question about cancelling.
    const okLabel = i18n.t(last ? 'cancel_print' : 'part_exclude');
    const backLabel = i18n.t('dialog_back');
    if (!(await ui.confirm(question, { danger: true, okLabel, backLabel }))) return;

    // The job may have ended, or another browser may have cancelled a part, while the dialog was open.
    if (!moonraker.isPrintActive || moonraker.state.print.filename !== file) return;
    const now = parts.find((p) => p.name === part.name);
    if (!now || now.excluded) return;
    if (last) {
      await moonraker.cancelPrint();
      return;
    }
    if (left === 1) return exclude(now);

    pending = [...pending, part.name];
    await moonraker.excludePart(part.name);
    pending = pending.filter((n) => n !== part.name);
  }

  function onShapeKey(e: KeyboardEvent, part: Part) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    exclude(part);
  }
</script>

<div class="parts">
  <button class="parts-head" onclick={toggle} aria-expanded={open}>
    <span class="chevron" class:open><Icon name="chevron-down" /></span>
    <span>{i18n.t('parts_title')}</span>
    <span class="count font-mono">{left} / {parts.length}</span>
  </button>

  {#if open}
    <div class="parts-body">
      {#if hasMap}
        <svg class="map" viewBox="{bed.x} {bed.y} {bed.w} {bed.h}" role="group" aria-label={i18n.t('parts_title')}>
          {#each parts as part (part.name)}
            {#if part.center}
              <!-- The list next to the map holds the tab stops; shapes are extra pointer targets. -->
              <g
                class="shape"
                class:current={part.current}
                class:excluded={part.excluded}
                class:hovered={hovered === part.name}
                role="button"
                tabindex="-1"
                aria-label={part.label}
                aria-disabled={part.excluded}
                onclick={() => exclude(part)}
                onkeydown={(e) => onShapeKey(e, part)}
                onpointerenter={() => (hovered = part.name)}
                onpointerleave={() => (hovered = null)}
              >
                <title>{part.label}</title>
                {#if part.polygon && part.polygon.length > 2}
                  <polygon points={outline(part.polygon)} />
                {:else}
                  <circle cx={part.center[0]} cy={flipY(part.center[1])} r={unit * 4} />
                {/if}
                <text x={part.center[0]} y={flipY(part.center[1])} font-size={unit * 7}>{part.num}</text>
              </g>
            {/if}
          {/each}
        </svg>
      {/if}

      <ul class="list">
        {#each parts as part (part.name)}
          <li
            class:excluded={part.excluded}
            class:hovered={hovered === part.name}
            onpointerenter={() => (hovered = part.name)}
            onpointerleave={() => (hovered = null)}
          >
            <div class="text">
              <span class="name" title={part.name}>{part.label}</span>
              {#if part.excluded}
                <span class="tag">{i18n.t('part_excluded')}</span>
              {:else if part.current}
                <span class="tag now">{i18n.t('part_printing')}</span>
              {/if}
            </div>
            {#if !part.excluded}
              <button
                class="skip"
                disabled={pending.includes(part.name)}
                onclick={() => exclude(part)}
                title={i18n.t('part_exclude')}
                aria-label="{i18n.t('part_exclude')}: {part.label}"
              >
                <Icon name="close" />
              </button>
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  {/if}
</div>

<style>
  .parts {
    background: #151619;
    border: 1px solid #282a30;
    border-radius: 6px;
    margin-bottom: 12px;
  }

  .parts-head {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    padding: 8px 12px;
    background: none;
    border: none;
    color: #d1d5db;
    font: inherit;
    font-size: 0.78rem;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }

  .chevron {
    display: inline-flex;
    color: #9ca3af;
    transform: rotate(-90deg);
    transition: transform 0.15s ease;
  }
  .chevron.open {
    transform: none;
  }

  .count {
    margin-left: auto;
    color: #9ca3af;
    font-family: monospace;
  }

  .parts-body {
    display: flex;
    gap: 10px;
    padding: 0 12px 12px;
  }

  .map {
    flex: 0 0 45%;
    max-width: 220px;
    max-height: 220px;
    align-self: flex-start;
    background: #1c1d22;
    border: 1px solid #2d3139;
    border-radius: 4px;
  }

  .shape {
    cursor: pointer;
    outline: none;
  }
  .shape polygon,
  .shape circle {
    fill: rgba(56, 189, 248, 0.18);
    stroke: #38bdf8;
    stroke-width: 1.5px;
    vector-effect: non-scaling-stroke;
    transition: fill 0.15s ease;
  }
  .shape text {
    fill: #f3f4f6;
    font-family: monospace;
    font-weight: 700;
    text-anchor: middle;
    dominant-baseline: central;
    pointer-events: none;
  }
  .shape.current polygon,
  .shape.current circle {
    fill: rgba(34, 197, 94, 0.25);
    stroke: #22c55e;
  }
  .shape.hovered polygon,
  .shape.hovered circle {
    fill: rgba(239, 68, 68, 0.35);
    stroke: #ef4444;
  }
  .shape.excluded {
    cursor: default;
  }
  .shape.excluded polygon,
  .shape.excluded circle {
    fill: rgba(107, 114, 128, 0.12);
    stroke: #4b5563;
    stroke-dasharray: 4 3;
  }
  .shape.excluded text {
    fill: #6b7280;
  }

  .list {
    flex: 1;
    min-width: 0;
    max-height: 220px;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  .list li {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 32px;
    padding: 2px 2px 2px 8px;
    border-radius: 4px;
    font-size: 0.76rem;
    color: #e5e7eb;
  }
  .list li.hovered {
    background: rgba(255, 255, 255, 0.05);
  }

  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .excluded .name {
    color: #6b7280;
    text-decoration: line-through;
  }

  .tag {
    font-size: 0.68rem;
    color: #9ca3af;
  }
  .tag.now {
    color: #22c55e;
  }

  .skip {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    padding: 0;
    background: none;
    border: 1px solid transparent;
    border-radius: 6px;
    color: #9ca3af;
    cursor: pointer;
  }
  .skip:hover:not(:disabled) {
    border-color: #ef4444;
    color: #ef4444;
  }
  .skip:disabled {
    opacity: 0.4;
    cursor: default;
  }
</style>
