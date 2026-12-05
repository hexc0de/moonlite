<script lang="ts">
  // One dashboard card: loads its component (plugins on demand) and collapses it to the
  // header when the header is clicked.
  import { untrack } from 'svelte';
  import { loadWidget, widget } from '../plugins.svelte';
  import { settings } from '../settings.svelte';
  import { i18n } from '../i18n.svelte';

  let { id }: { id: string } = $props();

  // The host is keyed by id in the dashboard, so the id never changes for one instance.
  const def = untrack(() => widget(id)!);
  const component = loadWidget(def);

  let collapsed = $derived(settings.isCollapsed(id));

  const INTERACTIVE = 'button, a, input, select, textarea, label, summary, [role="button"], [contenteditable]';

  /** Click on the empty part of the card's own header toggles it; its buttons keep working. */
  function collapsible(node: HTMLElement) {
    const header = node.querySelector<HTMLElement>(':scope > .card > .card-header');
    if (!header) return;
    header.classList.add('collapsible-header');
    const onClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest(INTERACTIVE)) return;
      settings.toggleCollapsed(id);
    };
    header.addEventListener('click', onClick);
    $effect(() => {
      // Only when the card has no tooltip of its own on the header.
      if (!header.hasAttribute('title') || header.dataset.collapseHint) {
        header.title = i18n.t('card_collapse_hint');
        header.dataset.collapseHint = '1';
      }
    });
    return { destroy: () => header.removeEventListener('click', onClick) };
  }
</script>

<div class="widget" class:collapsed>
  {#await component}
    <div class="card placeholder"></div>
  {:then Card}
    <div class="widget-body" use:collapsible>
      <Card />
    </div>
  {:catch}
    <div class="card placeholder failed">{i18n.t(def.title)}: {i18n.t('plugin_load_failed')}</div>
  {/await}
</div>

<style>
  .placeholder {
    min-height: 56px;
    background: #1e2025;
    border: 1px solid #282a30;
    border-radius: 10px;
  }
  .failed {
    display: flex;
    align-items: center;
    padding: 0 16px;
    color: #f87171;
    font-size: 0.82rem;
  }

  .widget :global(.collapsible-header) {
    cursor: pointer;
  }
  .collapsed :global(.widget-body > .card > :not(.card-header)) {
    display: none !important;
  }
  .collapsed :global(.widget-body > .card > .card-header) {
    margin-bottom: 0 !important;
  }
  .collapsed :global(.widget-body > .card) {
    opacity: 0.85;
  }
</style>
