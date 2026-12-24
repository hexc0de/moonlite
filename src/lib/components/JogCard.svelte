<script lang="ts">
  import Icon from './Icon.svelte';
  import MotionLimits from './MotionLimits.svelte';
  import { moonraker } from '../moonraker.svelte';
  import { i18n } from '../i18n.svelte';
  import { ui } from '../ui.svelte';

  let isLocked = $derived(moonraker.motionLocked);
  let machineLocked = $derived(moonraker.machineLocked);
  let toolhead = $derived(moonraker.state.toolhead);
  let speedFactor = $derived(Math.round((moonraker.state.gcode_move?.speed_factor || 1) * 100));

  function move(axis: 'X' | 'Y' | 'Z', distance: number) {
    if (isLocked) return;
    moonraker.move(axis, distance);
  }

  // Position boxes double as inputs: type a coordinate, Enter moves there, Esc/blur discards.
  type Axis = 'X' | 'Y' | 'Z';
  const AXES: { axis: Axis; index: number; digits: number }[] = [
    { axis: 'X', index: 0, digits: 2 },
    { axis: 'Y', index: 1, digits: 2 },
    { axis: 'Z', index: 2, digits: 3 },
  ];
  let drafts = $state<Record<Axis, string | null>>({ X: null, Y: null, Z: null });

  function current(index: number): number {
    return toolhead.position?.[index] ?? 0;
  }

  function isHomed(axis: Axis): boolean {
    return (toolhead.homed_axes ?? '').toLowerCase().includes(axis.toLowerCase());
  }

  function commitPosition(axis: Axis, index: number) {
    const raw = drafts[axis];
    drafts[axis] = null;
    if (raw === null || isLocked || !isHomed(axis)) return;
    const target = Number(raw.trim().replace(',', '.'));
    if (raw.trim() === '' || !Number.isFinite(target)) return;
    // Relative move by the difference: lands exactly on the shown toolhead
    // coordinate regardless of G-code offsets (babystep, SET_GCODE_OFFSET).
    const delta = Math.round((target - current(index)) * 1000) / 1000;
    if (delta !== 0) moonraker.move(axis, delta);
  }

  function onPositionKey(e: KeyboardEvent, axis: Axis, index: number) {
    const input = e.currentTarget as HTMLInputElement;
    if (e.key === 'Enter') {
      commitPosition(axis, index);
      input.blur();
    } else if (e.key === 'Escape') {
      drafts[axis] = null;
      input.blur();
    }
  }

  function home(axes: string = '') {
    if (isLocked) return;
    moonraker.home(axes);
  }

  function zTilt() {
    moonraker.machineGcode('Z_TILT_ADJUST');
  }

  function adjustZ(delta: number) {
    moonraker.babyStep(delta);
  }

  let zOffset = $derived(moonraker.state.gcode_move.homing_origin?.[2] ?? 0);
  let zTarget = $derived(moonraker.zOffsetTarget);
  /** The value SAVE_CONFIG would write already includes the current offset. */
  let zOffsetPending = $derived.by(() => {
    if (!zTarget) return false;
    const { section, option } = zTarget;
    const pending = Number(moonraker.pendingConfig[section]?.[option] ?? NaN);
    return Math.abs(Number(moonraker.config?.[section]?.[option]) - zOffset - pending) < 0.0006;
  });
  let canSaveZ = $derived(zTarget !== null && Math.abs(zOffset) >= 0.0005 && !zOffsetPending);

  async function saveZOffset() {
    if (!zTarget || !(await moonraker.sendGcode(zTarget.command))) return;
    if (moonraker.isPrintActive || ui.configDirty) {
      ui.notify(i18n.t('zoffset_saved_later'), 'success');
      return;
    }
    const opts = { okLabel: i18n.t('config_pending_save'), backLabel: i18n.t('later') };
    if (await ui.confirm(i18n.t('zoffset_confirm_restart'), opts)) moonraker.saveConfig();
  }

  function setSpeed(pct: number) {
    moonraker.setSpeedFactor(pct);
  }
</script>

