<script lang="ts">
  import Icon from './Icon.svelte';
  import { calibration, type HeaterPid, type Pid, type ScrewResult } from '../calibration.svelte';
  import { moonraker } from '../moonraker.svelte';
  import { printers } from '../printers.svelte';
  import { i18n } from '../i18n.svelte';
  import { ui } from '../ui.svelte';

  /** Klipper overshoots the target while it measures. */
  const TEMP_MARGIN = 10;
  /** Height difference that no longer matters for a bed that also gets a mesh, mm. */
  const LEVEL_OK_MM = 0.05;

  const AXES = ['x', 'y'] as const;

  let targets = $state<Record<string, number | undefined>>({});

  let ready = $derived(moonraker.connected && moonraker.state.klippy === 'ready');
  let blocked = $derived(!ready || moonraker.isPrintActive || calibration.running !== null);
  let base = $derived(Object.values(calibration.screwResults).find((r) => r.is_base));
  let shaperConfig = $derived(moonraker.config?.input_shaper);

  $effect(() => {
    // The screw list comes with the config, so the results are read once it is there.
    if (moonraker.config) calibration.open(printers.currentId);
  });

  /** Bed area for the screw map: the screws' own box with a margin, so any bed origin fits. */
  let area = $derived.by(() => {
    const xs = calibration.screws.map((s) => s.x);
    const ys = calibration.screws.map((s) => s.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    return { x: x0, y: y0, w: x1 - x0 || 1, h: y1 - y0 || 1 };
  });

  function target(h: HeaterPid): number {
    return targets[h.section] ?? (h.section === 'heater_bed' ? 60 : h.section.startsWith('extruder') ? 220 : 50);
  }

  function targetValid(h: HeaterPid): boolean {
    const t = target(h);
    return Number.isFinite(t) && t >= 30 && t <= h.maxTemp - TEMP_MARGIN;
  }

  function heaterLabel(h: HeaterPid): string {
    if (h.section === 'extruder') return i18n.t('extruder');
    if (h.section === 'heater_bed') return i18n.t('bed');
    return h.name.replaceAll('_', ' ');
  }

  function temperature(h: HeaterPid): string {
    const s = h.section === 'extruder' ? moonraker.state.extruder : h.section === 'heater_bed' ? moonraker.state.heater_bed : null;
    return s ? `${s.temperature.toFixed(1)}°C` : '';
  }

  function pid(p: Pid): string {
    return p.map((v) => v.toFixed(2)).join(' / ');
  }

  /** "00:20" → "0:20" */
  function turns(r: ScrewResult): string {
    return r.adjust.replace(/^0(\d)/, '$1');
  }

  function signed(mm: number): string {
    return `${mm > 0 ? '+' : ''}${mm.toFixed(2)}`;
  }

  const ask = (message: string) => ui.confirm(message, { okLabel: i18n.t('calib_run'), backLabel: i18n.t('dialog_back') });

  async function onScrews() {
    if (await ask(i18n.t('calib_screws_confirm'))) calibration.runScrews();
  }

  async function onPid(h: HeaterPid) {
    const temp = target(h);
    if (await ask(i18n.t('calib_pid_confirm', { heater: heaterLabel(h), temp }))) calibration.runPid(h, temp);
  }

  async function onShaper(axis: 'X' | 'Y' | null) {
    if (await ask(i18n.t('calib_shaper_confirm', { axis: axis ?? 'X, Y' }))) calibration.runShaper(axis);
  }
</script>

{#snippet runLabel(active: boolean, text: string)}
  {#if active}<span class="spin"><Icon name="refresh" /></span> {i18n.t('calib_running')}{:else}{text}{/if}
{/snippet}

<div class="view">
  {#if moonraker.isPrintActive}
    <div class="notice"><Icon name="lock" /> {i18n.t('calib_blocked')}</div>
  {/if}

  <section>
    <h3><Icon name="level" /> {i18n.t('calib_screws_title')}</h3>
    <p>{i18n.t('calib_screws_desc')}</p>
    {#if calibration.screws.length === 0}
      <p class="missing">{i18n.t('calib_no_section', { section: 'screws_tilt_adjust' })}</p>
    {:else}
      <div class="bed" style="aspect-ratio: {Math.min(2, Math.max(1, area.w / area.h))}">
        <div class="points">
          {#each calibration.screws as s (s.id)}
            {@const r = calibration.screwResults[s.id]}
            {@const diff = r && base ? r.z - base.z : 0}
            <div
              class="screw"
              class:ok={r && Math.abs(diff) <= LEVEL_OK_MM}
              class:off={r && Math.abs(diff) > LEVEL_OK_MM}
              style="left: {((s.x - area.x) / area.w) * 100}%; bottom: {((s.y - area.y) / area.h) * 100}%"
              title={s.name}
            >
              {#if !r}
                <span>—</span>
              {:else if r.is_base}
                <span>{i18n.t('calib_screws_base')}</span>
              {:else}
                <span class="turn">{r.sign === 'CW' ? '↻' : '↺'} {turns(r)}</span>
                <small>{signed(diff)} mm</small>
              {/if}
            </div>
          {/each}
        </div>
      </div>
      <button class="run" disabled={blocked} onclick={onScrews}>
        {@render runLabel(calibration.running === 'screws', i18n.t('calib_run'))}
      </button>
    {/if}
  </section>

  <section>
    <h3><Icon name="flame" /> {i18n.t('calib_pid_title')}</h3>
    <p>{i18n.t('calib_pid_desc')}</p>
    {#each calibration.heaters as h (h.section)}
      {@const active = calibration.running === h.section}
      <div class="heater">
        <div class="heater-head">
          <strong>{heaterLabel(h)}</strong>
          <span class="mono">{temperature(h)}</span>
        </div>
        <dl>
          {#if h.current}
            <dt>{i18n.t('calib_current')}</dt>
            <dd class="mono">{pid(h.current)}</dd>
          {/if}
          {#if h.found}
            <dt>{i18n.t('calib_found')}</dt>
            <dd class="mono new">{pid(h.found)}</dd>
          {/if}
        </dl>
        <div class="row">
          <label>
            {i18n.t('calib_target')}
            <input
              type="number"
              min="30"
              max={h.maxTemp - TEMP_MARGIN}
              disabled={active}
              bind:value={() => target(h), (v) => (targets[h.section] = v ?? NaN)}
            />
            °C
          </label>
          <button class="run" disabled={blocked || !targetValid(h)} onclick={() => onPid(h)}>
            {@render runLabel(active, i18n.t('calib_run'))}
          </button>
        </div>
      </div>
    {/each}
  </section>

  <section>
    <h3><Icon name="chart" /> {i18n.t('calib_shaper_title')}</h3>
    <p>{i18n.t('calib_shaper_desc')}</p>
    {#if !calibration.hasAccelerometer}
      <p class="missing">{i18n.t('calib_no_section', { section: 'resonance_tester' })}</p>
    {:else}
      {#each AXES as axis (axis)}
        {@const result = calibration.shapers[axis]}
        <div class="axis">
          <div class="heater-head">
            <strong>{axis.toUpperCase()}</strong>
            {#if shaperConfig?.[`shaper_freq_${axis}`]}
              <span class="mono">
                {i18n.t('calib_current')}: {String(shaperConfig[`shaper_type_${axis}`]).toUpperCase()}
                {shaperConfig[`shaper_freq_${axis}`]} Hz
              </span>
            {/if}
          </div>
          {#if result?.fits.length}
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{i18n.t('calib_col_shaper')}</th>
                    <th>Hz</th>
                    <th>{i18n.t('calib_col_vibrations')}</th>
                    <th>{i18n.t('calib_col_smoothing')}</th>
                    <th>{i18n.t('calib_col_accel')}</th>
                  </tr>
                </thead>
                <tbody>
                  {#each result.fits as f (f.name)}
                    <tr class:best={f.name === result.best}>
                      <td>{f.name.toUpperCase()}{#if f.name === result.best}&nbsp;<Icon name="check" />{/if}</td>
                      <td>{f.freq.toFixed(1)}</td>
                      <td>{f.vibrations.toFixed(1)}%</td>
                      <td>{f.smoothing.toFixed(3)}</td>
                      <td>{f.maxAccel ? `≤ ${f.maxAccel}` : '—'}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {/if}
        </div>
      {/each}
      {#if calibration.running === 'shaper'}
        <div class="progress">
          <span class="spin"><Icon name="refresh" /></span>
          {i18n.t('calib_running')}
          {#if calibration.frequency !== null}<span class="mono">{calibration.frequency} Hz</span>{/if}
        </div>
      {/if}
      <div class="row">
        <button class="run" disabled={blocked} onclick={() => onShaper('X')}>X</button>
        <button class="run" disabled={blocked} onclick={() => onShaper('Y')}>Y</button>
        <button class="run" disabled={blocked} onclick={() => onShaper(null)}>{i18n.t('calib_shaper_both')}</button>
      </div>
    {/if}
  </section>

  <p class="footnote">{i18n.t('calib_save_hint')}</p>
</div>

<style>
  .view {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 330px), 1fr));
    align-items: start;
    gap: 16px;
    width: 100%;
    max-width: 1300px;
    margin: 0 auto;
    padding: 16px;
  }

  .notice,
  .footnote {
    grid-column: 1 / -1;
  }

  .notice {
    padding: 10px 14px;
    background: #713f12;
    border: 1px solid #a16207;
    border-radius: 8px;
    color: #fde68a;
    font-size: 0.83rem;
  }

  section {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
    padding: 14px 16px;
    background: #1e2025;
    border: 1px solid #282a30;
    border-radius: 10px;
    container-type: inline-size;
  }

  h3 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    color: #f3f4f6;
  }

  p {
    margin: 0;
    font-size: 0.8rem;
    line-height: 1.45;
    color: #9ca3af;
  }
  .missing {
    color: #facc15;
  }

  .mono {
    font-family: monospace;
  }

  .bed {
    box-sizing: border-box;
    width: 100%;
    padding: 34px 44px;
    background: #151619;
    border: 1px solid #374151;
    border-radius: 8px;
  }
  .points {
    position: relative;
    width: 100%;
    height: 100%;
  }
  .screw {
    position: absolute;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 70px;
    min-height: 40px;
    padding: 4px;
    background: #1e2025;
    border: 1px solid #4b5563;
    border-radius: 8px;
    color: #d1d5db;
    font-size: 0.78rem;
    transform: translate(-50%, 50%);
  }
  .screw.ok {
    border-color: #16a34a;
    color: #4ade80;
  }
  .screw.off {
    border-color: #ca8a04;
    color: #facc15;
  }
  .turn {
    font-family: monospace;
    font-size: 0.88rem;
    font-weight: 700;
    white-space: nowrap;
  }
  .screw small {
    font-size: 0.65rem;
    color: #9ca3af;
    white-space: nowrap;
  }

  @container (max-width: 300px) {
    .bed {
      padding-inline: 28px;
    }
    .screw {
      width: 48px;
      padding-inline: 2px;
    }
    .turn {
      font-size: 0.75rem;
    }
  }

  .heater,
  .axis {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    background: #151619;
    border: 1px solid #282a30;
    border-radius: 6px;
  }
  .heater-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 2px 10px;
    font-size: 0.82rem;
    color: #9ca3af;
  }
  .heater-head strong {
    color: #f3f4f6;
  }

  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 3px 10px;
    margin: 0;
    font-size: 0.76rem;
    color: #9ca3af;
  }
  dl:empty {
    display: none;
  }
  dd {
    margin: 0;
    color: #d1d5db;
  }
  dd.new {
    color: #4ade80;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .axis ~ .row {
    justify-content: flex-start;
  }

  label {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.78rem;
    color: #9ca3af;
  }
  input {
    box-sizing: border-box;
    width: 68px;
    padding: 6px 8px;
    background: #111215;
    border: 1px solid #374151;
    border-radius: 4px;
    color: #f3f4f6;
    font-family: monospace;
    font-size: 0.82rem;
  }
  input:focus {
    outline: none;
    border-color: #38bdf8;
  }

  .run {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    align-self: flex-start;
    gap: 6px;
    min-width: 44px;
    padding: 8px 14px;
    background: #0284c7;
    border: none;
    border-radius: 6px;
    color: #fff;
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
  }
  .run:hover:not(:disabled) {
    background: #0369a1;
  }
  .run:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .progress {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.8rem;
    color: #38bdf8;
  }

  .table-wrap {
    overflow-x: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.74rem;
  }
  th {
    padding: 3px 6px 3px 0;
    font-weight: 500;
    color: #9ca3af;
    text-align: left;
  }
  td {
    padding: 4px 6px 4px 0;
    border-top: 1px solid #282a30;
    color: #d1d5db;
    font-family: monospace;
    white-space: nowrap;
  }
  tr.best td {
    color: #4ade80;
    font-weight: 700;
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
