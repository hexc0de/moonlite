<script lang="ts">
  import Icon from './Icon.svelte';
  import LogFiles from './LogFiles.svelte';
  import EditorSearch from './EditorSearch.svelte';
  import type { ReviewAction } from './ConfigReview.svelte';
  import { plugins, loadWidget, widget } from '../plugins.svelte';
  import { untrack } from 'svelte';
  import { copiesOf, keepCopy, listConfigRoot, readConfig, writeConfig, type ConfigCopy, type ConfigFile } from '../configFiles';
  import { moonraker } from '../moonraker.svelte';
  import { i18n } from '../i18n.svelte';
  import { ui, errorMessage } from '../ui.svelte';

  /** Everything in the config folder, copies included. */
  let rootFiles = $state.raw<ConfigFile[]>([]);
  let configFiles = $derived(rootFiles.filter((f) => /\.(cfg|conf|ini)$/i.test(f.path)));
  /** File whose content is currently in the editor ('' = nothing loaded yet). */
  let selectedFile = $state('');
  let fileContent = $state('');
  /** The content as it was read; a different one on the printer means somebody else changed it. */
  let loadedContent = '';
  let isDirty = $state(false);
  let loadingContent = $state(false);
  let saving = $state(false);
  let copiesOpen = $state(false);
  let editor = $state<HTMLTextAreaElement | null>(null);
  let searchInput = $state<HTMLInputElement | null>(null);

  interface Review {
    title: string;
    before: string;
    after: string;
    warnings: string[];
    actions: ReviewAction[];
    onanswer: (action: ReviewAction | null) => void;
  }
  let review = $state.raw<Review | null>(null);

  let isPrinting = $derived(moonraker.isPrinting);
  let printActive = $derived(moonraker.isPrintActive);
  let copies = $derived(selectedFile ? copiesOf(selectedFile, rootFiles) : []);

  // Let App guard tab switches / page unload while there are unsaved edits.
  $effect(() => {
    ui.configDirty = isDirty;
    return () => {
      ui.configDirty = false;
    };
  });

  // A textarea only knows \n, so the text is kept that way; writing restores \r\n where the file had it.
  const unixEol = (text: string) => text.replaceAll('\r\n', '\n');

  function show(path: string, text: string) {
    selectedFile = path;
    fileContent = loadedContent = text;
    isDirty = false;
  }

  async function loadFileList() {
    try {
      rootFiles = await listConfigRoot();
      // Only pick an initial file once; a reconnect must not replace what is being edited.
      if (!selectedFile) {
        const initial = configFiles.find((f) => f.path === 'printer.cfg') ?? configFiles[0];
        if (initial) await loadFileContent(initial.path);
      }
    } catch (e) {
      console.error('Failed to list config files', e);
    }
  }

  async function loadFileContent(path: string) {
    if (path === selectedFile && !isDirty) return;
    if (isDirty && !(await ui.confirm(i18n.t('confirm_discard_changes')))) {
      return;
    }
    loadingContent = true;
    copiesOpen = false;
    try {
      // Switch only after the new content arrived: on failure the editor keeps
      // the previous file and its name, so a save can never write it under another name.
      show(path, unixEol(await readConfig(path)));
    } catch (e) {
      ui.notify(`${i18n.t('config_read_error')} ${path}: ${errorMessage(e)}`, 'error');
    } finally {
      loadingContent = false;
    }
  }

  // SAVE_CONFIG rewrites printer.cfg and restarts Klipper. An open copy without edits follows,
  // otherwise the next save from here would bring the old values back.
  $effect(() => {
    if (moonraker.config) untrack(() => refreshOpenFile());
  });

  async function refreshOpenFile() {
    const path = selectedFile;
    if (!path || isDirty) return;
    try {
      const text = unixEol(await readConfig(path));
      if (path === selectedFile && !isDirty && text !== fileContent) show(path, text);
    } catch {
      // the editor keeps what it has
    }
  }

  function ask(question: Omit<Review, 'onanswer'>): Promise<ReviewAction | null> {
    return new Promise((resolve) => {
      review = {
        ...question,
        onanswer: (action) => {
          review = null;
          resolve(action);
        },
      };
    });
  }

  /**
   * Puts `text` into the open file: shows the changed lines, keeps a copy of what is on the printer
   * now, writes, and restarts Klipper when the chosen button says so.
   */
  async function write(text: string, title: string, actions: ReviewAction[]) {
    const path = selectedFile;
    saving = true;
    try {
      const raw = await readConfig(path);
      const current = unixEol(raw);
      let action: ReviewAction | null = actions[0];
      if (current !== text) {
        const warnings: string[] = [];
        if (current !== loadedContent) warnings.push(i18n.t('config_changed_outside'));
        if (isPrinting) warnings.push(i18n.t('confirm_save_while_printing'));
        action = await ask({ title, before: current, after: text, warnings, actions });
        if (!action) return;
        await keepCopy(path, raw, rootFiles);
        await writeConfig(path, raw.includes('\r\n') ? text.replaceAll('\n', '\r\n') : text);
      }
      show(path, text);
      if (action.restart) await moonraker.firmwareRestart();
      else ui.notify(i18n.t('config_saved', { name: path }), 'success');
      void loadFileList();
    } catch (e) {
      ui.notify(`${i18n.t('config_save_error')}: ${errorMessage(e)}`, 'error');
    } finally {
      saving = false;
    }
  }

  function saveFile(andRestart = false) {
    if (!selectedFile || saving) return;
    if (andRestart && printActive) {
      ui.notify(i18n.t('restart_blocked_printing'), 'error');
      return;
    }
    const label = i18n.t(andRestart ? 'save_and_restart' : 'save_config');
    return write(fileContent, i18n.t('config_review_save', { name: selectedFile }), [{ label, restart: andRestart }]);
  }

  async function restoreCopy(copy: ConfigCopy) {
    copiesOpen = false;
    if (isDirty && !(await ui.confirm(i18n.t('confirm_discard_changes')))) return;
    let text: string;
    try {
      text = unixEol(await readConfig(copy.path));
    } catch (e) {
      ui.notify(`${i18n.t('config_read_error')} ${copy.path}: ${errorMessage(e)}`, 'error');
      return;
    }
    await write(text, i18n.t('config_review_restore', { name: selectedFile, date: when(copy.time) }), [
      { label: i18n.t('config_restore'), restart: false },
      { label: i18n.t('config_restore_restart'), restart: true, disabled: printActive },
    ]);
  }

  function when(unix: number): string {
    return new Date(unix * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  function onEditorKeydown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      searchInput?.select();
    }
  }

  $effect(() => {
    if (moonraker.connected) {
      untrack(() => loadFileList());
    }
  });
