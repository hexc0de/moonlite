<script lang="ts">
  // Find in the config editor. A textarea cannot mark text by itself, so the hit is a box drawn over
  // it; its place is measured in an invisible copy of the text with the same width and font.
  import Icon from './Icon.svelte';
  import { i18n } from '../i18n.svelte';

  let { text, editor, input = $bindable(null) }: {
    text: string;
    editor: HTMLTextAreaElement | null;
    input?: HTMLInputElement | null;
  } = $props();

  let query = $state('');
  let current = $state(-1);
  let hit = $state.raw<{ area: number; top: number; left: number; width: number; height: number } | null>(null);
  let scrollTop = $state(0);

  let matches = $derived.by(() => {
    if (!query) return [];
    const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    return Array.from(text.matchAll(pattern), (m) => m.index);
  });

  // The place of the box is only right for the text it was measured in.
  $effect(() => {
    void text;
    void editor;
    hit = null;
  });

  $effect(() => {
    if (!editor) return;
    const el = editor;
    const onScroll = () => (scrollTop = el.scrollTop);
    const onResize = new ResizeObserver(() => {
      if (hit) hit = measure(el, matches[current]);
    });
    el.addEventListener('scroll', onScroll);
    onResize.observe(el);
    return () => {
      el.removeEventListener('scroll', onScroll);
      onResize.disconnect();
    };
  });

  function onQuery() {
    current = -1;
    hit = null;
    if (matches.length) go(1);
  }

  function go(step: 1 | -1) {
    if (!matches.length || !editor) return;
    current = current === -1 ? (step === 1 ? 0 : matches.length - 1) : (current + step + matches.length) % matches.length;
    const at = matches[current];
    const box = measure(editor, at);
    editor.setSelectionRange(at, at + query.length);
    editor.scrollTop = Math.max(0, box.top - editor.clientHeight / 2);
    scrollTop = editor.scrollTop;
    hit = box;
  }

  function measure(el: HTMLTextAreaElement, at: number) {
    const style = getComputedStyle(el);
    const copy = document.createElement('div');
    for (const p of ['font', 'letterSpacing', 'lineHeight', 'tabSize', 'padding'] as const) copy.style[p] = style[p];
    Object.assign(copy.style, {
      position: 'absolute',
      visibility: 'hidden',
      boxSizing: 'border-box',
      width: `${el.clientWidth}px`,
      whiteSpace: 'pre-wrap',
      overflowWrap: 'break-word',
    });
    const mark = document.createElement('span');
    mark.textContent = el.value.slice(at, at + query.length);
    copy.append(el.value.slice(0, at), mark, el.value.slice(at + query.length));
    el.parentElement!.append(copy);
    const box = { area: el.offsetTop, top: mark.offsetTop, left: mark.offsetLeft, width: mark.offsetWidth, height: mark.offsetHeight };
    copy.remove();
    return box;
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      go(e.shiftKey ? -1 : 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      const el = editor;
      query = '';
      current = -1;
      hit = null;
      el?.focus();
    }
  }
</script>

<div class="search">
  <Icon name="search" />
  <input
    type="text"
    bind:this={input}
    bind:value={query}
    oninput={onQuery}
    onkeydown={onKeydown}
    placeholder={i18n.t('config_find')}
    aria-label={i18n.t('config_find')}
  />
  {#if query}
    <span class="count" class:none={!matches.length}>{matches.length ? `${current + 1}/${matches.length}` : '0'}</span>
    <button onclick={() => go(-1)} disabled={!matches.length} title={i18n.t('config_find_prev')}><Icon name="chevron-left" /></button>
    <button onclick={() => go(1)} disabled={!matches.length} title={i18n.t('config_find_next')}><Icon name="chevron-right" /></button>
  {/if}
</div>

{#if hit}
  <div class="clip" style:top="{hit.area}px"><i style:top="{hit.top - scrollTop}px" style:left="{hit.left}px" style:width="{hit.width}px" style:height="{hit.height}px"></i></div>
{/if}

<style>
  .search {
    display: flex;
    align-items: center;
    gap: 6px;
    box-sizing: border-box;
    height: 38px; /* does not grow when the buttons appear */
    flex: none;
    padding: 0 16px;
    border-bottom: 1px solid #282a30;
    background: #141518;
    color: #6b7280;
    font-size: 0.8rem;
  }

  input {
    flex: 1;
    min-width: 0;
    padding: 4px 0;
    background: none;
    border: none;
    outline: none;
    color: #f3f4f6;
    font-size: 0.82rem;
  }

  .count {
    font-family: monospace;
    font-size: 0.75rem;
    color: #9ca3af;
  }
  .count.none {
    color: #f87171;
  }

  button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    padding: 0;
    background: none;
    border: 1px solid #374151;
    border-radius: 4px;
    color: #d1d5db;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  /* Lies over the textarea; both sit in the same positioned parent. */
  .clip {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }
  .clip i {
    position: absolute;
    background: rgba(250, 204, 21, 0.35);
    outline: 1px solid #facc15;
    border-radius: 2px;
  }
</style>
