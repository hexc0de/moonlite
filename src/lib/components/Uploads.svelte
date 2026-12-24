<script lang="ts">
  // Drop target for G-code files over the whole page, and the progress of running uploads.
  import Icon from './Icon.svelte';
  import { printers } from '../printers.svelte';
  import { uploads } from '../uploads.svelte';
  import { i18n } from '../i18n.svelte';

  let over = $state(false);

  // Only files from outside: dragging dashboard cards or text is left alone.
  const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false;

  function onDragOver(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    over = true;
  }

  function onDragLeave(e: DragEvent) {
    if (!e.relatedTarget) over = false; // left the window, not just an element
  }

  function onDrop(e: DragEvent) {
    over = false;
    if (!hasFiles(e)) return;
    e.preventDefault(); // or the browser opens the file instead of the page
    uploads.add(e.dataTransfer!.files);
  }
</script>

<svelte:window ondragover={onDragOver} ondragleave={onDragLeave} ondrop={onDrop} />

{#if over}
  <div class="overlay">
    <div class="target">
      <Icon name="upload" />
      <span>{i18n.t('upload_drop', { printer: printers.current.name })}</span>
    </div>
  </div>
{/if}

{#if uploads.current}
  {@const { name, percent, waiting } = uploads.current}
  <div class="progress" role="status">
    <div class="line">
      <span class="name" title={name}>{name}</span>
      {#if waiting > 0}<span class="more">+{waiting}</span>{/if}
      <span class="percent">{percent}%</span>
      <button onclick={() => uploads.cancel()} title={i18n.t('upload_cancel')}><Icon name="close" /></button>
    </div>
    <div class="track"><i style:width="{percent}%"></i></div>
  </div>
{/if}

<style>
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 120;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: rgba(0, 0, 0, 0.6);
    pointer-events: none;
  }
  .target {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 40px 56px;
    background: #18191c;
    border: 2px dashed #38bdf8;
    border-radius: 14px;
    color: #e0f2fe;
    font-size: 1rem;
    text-align: center;
  }
  .target :global(.icon) {
    font-size: 2rem;
    color: #38bdf8;
  }

  .progress {
    position: fixed;
    bottom: 16px;
    left: 50%;
    z-index: 105;
    box-sizing: border-box;
    width: min(420px, calc(100vw - 32px));
    padding: 10px 12px;
    background: #18191c;
    border: 1px solid #374151;
    border-radius: 8px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
    transform: translateX(-50%);
  }
  .line {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.8rem;
    color: #e5e7eb;
  }
  .name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .more {
    color: #9ca3af;
  }
  .percent {
    font-family: monospace;
    color: #38bdf8;
  }
  button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    padding: 0;
    background: none;
    border: none;
    border-radius: 4px;
    color: #9ca3af;
    cursor: pointer;
  }
  button:hover {
    background: #2a2d34;
    color: #f87171;
  }
  .track {
    height: 4px;
    margin-top: 6px;
    overflow: hidden;
    background: #2a2d34;
    border-radius: 2px;
  }
  .track i {
    display: block;
    height: 100%;
    background: #38bdf8;
    transition: width 0.2s linear;
  }
</style>
