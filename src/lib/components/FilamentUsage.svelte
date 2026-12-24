<script lang="ts">
  // Filament per month and material, with its cost when Spoolman knows the prices.
  import Icon from './Icon.svelte';
  import type { Prices } from '../filamentUse';
  import { i18n } from '../i18n.svelte';
  import { printCounts } from '../printCounts.svelte';

  let { prices }: { prices: Prices | null } = $props();

  const MONTHS = 6;
  let all = $state(false);

  /** A material keeps its colour whatever else was printed. */
  const COLORS: [RegExp, string][] = [
    [/^PLA/i, '#338ced'],
    [/^PET/i, '#e76624'],
    [/^TP[UE]/i, '#00a888'],
    [/^A[BS][SA]/i, '#d28e05'],
    [/^(PA|PC|NYLON)/i, '#e24d8b'],
  ];
  const colorOf = (type: string) => COLORS.find(([re]) => re.test(type))?.[1] ?? '#6b7280';

  interface Part {
    type: string;
    grams: number;
    mm: number;
  }

  interface Row {
    month: string;
    parts: Part[];
    grams: number;
    mm: number;
    cost: number;
    /** Some of the filament has no price. */
    partial: boolean;
  }

  let rows = $derived.by(() => {
    const months = new Map<string, Row>();
    for (const use of Object.values(printCounts.usage)) {
      if (!(use.mm > 0)) continue;
      let row = months.get(use.month);
      if (!row) months.set(use.month, (row = { month: use.month, parts: [], grams: 0, mm: 0, cost: 0, partial: false }));
      let part = row.parts.find((p) => p.type === use.type);
      if (!part) row.parts.push((part = { type: use.type, grams: 0, mm: 0 }));
      part.grams += use.grams;
      part.mm += use.mm;
      row.grams += use.grams;
      row.mm += use.mm;
      const perGram = use.spool === null ? undefined : prices?.perGram[use.spool];
      if (perGram === undefined || !use.grams) row.partial = true;
      else row.cost += use.grams * perGram;
    }
    // The same order of materials in every month: the most used one first.
    for (const row of months.values()) row.parts.sort((a, b) => rank(a.type) - rank(b.type) || a.type.localeCompare(b.type));
    return [...months.values()].sort((a, b) => b.month.localeCompare(a.month));
  });

  function rank(type: string): number {
    const i = COLORS.findIndex(([re]) => re.test(type));
    return i === -1 ? COLORS.length : i;
  }

  let shown = $derived(all ? rows : rows.slice(0, MONTHS));
  /** Bar length: the weight, or about 3 g per metre when the files did not tell it. */
  const size = (x: { grams: number; mm: number }) => x.grams || x.mm * 0.003;
  let max = $derived(Math.max(1, ...shown.map(size)));

  function monthName(month: string): string {
    const [year, m] = month.split('-').map(Number);
    return new Date(year, m - 1, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  }

  /** The weight, or the length when the files did not tell the weight. */
  function amount({ grams, mm }: { grams: number; mm: number }): string {
    if (grams >= 1000) return `${(grams / 1000).toFixed(2)} kg`;
    if (grams > 0) return `${Math.round(grams)} g`;
    return `${(mm / 1000).toFixed(1)} m`;
  }

  function cost(row: Row): string {
    if (!row.cost) return '—';
    return `${row.partial ? '≥ ' : ''}${row.cost.toFixed(2)} ${prices?.currency ?? ''}`.trim();
  }
</script>

{#if rows.length}
  <section class="usage">
    <h3><Icon name="spool" /> {i18n.t('usage_title')}</h3>
    <ul>
      {#each shown as row (row.month)}
        <li>
          <span class="month">{monthName(row.month)}</span>
          <span class="total" title={`${(row.mm / 1000).toFixed(1)} m`}>
            <strong>{amount(row)}</strong>
            {#if prices}<span class="cost" title={row.partial ? i18n.t('usage_partial') : undefined}>{cost(row)}</span>{/if}
          </span>
          <div class="bar" aria-hidden="true">
            {#each row.parts as part (part.type)}
              <i style:width="{(size(part) / max) * 100}%" style:background={colorOf(part.type)} title={`${part.type}: ${amount(part)}, ${(part.mm / 1000).toFixed(1)} m`}></i>
            {/each}
          </div>
          <div class="parts">
            {#each row.parts as part (part.type)}
              <span><b style:background={colorOf(part.type)}></b>{part.type} {amount(part)}</span>
            {/each}
          </div>
        </li>
      {/each}
    </ul>
    {#if rows.length > MONTHS}
      <button onclick={() => (all = !all)}>{i18n.t(all ? 'usage_less' : 'usage_more', { count: rows.length })}</button>
    {/if}
  </section>
{/if}

<style>
  .usage {
    padding: 16px 20px;
    background: #1e2025;
    border: 1px solid #282a30;
    border-radius: 10px;
  }

  h3 {
    margin: 0 0 12px;
    font-size: 0.95rem;
    font-weight: 600;
    color: #f3f4f6;
  }

  ul {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr));
    gap: 14px 28px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 5px 12px;
    align-content: start;
    font-size: 0.8rem;
  }

  .month {
    color: #d1d5db;
  }
  .total {
    text-align: right;
    color: #9ca3af;
  }
  .total strong {
    color: #f3f4f6;
  }
  .cost {
    margin-left: 8px;
  }

  .bar {
    grid-column: 1 / -1;
    display: flex;
    gap: 2px;
    height: 10px;
  }
  .bar i {
    display: block;
    min-width: 2px;
  }
  .bar i:last-child {
    border-radius: 0 4px 4px 0;
  }

  .parts {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    gap: 2px 12px;
    font-size: 0.73rem;
    color: #9ca3af;
  }
  .parts b {
    display: inline-block;
    width: 8px;
    height: 8px;
    margin-right: 5px;
    border-radius: 2px;
  }

  button {
    margin-top: 12px;
    padding: 5px 12px;
    background: #23252b;
    border: 1px solid #374151;
    border-radius: 5px;
    color: #d1d5db;
    font-size: 0.75rem;
    cursor: pointer;
  }
</style>
