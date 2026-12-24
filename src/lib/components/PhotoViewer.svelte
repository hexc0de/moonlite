<script lang="ts" module>
  export interface Photo {
    url: string;
    title: string;
    note: string;
  }
</script>

<script lang="ts">
  // One photo at full size over the page; ←/→ walk through the list, Esc or a click outside closes.
  import Icon from './Icon.svelte';
  import { i18n } from '../i18n.svelte';

  interface Props {
    photos: Photo[];
    /** URL of the photo on show. */
    current: string;
    onselect: (url: string) => void;
    onclose: () => void;
  }

  let { photos, current, onselect, onclose }: Props = $props();

  let index = $derived(photos.findIndex((p) => p.url === current));
  let photo = $derived(photos[index]);

  let dialog = $state<HTMLElement | null>(null);

  $effect(() => {
    const before = document.activeElement as HTMLElement | null;
    dialog?.focus();
    return () => before?.focus();
  });

  function step(by: number) {
    const next = photos[index + by];
    if (next) onselect(next.url);
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') onclose();
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
    else return;
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={onKeydown} />

{#if photo}
  <div class="backdrop" role="presentation" onclick={onclose}>
    <div
      class="viewer"
      role="dialog"
      aria-modal="true"
      aria-label={photo.title}
      tabindex="-1"
      bind:this={dialog}
      onclick={(e) => e.stopPropagation()}
      onkeydown={() => {}}
    >
      <img src={photo.url} alt={photo.title} />
      <div class="bar">
        <button disabled={index <= 0} onclick={() => step(-1)} title={i18n.t('photo_prev')}><Icon name="chevron-left" /></button>
        <div class="caption">
          <div class="title" title={photo.title}>{photo.title}</div>
          <div class="note">{photo.note}</div>
        </div>
        <button disabled={index >= photos.length - 1} onclick={() => step(1)} title={i18n.t('photo_next')}><Icon name="chevron-right" /></button>
        <button onclick={onclose} title={i18n.t('dismiss')}><Icon name="close" /></button>
      </div>
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 90;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: rgba(0, 0, 0, 0.75);
  }

  .viewer {
    display: flex;
    flex-direction: column;
    width: min(760px, 100%);
    overflow: hidden;
    background: #18191c;
    border: 1px solid #374151;
    border-radius: 10px;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
  }
  .viewer:focus {
    outline: none;
  }

  img {
    display: block;
    width: 100%;
    /* Keeps the buttons in place while the next photo loads. */
    aspect-ratio: 4 / 3;
    max-height: calc(100vh - 110px);
    object-fit: contain;
    background: #111215;
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
  }

  .caption {
    flex: 1;
    min-width: 0;
  }
  .title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.85rem;
    font-weight: 600;
    color: #f3f4f6;
  }
  .note {
    font-size: 0.75rem;
    color: #9ca3af;
  }

  button {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    padding: 0;
    background: #23252b;
    border: 1px solid #374151;
    border-radius: 6px;
    color: #d1d5db;
    cursor: pointer;
  }
  button:hover:not(:disabled) {
    border-color: #38bdf8;
    color: #38bdf8;
  }
  button:disabled {
    opacity: 0.35;
    cursor: default;
  }
</style>