<div class="card">
  <div class="card-header">
    <div class="title-with-tag">
      <h3><Icon name="move" /> {i18n.t('toolhead')}</h3>
    </div>
    {#if isLocked}
      <span class="lock-indicator" title={i18n.t('hint_locked_moves')}>
        <Icon name="lock" /> {i18n.t('locked_printing')}
      </span>
    {/if}
  </div>

  <!-- Coordinates Bar -->
  <div class="coords-row">
    {#each AXES as { axis, index, digits } (axis)}
      {@const homed = isHomed(axis)}
      <label
        class="coord-box"
        class:editing={drafts[axis] !== null}
        title={isLocked ? i18n.t('hint_locked_moves') : homed ? i18n.t('hint_position_input') : i18n.t('hint_home_axis_first')}
      >
        <span class="axis-lbl">{axis}</span>
        <input
          class="axis-val"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          spellcheck="false"
          disabled={isLocked || !homed}
          value={drafts[axis] ?? current(index).toFixed(digits)}
          onfocus={(e) => {
            drafts[axis] = current(index).toFixed(digits);
            (e.currentTarget as HTMLInputElement).select();
          }}
          oninput={(e) => (drafts[axis] = (e.currentTarget as HTMLInputElement).value)}
          onkeydown={(e) => onPositionKey(e, axis, index)}
          onblur={() => (drafts[axis] = null)}
        />
      </label>
    {/each}
  </div>

  <!-- Homing & Align buttons -->
  <div class="home-actions-bar">
    <button class="home-btn home-all wide" disabled={isLocked} onclick={() => home()} title={i18n.t('home_all')}>
      <Icon name="home" /> ALL
    </button>
    {#if moonraker.config?.z_tilt}
      <button class="home-btn wide" disabled={machineLocked} onclick={zTilt} title={i18n.t('hint_ztilt')}>
        <Icon name="level" /> Z-TILT
      </button>
    {/if}
    <button class="home-btn" disabled={isLocked} onclick={() => home('x')}>X</button>
    <button class="home-btn" disabled={isLocked} onclick={() => home('y')}>Y</button>
    <button class="home-btn" disabled={isLocked} onclick={() => home('z')}>Z</button>
    <button class="home-btn motors-off" disabled={machineLocked} onclick={() => moonraker.motorsOff()} title={i18n.t('motors_off')}>
      M84
    </button>
  </div>

  <!-- X Axis Row -->
  <div class="axis-control-row">
    <button class="step-btn" disabled={isLocked} onclick={() => move('X', -100)}>-100</button>
    <button class="step-btn" disabled={isLocked} onclick={() => move('X', -10)}>-10</button>
    <button class="step-btn" disabled={isLocked} onclick={() => move('X', -1)}>-1</button>
    <div class="axis-center-badge">X</div>
    <button class="step-btn" disabled={isLocked} onclick={() => move('X', 1)}>+1</button>
    <button class="step-btn" disabled={isLocked} onclick={() => move('X', 10)}>+10</button>
    <button class="step-btn" disabled={isLocked} onclick={() => move('X', 100)}>+100</button>
  </div>

  <!-- Y Axis Row -->
  <div class="axis-control-row">
    <button class="step-btn" disabled={isLocked} onclick={() => move('Y', -100)}>-100</button>
    <button class="step-btn" disabled={isLocked} onclick={() => move('Y', -10)}>-10</button>
    <button class="step-btn" disabled={isLocked} onclick={() => move('Y', -1)}>-1</button>
    <div class="axis-center-badge">Y</div>
    <button class="step-btn" disabled={isLocked} onclick={() => move('Y', 1)}>+1</button>
    <button class="step-btn" disabled={isLocked} onclick={() => move('Y', 10)}>+10</button>
    <button class="step-btn" disabled={isLocked} onclick={() => move('Y', 100)}>+100</button>
  </div>

  <!-- Z Axis Row -->
  <div class="axis-control-row">
    <button class="step-btn" disabled={isLocked} onclick={() => move('Z', -25)}>-25</button>
    <button class="step-btn" disabled={isLocked} onclick={() => move('Z', -1)}>-1</button>
    <button class="step-btn" disabled={isLocked} onclick={() => move('Z', -0.1)}>-0.1</button>
    <div class="axis-center-badge z">Z</div>
    <button class="step-btn" disabled={isLocked} onclick={() => move('Z', 0.1)}>+0.1</button>
    <button class="step-btn" disabled={isLocked} onclick={() => move('Z', 1)}>+1</button>
    <button class="step-btn" disabled={isLocked} onclick={() => move('Z', 25)}>+25</button>
  </div>

  <!-- Z-Offset Babystepping -->
  <div class="zoffset-section">
    <div class="zoffset-title">
      <span><Icon name="ruler" /> {i18n.t('zoffset_title')}</span>
      <span class="z-current">
        <strong>{zOffset > 0 ? '+' : ''}{(Math.round(zOffset * 1000) / 1000).toFixed(3)}</strong>
        {#if zTarget}
          <button
            class="z-save"
            disabled={!canSaveZ || moonraker.state.klippy !== 'ready'}
            onclick={saveZOffset}
            title={i18n.t('hint_zoffset_save', { target: `[${zTarget.section}] ${zTarget.option}` })}
          >
            <Icon name={zOffsetPending ? 'check' : 'save'} /> {i18n.t('zoffset_save')}
          </button>
        {/if}
      </span>
    </div>
    <div class="zoffset-grid">
      <button class="z-btn down" onclick={() => adjustZ(-0.05)}>-0.05</button>
      <button class="z-btn down" onclick={() => adjustZ(-0.025)}>-0.025</button>
      <button class="z-btn down" onclick={() => adjustZ(-0.01)}>-0.01</button>
      <button class="z-btn down" onclick={() => adjustZ(-0.005)}>-0.005</button>
      <button class="z-btn up" onclick={() => adjustZ(0.005)}>+0.005</button>
      <button class="z-btn up" onclick={() => adjustZ(0.01)}>+0.01</button>
      <button class="z-btn up" onclick={() => adjustZ(0.025)}>+0.025</button>
      <button class="z-btn up" onclick={() => adjustZ(0.05)}>+0.05</button>
    </div>
  </div>

  <!-- Speed Factor Slider -->
  <div class="speed-slider-box">
    <div class="slider-header">
      <span><Icon name="speed" /> {i18n.t('print_speed')}</span>
      <strong>{speedFactor}%</strong>
    </div>
    <input 
      type="range" 
      min="20" 
      max="250" 
      value={speedFactor} 
      class="slider" 
      onchange={(e) => setSpeed(Number((e.target as HTMLInputElement).value))}
    />
  </div>

  <MotionLimits />
</div>

<style>
  .card {
    background: #18191c;
    border-radius: 8px;
    padding: 14px;
    border: 1px solid #282a30;
  }

  .card-header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 6px 8px;
    margin-bottom: 12px;
  }

  .title-with-tag {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  h3 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    color: #f3f4f6;
  }

  .lock-indicator {
    font-size: 0.75rem;
    background: rgba(239, 68, 68, 0.15);
    color: #f87171;
    border: 1px solid rgba(239, 68, 68, 0.3);
    padding: 2px 8px;
    border-radius: 4px;
    font-weight: 500;
  }

  .coords-row {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-bottom: 12px;
  }

  .coord-box {
    background: #111215;
    border: 1px solid #282a30;
    border-radius: 6px;
    padding: 6px 10px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
    cursor: text;
    transition: border-color 0.1s ease;
  }
  .coord-box:hover:has(input:not(:disabled)) {
    border-color: #374151;
  }
  .coord-box.editing {
    border-color: #38bdf8;
  }
  .coord-box:has(input:disabled) {
    cursor: default;
  }

  .axis-lbl {
    font-size: 0.8rem;
    color: #9ca3af;
    font-weight: 600;
  }

  .axis-val {
    font-family: ui-monospace, SFMono-Regular, monospace;
    font-size: 0.95rem;
    font-weight: 700;
    color: #38bdf8;
    background: none;
    border: none;
    outline: none;
    padding: 0;
    margin: 0;
    width: 100%;
    min-width: 0;
    text-align: right;
    cursor: inherit;
  }
  .axis-val:disabled {
    /* Still readable when locked/unhomed; just not editable. */
    color: #38bdf8;
    opacity: 1;
    -webkit-text-fill-color: #38bdf8;
  }
  .coord-box.editing .axis-val {
    color: #f3f4f6;
  }

  .home-actions-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 12px;
  }

  .home-btn {
    flex: 1;
    background: #23252b;
    border: 1px solid #374151;
    color: #d1d5db;
    padding: 6px 0;
    border-radius: 5px;
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.1s ease;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    white-space: nowrap;
  }
  .home-btn.wide {
    flex: 1.6;
  }
  .home-btn:hover:not(:disabled) {
    background: #2e323b;
    color: #f3f4f6;
    border-color: #4b5563;
  }
  .home-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .home-btn.home-all {
    background: #0f374d;
    border-color: #0284c7;
    color: #38bdf8;
  }
  .home-btn.motors-off:hover:not(:disabled) {
    border-color: #ef4444;
    color: #f87171;
  }

  .axis-control-row {
    display: flex;
    gap: 4px;
    margin-bottom: 6px;
  }

  .step-btn {
    flex: 1;
    background: #1e2025;
    border: 1px solid #282a30;
    color: #d1d5db;
    padding: 7px 0;
    border-radius: 4px;
    font-size: 0.75rem;
    font-family: monospace;
    cursor: pointer;
    transition: all 0.1s ease;
  }
  .step-btn:hover:not(:disabled) {
    background: #2a2d34;
    color: #38bdf8;
    border-color: #38bdf8;
  }
  .step-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .axis-center-badge {
    width: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #111215;
    border: 1px solid #374151;
    border-radius: 4px;
    font-size: 0.8rem;
    font-weight: bold;
    color: #9ca3af;
  }
  .axis-center-badge.z {
    color: #38bdf8;
  }

  .zoffset-section {
    background: #111215;
    border: 1px solid #282a30;
    border-radius: 6px;
    padding: 8px 10px;
    margin: 12px 0 10px 0;
    container-type: inline-size;
  }

  .zoffset-title {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 4px 8px;
    font-size: 0.75rem;
    color: #9ca3af;
    margin-bottom: 6px;
  }

  .z-current {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .z-current strong {
    font-family: monospace;
    font-size: 0.8rem;
    color: #38bdf8;
  }

  .z-save {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
    background: #1e2025;
    border: 1px solid #282a30;
    border-radius: 4px;
    color: #d1d5db;
    font-size: 0.72rem;
    cursor: pointer;
  }
  .z-save:hover:not(:disabled) {
    border-color: #38bdf8;
    color: #38bdf8;
  }
  .z-save:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .zoffset-grid {
    display: grid;
    grid-template-columns: repeat(8, 1fr);
    gap: 4px;
  }
  @container (max-width: 350px) {
    .zoffset-grid {
      grid-template-columns: repeat(4, 1fr);
    }
  }
  @container (max-width: 190px) {
    .zoffset-grid {
      grid-template-columns: repeat(2, 1fr);
    }
  }

  .z-btn {
    background: #1e2025;
    border: 1px solid #282a30;
    color: #d1d5db;
    padding: 5px 0;
    border-radius: 3px;
    font-size: 0.7rem;
    font-family: monospace;
    cursor: pointer;
    transition: all 0.1s ease;
  }
  .z-btn:hover {
    background: #2a2d34;
  }
  .z-btn.down:hover {
    color: #38bdf8;
    border-color: #38bdf8;
  }
  .z-btn.up:hover {
    color: #f59e0b;
    border-color: #f59e0b;
  }

  .speed-slider-box {
    margin-top: 10px;
  }

  .slider-header {
    display: flex;
    justify-content: space-between;
    font-size: 0.8rem;
    color: #9ca3af;
    margin-bottom: 4px;
  }
  .slider-header strong {
    color: #38bdf8;
  }

  .slider {
    width: 100%;
    margin: 0;
    accent-color: #38bdf8;
    cursor: pointer;
  }
</style>