</script>

{#if review}
  {#await import('./ConfigReview.svelte') then { default: ConfigReview }}
    <ConfigReview {...review} />
  {/await}
{/if}

<div class="config-view">
  <div class="side">
    <!-- Sidebar with Config Files List -->
    <div class="sidebar">
      <div class="sidebar-header">
        <span>{i18n.t('config_files')}</span>
        <button class="btn-refresh" onclick={loadFileList} title={i18n.t('refresh')}><Icon name="refresh" /></button>
      </div>

      <div class="file-list">
        {#each configFiles as f (f.path)}
          <button 
            class="file-item" 
            class:active={selectedFile === f.path}
            onclick={() => loadFileContent(f.path)}
          >
            <span class="file-icon"><Icon name="file" /></span>
            <span class="file-name">{f.path}</span>
          </button>
        {/each}
      </div>
    </div>
    <LogFiles />
  </div>

  <!-- Editor Window -->
  <div class="editor-pane">
    <div class="editor-toolbar">
      <div class="cur-file">
        <strong>{selectedFile || '—'}</strong>
        {#if isDirty}
          <span class="dirty-badge">{i18n.t('unsaved')}</span>
        {/if}
      </div>

      <div class="editor-actions">
        {#if copies.length}
          <button class="btn btn-plain btn-sm" aria-expanded={copiesOpen} onclick={() => (copiesOpen = !copiesOpen)} title={i18n.t('config_copies_hint')}>
            <Icon name="history" /> {i18n.t('config_copies', { count: copies.length })}
          </button>
        {/if}
        <button 
          class="btn btn-primary btn-sm" 
          disabled={saving || !isDirty || !selectedFile} 
          onclick={() => saveFile(false)}
        >
          <Icon name="save" /> {i18n.t('save_config')}
        </button>

        <button 
          class="btn btn-warning btn-sm" 
          disabled={saving || printActive || !selectedFile} 
          onclick={() => saveFile(true)}
          title={i18n.t('hint_firmware_restart')}
        >
          <Icon name="restart" /> {i18n.t('save_and_restart')}
        </button>
      </div>
    </div>

    {#if copiesOpen}
      <div class="copies">
        {#each copies as c (c.path)}
          <button disabled={saving} onclick={() => restoreCopy(c)}>
            <span>{when(c.time)}</span>
            <span class="copy-name">{c.own ? 'Moonlite' : c.path}</span>
          </button>
        {/each}
      </div>
    {/if}

    {#if loadingContent}
      <div class="editor-loading">{i18n.t('loading_config')}</div>
    {:else}
      <div class="editor-area">
        <EditorSearch text={fileContent} {editor} bind:input={searchInput} />
        <textarea
          class="code-textarea"
          bind:this={editor}
          bind:value={fileContent}
          oninput={() => isDirty = true}
          onkeydown={onEditorKeydown}
          spellcheck="false"
        ></textarea>
      </div>
    {/if}
  </div>

  <!-- Versions and host health are handy while editing config (MCU firmware, Klipper build). -->
  {#if plugins.enabled('system')}
    <aside class="system-pane">
      {#await loadWidget(widget('system')!) then SystemCard}
        <SystemCard detailsOpen />
      {/await}
    </aside>
  {/if}
</div>

<style>
  .config-view {
    display: flex;
    gap: 16px;
    height: calc(100vh - 90px);
    max-width: 1720px;
    margin: 0 auto;
    padding: 16px;
    width: 100%;
  }

  .side {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 12px;
    width: 280px;
  }

  .sidebar {
    flex: 1;
    min-height: 0;
    background: #18191c;
    border: 1px solid #282a30;
    border-radius: 8px;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .sidebar-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 14px;
    border-bottom: 1px solid #282a30;
    font-size: 0.85rem;
    font-weight: 600;
    color: #9ca3af;
  }

  .btn-refresh {
    background: none;
    border: none;
    cursor: pointer;
    font-size: 0.85rem;
  }

  .file-list {
    flex: 1;
    overflow-y: auto;
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .file-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    background: none;
    border: 1px solid transparent;
    border-radius: 5px;
    color: #d1d5db;
    cursor: pointer;
    text-align: left;
    font-size: 0.8rem;
    transition: all 0.1s ease;
  }
  .file-item:hover {
    background: #23252b;
    color: #f3f4f6;
  }
  .file-item.active {
    background: rgba(2, 132, 199, 0.15);
    border-color: #0284c7;
    color: #38bdf8;
    font-weight: 600;
  }

  .file-name {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .system-pane {
    width: 320px;
    flex-shrink: 0;
    overflow-y: auto;
  }
  /* Narrow screens: the editor needs the room; the card stays on the dashboard. */
  @media (max-width: 1250px) {
    .system-pane {
      display: none;
    }
  }

  .editor-pane {
    flex: 1;
    display: flex;
    flex-direction: column;
    background: #18191c;
    border: 1px solid #282a30;
    border-radius: 8px;
    overflow: hidden;
  }

  /* The file list moves above the editor when both do not fit side by side. */
  @media (max-width: 760px) {
    .config-view {
      flex-direction: column;
      height: auto;
    }
    .side {
      width: auto;
    }
    .sidebar {
      flex: none;
      max-height: 220px;
    }
    .editor-pane {
      flex: none;
      height: 75vh;
    }
  }

  .editor-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: space-between;
    align-items: center;
    padding: 10px 16px;
    border-bottom: 1px solid #282a30;
    background: #141518;
  }

  .cur-file {
    display: flex;
    align-items: center;
    gap: 8px;
    font-family: monospace;
    font-size: 0.9rem;
    color: #f3f4f6;
  }

  .dirty-badge {
    font-size: 0.7rem;
    background: #f59e0b;
    color: #111;
    padding: 2px 6px;
    border-radius: 4px;
    font-weight: bold;
  }

  .editor-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .editor-area {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .copies {
    flex: none;
    max-height: 40%;
    overflow-y: auto;
    padding: 6px;
    border-bottom: 1px solid #282a30;
  }
  .copies button {
    display: flex;
    gap: 14px;
    width: 100%;
    padding: 7px 10px;
    background: none;
    border: none;
    border-radius: 5px;
    color: #d1d5db;
    font-size: 0.8rem;
    text-align: left;
    cursor: pointer;
  }
  .copies button:hover:not(:disabled) {
    background: #23252b;
    color: #38bdf8;
  }
  .copies span:first-child {
    flex: none;
    min-width: 104px;
  }
  .copy-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: #9ca3af;
  }

  .code-textarea {
    flex: 1;
    background: #111215;
    border: none;
    color: #f3f4f6;
    padding: 16px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.85rem;
    line-height: 20px; /* whole pixels: EditorSearch measures places in a copy, fractions would add up */
    resize: none;
    outline: none;
    tab-size: 4;
  }

  .editor-loading {
    padding: 40px;
    text-align: center;
    color: #6b7280;
  }

  .btn {
    border: none;
    padding: 6px 12px;
    border-radius: 5px;
    font-weight: 500;
    cursor: pointer;
    font-size: 0.8rem;
    transition: all 0.15s ease;
  }
  .btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .btn-plain { background: #23252b; color: #d1d5db; }
  .btn-plain:hover:not(:disabled) { background: #2e323b; }
  .btn-primary { background: #0284c7; color: white; }
  .btn-primary:hover:not(:disabled) { background: #0369a1; }
  .btn-warning { background: #d97706; color: white; }
  .btn-warning:hover:not(:disabled) { background: #b45309; }
</style>
