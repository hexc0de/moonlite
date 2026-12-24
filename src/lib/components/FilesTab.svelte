<script lang="ts">
  import Icon from './Icon.svelte';
  import { untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { moonraker, formatBytes, SYSTEM_LIMITS } from '../moonraker.svelte';
  import { i18n } from '../i18n.svelte';
  import { confirmAndPrint } from '../printStart';
  import { ui, errorMessage } from '../ui.svelte';
  import { GCODE_EXT, uploads } from '../uploads.svelte';
  import { printCounts } from '../printCounts.svelte';
  import { ColumnSet } from '../columns.svelte';
  import ColumnPicker from './ColumnPicker.svelte';
  import MaterialTag from './MaterialTag.svelte';
  import PrintCount from './PrintCount.svelte';
  import ThumbPreview from './ThumbPreview.svelte';

  interface GcodeFile {
    path: string;
    /** Kept by Moonraker when the file is renamed or moved. */
    uuid?: string;
    modified: number;
    size: number;
    estimated_time?: number;
    thumbnail?: string;
    thumbnailLarge?: string;
    filament_type?: string;
    /** Slicer filament profile(s), e.g. "PLA - Szpula3D". */
    filament_name?: string;
    filament_colors?: string[];
    filament_total?: number;
    filament_weight?: number;
    layer_height?: number;
    slicer?: string;
  }

  /** Called after a print was started successfully (the app switches to the dashboard). */
  let { onPrintStarted }: { onPrintStarted?: () => void } = $props();

  // Optional table columns (preview, filename and actions are always shown).
  const columns = new ColumnSet('moonlite_cols_files', [
    { id: 'prints', label: 'col_prints' },
    { id: 'material', label: 'col_material' },
    { id: 'profile', label: 'col_filament_profile' },
    { id: 'layer', label: 'col_layer', visible: false },
    { id: 'filament', label: 'col_filament_plan' },
    { id: 'est', label: 'col_est_time' },
    { id: 'slicer', label: 'col_slicer', visible: false },
    { id: 'size', label: 'col_size' },
    { id: 'modified', label: 'col_modified' },
    { id: 'last', label: 'col_last_print', visible: false },
  ]);

  let files = $state<GcodeFile[]>([]);
  let loading = $state(false);
  let searchQuery = $state('');
  let sortBy = $state<'date' | 'name' | 'size' | 'prints'>('date');
  let printActive = $derived(moonraker.isPrintActive);

  /** Only files that nobody printed or uploaded for this many days; 0 = all files. */
  let staleDays = $state(0);
  const STALE_OPTIONS = [
    { days: 0, label: 'stale_off' },
    { days: 30, label: 'stale_month' },
    { days: 90, label: 'stale_quarter' },
    { days: 180, label: 'stale_half_year' },
  ];
  const DAY_S = 86_400;
  let showLast = $derived(columns.has('last') || staleDays > 0);

  let disk = $derived(moonraker.system.disk);
  let diskPct = $derived(disk && disk.total ? (disk.used / disk.total) * 100 : 0);
  let diskWarn = $derived(!!disk && (disk.free < SYSTEM_LIMITS.diskFreeBytes || diskPct > SYSTEM_LIMITS.diskUsedPct));

  // Paths whose metadata was already requested (avoids refetching on every re-sort/search).
  const metaRequested = new Set<string>();

  async function loadFiles() {
    loading = true;
    moonraker.refreshDisk();
    try {
      const res = await moonraker.request('server.files.list', { root: 'gcodes' }, { path: '/server/files/list' });
      if (Array.isArray(res)) {
        const known = new Map(files.map((f) => [f.path, f]));
        files = res
          .filter((f: any) => GCODE_EXT.test(f.path))
          .map((f: any) => {
            const prev = known.get(f.path);
            // Keep metadata only if the file did not change.
            if (prev && prev.modified === f.modified) return { ...prev, size: f.size };
            metaRequested.delete(f.path);
            return { path: f.path, modified: f.modified, size: f.size };
          });
      }
    } catch (e) {
      console.error('Failed to list files', e);
    } finally {
      loading = false;
    }
  }

  // Multi-material slicers list one profile per extruder separated by ';': show each name once.
  function profileName(raw: unknown): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const names = [...new Set(raw.split(';').map((n) => n.trim().replace(/^"|"$/g, '')).filter(Boolean))];
    return names.length ? names.join(', ') : undefined;
  }

  // Fetch metadata for the files the user actually sees first (after sort/search).
  async function loadMetadata(paths: string[]) {
    for (const path of paths) {
      try {
        const meta = await moonraker.request('server.files.metadata', { filename: path }, { path: '/server/files/metadata' });
        const f = files.find((x) => x.path === path);
        if (meta && f) {
          f.uuid = meta.uuid;
          f.estimated_time = meta.estimated_time;
          f.thumbnail = moonraker.thumbnailUrl(path, meta.thumbnails, 'small');
          f.thumbnailLarge = moonraker.thumbnailUrl(path, meta.thumbnails, 'largest');
          f.filament_type = meta.filament_type;
          f.filament_name = profileName(meta.filament_name);
          f.filament_colors = meta.filament_colors;
          f.filament_total = meta.filament_total;
          f.filament_weight = meta.filament_weight_total;
          f.layer_height = meta.layer_height;
          f.slicer = meta.slicer;
        }
      } catch (e) {
        // metadata optional
      }
    }
  }

  // Reload on (re)connect and whenever Moonraker reports a file list change.
  $effect(() => {
    const connected = moonraker.connected;
    void moonraker.filesVersion;
    if (connected) {
      untrack(() => {
        loadFiles();
        loadFolders();
      });
    }
  });

  let filteredFiles = $derived.by(() => {
    const q = searchQuery.toLowerCase();
    let list = files.filter((f) => inFolder(f.path, folder) && f.path.toLowerCase().includes(q));
    if (staleDays && printCounts.loaded) {
      const since = Date.now() / 1000 - staleDays * DAY_S;
      list = list.filter((f) => f.modified < since && lastPrint(f) < since);
    }
    if (sortBy === 'date') {
      list.sort((a, b) => b.modified - a.modified);
    } else if (sortBy === 'name') {
      list.sort((a, b) => a.path.localeCompare(b.path));
    } else if (sortBy === 'size') {
      list.sort((a, b) => b.size - a.size);
    } else if (sortBy === 'prints') {
      const done = (f: GcodeFile) => printCounts.get(f.path, f.uuid)?.completed ?? 0;
      list.sort((a, b) => done(b) - done(a) || b.modified - a.modified);
    }
    return list;
  });

  // Metadata is fetched one file at a time, in the order the user sees the list.
  $effect(() => {
    const pending = filteredFiles
      .map((f) => f.path)
      .filter((p) => !metaRequested.has(p));
    if (pending.length === 0) return;
    pending.forEach((p) => metaRequested.add(p));
    untrack(() => loadMetadata(pending));
  });

  function lastPrint(file: GcodeFile): number {
    return printCounts.get(file.path, file.uuid)?.last ?? 0;
  }

  // --- Folders ---------------------------------------------------------------

  /** Folder on show; '' = files outside of any folder, null = all files. */
  let folder = $state<string | null>(null);
  /** Paths like "parts" and "parts/small". */
  let folders = $state.raw<string[]>([]);
  /** An answer from before a change made here must not undo it on the page. */
  let foldersGeneration = 0;
  let moving = $state(false);
  /** More would only mean a loop of links. */
  const MAX_FOLDERS = 200;
  /** No folder can have this path. */
  const NEW_FOLDER = '/';

  const sorted = (paths: string[]) => paths.sort((a, b) => a.localeCompare(b));

  function setFolders(paths: string[]) {
    foldersGeneration++;
    folders = sorted(paths);
  }

  const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
  const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')));
  const join = (dir: string, name: string) => (dir ? `${dir}/${name}` : name);

  function inFolder(path: string, dir: string | null): boolean {
    return dir === null || (dir === '' ? !path.includes('/') : path.startsWith(`${dir}/`));
  }

  const countIn = (dir: string | null) => files.filter((f) => inFolder(f.path, dir)).length;

  async function loadFolders() {
    const gen = ++foldersGeneration;
    const first = folders.length === 0;
    const found: string[] = [];
    let level = [''];
    try {
      while (level.length && found.length < MAX_FOLDERS) {
        const inside = await Promise.all(
          level.map(async (dir) => {
            const path = dir ? `gcodes/${dir}` : 'gcodes';
            const res = await moonraker.call('server.files.get_directory', { path, extended: false });
            const names: string[] = (res?.dirs ?? []).map((d: any) => d.dirname);
            return names.filter((name) => !name.startsWith('.')).map((name) => join(dir, name)); // no thumbnails and the like
          }),
        );
        level = inside.flat();
        found.push(...level);
        if (gen !== foldersGeneration) return;
        // The printer needs about half a second per level: at the first load show what is known so far.
        if (first) folders = sorted([...found]);
      }
      folders = sorted(found);
      if (folder && !folders.includes(folder)) showFolder(null);
    } catch (e) {
      console.warn('Failed to list folders', e);
    }
  }

  function showFolder(dir: string | null) {
    folder = dir;
    selected.clear();
  }

  // Uploads go to the folder on show.
  $effect(() => {
    uploads.folder = folder ?? '';
    return () => {
      uploads.folder = '';
    };
  });

  /** A name Moonraker and Klipper can work with; tells the user when it is not. */
  function validName(name: string): boolean {
    const ok = !/[\/\\\p{Cc}]/u.test(name) && !name.startsWith('.');
    if (!ok) ui.notify(i18n.t('name_invalid'), 'error');
    return ok;
  }

  /** Everything there is right now: a move onto an existing file would silently replace it. */
  async function takenPaths(): Promise<Set<string>> {
    const list = await moonraker.call('server.files.list', { root: 'gcodes' });
    if (!Array.isArray(list)) throw new Error('No file list');
    return new Set([...list.map((f: any) => f.path as string), ...folders]);
  }

  async function createFolder(parent: string): Promise<string | null> {
    const name = await ui.prompt(i18n.t(parent ? 'folder_new_in' : 'folder_new_name', { name: parent }), '', i18n.t('create_action'));
    if (!name || !validName(name)) return null;
    const path = join(parent, name);
    if (folders.includes(path)) return path;
    try {
      await moonraker.call('server.files.post_directory', { path: `gcodes/${path}` });
      setFolders([...folders, path]);
      return path;
    } catch (e) {
      ui.notify(errorMessage(e), 'error');
      return null;
    }
  }

  async function newFolder() {
    const path = await createFolder(folder ?? '');
    if (path) showFolder(path);
  }

  async function rename(path: string, isFolder = false) {
    const old = baseName(path);
    let name = await ui.prompt(i18n.t('rename_question', { name: old }), old, i18n.t('rename_action'));
    if (!name || name === old || !validName(name)) return;
    if (!isFolder && !GCODE_EXT.test(name)) name += old.match(GCODE_EXT)?.[0] ?? '.gcode';
    const dest = join(parentOf(path), name);
    if (dest === path) return;
    try {
      if ((await takenPaths()).has(dest)) {
        ui.notify(i18n.t('name_taken', { name }), 'error');
        return;
      }
      await moonraker.call('server.files.move', { source: `gcodes/${path}`, dest: `gcodes/${dest}` });
      if (isFolder) {
        const moved = (p: string) => (p === path || p.startsWith(`${path}/`) ? dest + p.slice(path.length) : p);
        setFolders(folders.map(moved));
        files = files.map((f) => ({ ...f, path: moved(f.path) }));
        showFolder(dest);
      } else applyMove(path, dest);
    } catch (e) {
      ui.notify(errorMessage(e), 'error');
    }
  }

  /** The list is right at once; Moonraker's notification reloads it a moment later. */
  function applyMove(path: string, dest: string) {
    files = files.map((f) => (f.path === path ? { ...f, path: dest } : f));
    selected.delete(path);
  }

  async function moveSelected(target: string) {
    if (target === NEW_FOLDER) {
      const created = await createFolder(folder ?? '');
      if (!created) return;
      target = created;
    }
    const paths = files.map((f) => f.path).filter((p) => selected.has(p) && !isLocked(p) && parentOf(p) !== target);
    if (!paths.length || moving) return;
    moving = true;
    let done = 0;
    const errors: string[] = [];
    try {
      const taken = await takenPaths();
      for (const path of paths) {
        const dest = join(target, baseName(path));
        if (taken.has(dest)) {
          errors.push(i18n.t('name_taken', { name: baseName(path) }));
          continue;
        }
        try {
          await moonraker.call('server.files.move', { source: `gcodes/${path}`, dest: `gcodes/${dest}` });
          taken.add(dest);
          applyMove(path, dest);
          done++;
        } catch (e) {
          errors.push(errorMessage(e));
        }
      }
    } catch (e) {
      errors.push(errorMessage(e));
    } finally {
      moving = false;
    }
    if (done) ui.notify(i18n.t('moved_many', { count: done }), 'success');
    if (errors.length) ui.notify(i18n.t('move_failed', { count: paths.length - done, error: errors[0] }), 'error');
  }

  /** Only an empty folder. The thumbnails of files that were in it stay behind in ".thumbs". */
  async function deleteFolder(path: string) {
    if (!(await ui.confirm(i18n.t('folder_delete_confirm', { name: path }), { danger: true, okLabel: i18n.t('folder_delete') }))) return;
    try {
      const inside = await moonraker.call('server.files.get_directory', { path: `gcodes/${path}`, extended: false });
      if (!inside?.files?.length && inside?.dirs?.length === 1 && inside.dirs[0].dirname === '.thumbs') {
        await moonraker.call('server.files.delete_directory', { path: `gcodes/${path}/.thumbs`, force: true });
      }
      await moonraker.call('server.files.delete_directory', { path: `gcodes/${path}`, force: false });
      setFolders(folders.filter((f) => f !== path));
      showFolder(null);
    } catch (e) {
      ui.notify(errorMessage(e), 'error');
    }
  }

  let folderEmpty = $derived(!!folder && countIn(folder) === 0 && !folders.some((f) => f.startsWith(`${folder}/`)));
  let folderLocked = $derived(printActive && !!folder && inFolder(moonraker.state.print.filename, folder));

  function totalSize(list: GcodeFile[]): string {
    return formatBytes(list.reduce((sum, f) => sum + f.size, 0));
  }

  /** Files picked in another view must not be deleted along with the ones shown now. */
  function setStaleDays(days: number) {
    staleDays = days;
    selected.clear();
  }

  function formatSize(bytes: number): string {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function formatDuration(sec?: number): string {
    if (!sec) return '';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }

  function formatDate(timestamp: number): string {
    return new Date(timestamp * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  function formatTime(timestamp: number): string {
    return new Date(timestamp * 1000).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }

  async function startPrint(filename: string) {
    if (printActive) {
      ui.notify(i18n.t('print_already_running'), 'error');
      return;
    }
    if (await confirmAndPrint(filename, i18n.t('confirm_print_start', { name: filename }))) onPrintStarted?.();
  }

  async function deleteFile(filename: string) {
    if (!(await ui.confirm(i18n.t('confirm_delete', { name: filename }), { danger: true }))) return;
    try {
      await moonraker.call('server.files.delete_file', { path: `gcodes/${filename}` });
      files = files.filter((f) => f.path !== filename);
      selected.delete(filename);
    } catch (e) {
      ui.notify(errorMessage(e), 'error');
    }
  }

  // --- Multi-select & bulk delete -------------------------------------------

  const selected = new SvelteSet<string>();
  let lastClicked: string | null = null;
  let deleting = $state(false);

  /** The file of the loaded/running job can't be deleted (Moonraker refuses it anyway). */
  function isLocked(path: string): boolean {
    return printActive && moonraker.state.print.filename === path;
  }

  let selectable = $derived(filteredFiles.filter((f) => !isLocked(f.path)));
  let selectedVisible = $derived(selectable.filter((f) => selected.has(f.path)).length);
  let allSelected = $derived(selectable.length > 0 && selectedVisible === selectable.length);
  let someSelected = $derived(selectedVisible > 0 && !allSelected);

  // Drop selections for files that disappeared (deleted elsewhere, renamed, ...).
  $effect(() => {
    const existing = new Set(files.map((f) => f.path));
    untrack(() => {
      for (const p of [...selected]) if (!existing.has(p)) selected.delete(p);
    });
  });

  function toggleAll() {
    if (allSelected) {
      for (const f of selectable) selected.delete(f.path);
    } else {
      for (const f of selectable) selected.add(f.path);
    }
  }

  /** Shift+click selects the range from the previously clicked row. */
  function toggleRow(path: string, e: MouseEvent) {
    const on = !selected.has(path);
    if (e.shiftKey && lastClicked && lastClicked !== path) {
      const list = filteredFiles.map((f) => f.path);
      const a = list.indexOf(lastClicked);
      const b = list.indexOf(path);
      if (a !== -1 && b !== -1) {
        for (const p of list.slice(Math.min(a, b), Math.max(a, b) + 1)) {
          if (isLocked(p)) continue;
          if (on) selected.add(p);
          else selected.delete(p);
        }
        lastClicked = path;
        return;
      }
    }
    if (on) selected.add(path);
    else selected.delete(path);
    lastClicked = path;
  }

  async function deleteSelected() {
    const chosen = files.filter((f) => selected.has(f.path) && !isLocked(f.path));
    const paths = chosen.map((f) => f.path);
    if (paths.length === 0 || deleting) return;
    const MAX_NAMES = 10;
    let names = paths.slice(0, MAX_NAMES).map((p) => `• ${p}`).join('\n');
    if (paths.length > MAX_NAMES) names += '\n' + i18n.t('and_more', { count: paths.length - MAX_NAMES });
    const ok = await ui.confirm(i18n.t('confirm_delete_many', { count: paths.length, size: totalSize(chosen), names }), { danger: true });
    if (!ok) return;

    deleting = true;
    const removed = new Set<string>();
    let lastError = '';
    try {
      for (const path of paths) {
        try {
          await moonraker.call('server.files.delete_file', { path: `gcodes/${path}` });
          removed.add(path);
          selected.delete(path);
        } catch (e) {
          lastError = errorMessage(e);
        }
      }
    } finally {
      deleting = false;
      files = files.filter((f) => !removed.has(f.path));
    }
    const failed = paths.length - removed.size;
    if (removed.size > 0) ui.notify(i18n.t('deleted_many', { count: removed.size }), 'success');
    if (failed > 0) ui.notify(i18n.t('delete_failed_many', { count: failed, error: lastError }), 'error');
  }

  function handleFileUpload(e: Event) {
    const input = e.target as HTMLInputElement;
    if (input.files) uploads.add(input.files);
    input.value = '';
  }
</script>

<div class="files-view">
  <div class="toolbar">
    <div class="search-box">
      <input 
        type="text" 
        placeholder={i18n.t('search_files')} 
        bind:value={searchQuery} 
        class="input-search"
      />
    </div>

    <div class="actions-right">
      <div class="sort-selector">
        <span>{i18n.t('sort_by')}</span>
        <button class="sort-btn" class:active={sortBy === 'date'} onclick={() => sortBy = 'date'}>{i18n.t('sort_date')}</button>
        <button class="sort-btn" class:active={sortBy === 'name'} onclick={() => sortBy = 'name'}>{i18n.t('sort_name')}</button>
        <button class="sort-btn" class:active={sortBy === 'size'} onclick={() => sortBy = 'size'}>{i18n.t('sort_size')}</button>
        <button class="sort-btn" class:active={sortBy === 'prints'} onclick={() => sortBy = 'prints'}>{i18n.t('col_prints')}</button>
      </div>

      <!-- Without the print history every old upload would look unused. -->
      <select
        class="stale-select"
        class:active={staleDays > 0}
        value={staleDays}
        disabled={!printCounts.loaded}
        onchange={(e) => setStaleDays(Number(e.currentTarget.value))}
        aria-label={i18n.t('stale_label')}
        title={i18n.t('stale_label')}
      >
        {#each STALE_OPTIONS as o (o.days)}<option value={o.days}>{i18n.t(o.label)}</option>{/each}
      </select>

      <ColumnPicker {columns} />

      <label class="btn btn-primary btn-upload" title={i18n.t('hint_upload_drop')}>
        <Icon name="upload" /> {i18n.t('upload_gcode')}
        <input type="file" accept=".gcode,.gco,.g" multiple onchange={handleFileUpload} style="display:none" />
      </label>

      <button class="btn btn-secondary btn-icon" onclick={loadFiles} title={i18n.t('refresh')}>
        <Icon name="refresh" />
      </button>
    </div>

    {#if disk}
      <div class="disk-row" class:warn={diskWarn}>
        <Icon name="hard-drive" />
        <div class="disk-bar"><i style:width="{diskPct}%"></i></div>
        <span class="disk-text">
          {i18n.t('disk_usage', { used: formatBytes(disk.used), total: formatBytes(disk.total) })}
          · <strong>{i18n.t('disk_free', { free: formatBytes(disk.free) })}</strong>
        </span>
      </div>
    {/if}
  </div>

  <div class="folder-bar">
    {#if folders.length}
      <button class="folder" class:active={folder === null} onclick={() => showFolder(null)}>{i18n.t('folder_all')} <i>{files.length}</i></button>
      <button class="folder" class:active={folder === ''} onclick={() => showFolder('')}>{i18n.t('folder_none')} <i>{countIn('')}</i></button>
      {#each folders as dir (dir)}
        <button class="folder" class:active={folder === dir} onclick={() => showFolder(dir)}>
          <Icon name="folder" /> {dir} <i>{countIn(dir)}</i>
        </button>
      {/each}
    {/if}
    <button class="folder new" onclick={newFolder}><Icon name="plus" /> {i18n.t('folder_new')}</button>
    {#if folder}
      {@const open = folder}
      <button class="btn-row" disabled={folderLocked} onclick={() => rename(open, true)} title={i18n.t('folder_rename')} aria-label={i18n.t('folder_rename')}>
        <Icon name="edit" />
      </button>
      <button
        class="btn-row btn-delete"
        disabled={!folderEmpty}
        onclick={() => deleteFolder(open)}
        title={i18n.t(folderEmpty ? 'folder_delete' : 'folder_not_empty')}
        aria-label={i18n.t('folder_delete')}
      >
        <Icon name="trash" />
      </button>
    {/if}
  </div>

  {#if staleDays > 0 && selected.size === 0 && filteredFiles.length > 0}
    <div class="selection-bar stale-bar">
      <span class="stale-info">{i18n.t('stale_info', { count: filteredFiles.length, size: totalSize(filteredFiles) })}</span>
      <button class="btn btn-secondary btn-sm" onclick={toggleAll} disabled={selectable.length === 0}>{i18n.t('select_all')}</button>
    </div>
  {/if}

  {#if selected.size > 0}
    <div class="selection-bar">
      <span class="selection-count">
        {i18n.t('selected_count', { count: selected.size })} · {totalSize(files.filter((f) => selected.has(f.path)))}
      </span>
      <select
        class="move-select"
        value=""
        disabled={deleting || moving}
        onchange={(e) => {
          const target = e.currentTarget.value;
          e.currentTarget.value = '';
          void moveSelected(target.slice(1));
        }}
        aria-label={i18n.t('move_to')}
      >
        <option value="" disabled hidden>{i18n.t('move_to')}</option>
        {#if folders.length}<option value="/">{i18n.t('folder_none')}</option>{/if}
        {#each folders as dir (dir)}<option value="/{dir}">{dir}</option>{/each}
        <option value="/{NEW_FOLDER}">{i18n.t('folder_new')}…</option>
      </select>
      <button class="btn btn-secondary btn-sm" onclick={() => selected.clear()} disabled={deleting}>
        {i18n.t('clear_selection')}
      </button>
      <button class="btn btn-danger btn-sm" onclick={deleteSelected} disabled={deleting}>
        <Icon name="trash" /> {i18n.t('delete_selected')}
      </button>
    </div>
  {/if}

  {#if loading && files.length === 0}
    <div class="loading-state">{i18n.t('loading_files')}</div>
  {:else if filteredFiles.length === 0}
    <div class="empty-state">{i18n.t(staleDays > 0 && files.length > 0 ? 'stale_none' : 'no_files')}</div>
  {:else}
    <div class="table-responsive">
      <table class="files-table">
        <thead>
          <tr>
            <th class="th-check">
              <input
                type="checkbox"
                class="row-check"
                checked={allSelected}
                indeterminate={someSelected}
                disabled={selectable.length === 0}
                onchange={toggleAll}
                title={i18n.t('select_all')}
                aria-label={i18n.t('select_all')}
              />
            </th>
            <th class="th-preview">{i18n.t('col_preview')}</th>
            <th>{i18n.t('col_filename')}</th>
            {#if columns.has('prints')}<th>{i18n.t('col_prints')}</th>{/if}
            {#if columns.has('material')}<th>{i18n.t('col_material')}</th>{/if}
            {#if columns.has('profile')}<th>{i18n.t('col_filament_profile')}</th>{/if}
            {#if columns.has('layer')}<th>{i18n.t('col_layer')}</th>{/if}
            {#if columns.has('filament')}<th>{i18n.t('col_filament_plan')}</th>{/if}
            {#if columns.has('est')}<th>{i18n.t('col_est_time')}</th>{/if}
            {#if columns.has('slicer')}<th>{i18n.t('col_slicer')}</th>{/if}
            {#if columns.has('size')}<th>{i18n.t('col_size')}</th>{/if}
            {#if columns.has('modified')}<th>{i18n.t('col_modified')}</th>{/if}
            {#if showLast}<th>{i18n.t('col_last_print')}</th>{/if}
            <th class="text-right">{i18n.t('col_actions')}</th>
          </tr>
        </thead>
        <tbody>
          {#each filteredFiles as file (file.path)}
            <tr
              class="file-row"
              class:active-print={moonraker.state.print.filename === file.path}
              class:selected={selected.has(file.path)}
            >
              <td class="td-check">
                <input
                  type="checkbox"
                  class="row-check"
                  checked={selected.has(file.path)}
                  disabled={isLocked(file.path)}
                  onclick={(e) => toggleRow(file.path, e)}
                  aria-label={file.path}
                />
              </td>
              <td class="td-preview">
                {#if file.thumbnail}
                  <ThumbPreview small={file.thumbnail} large={file.thumbnailLarge} alt={i18n.t('col_preview')} />
                {:else}
                  <div class="thumb-fallback"><Icon name="model" /></div>
                {/if}
              </td>

              <td class="td-filename">
                <div class="file-title" title={file.path}>{folder ? file.path.slice(folder.length + 1) : file.path}</div>
              </td>

              {#if columns.has('prints')}
                <td><PrintCount filename={file.path} uuid={file.uuid} /></td>
              {/if}
              {#if columns.has('material')}
                <td><MaterialTag type={file.filament_type} colors={file.filament_colors} /></td>
              {/if}
              {#if columns.has('profile')}
                <td class="profile" title={file.filament_name}>{file.filament_name ?? '—'}</td>
              {/if}
              {#if columns.has('layer')}
                <td class="font-mono">{file.layer_height ? `${file.layer_height} mm` : '—'}</td>
              {/if}
              {#if columns.has('filament')}
                <td class="font-mono">
                  {#if file.filament_weight}
                    <div>{file.filament_weight.toFixed(1)} g</div>
                  {/if}
                  {#if file.filament_total}
                    <div class="text-muted sub">{(file.filament_total / 1000).toFixed(2)} m</div>
                  {:else if !file.filament_weight}
                    <span class="text-muted">—</span>
                  {/if}
                </td>
              {/if}
              {#if columns.has('est')}
                <td class="font-mono est">{file.estimated_time ? formatDuration(file.estimated_time) : '—'}</td>
              {/if}
              {#if columns.has('slicer')}
                <td class="text-muted">{file.slicer ?? '—'}</td>
              {/if}
              {#if columns.has('size')}
                <td class="font-mono text-muted">{formatSize(file.size)}</td>
              {/if}
              {#if columns.has('modified')}
                <td class="font-mono text-muted">
                  <div>{formatDate(file.modified)}</div>
                  <div class="sub">{formatTime(file.modified)}</div>
                </td>
              {/if}
              {#if showLast}
                <td class="font-mono text-muted">{lastPrint(file) ? formatDate(lastPrint(file)) : '—'}</td>
              {/if}

              <td class="td-actions">
                <div class="file-actions">
                  {#if moonraker.state.print.filename === file.path && printActive}
                    <span class="printing-pill">{i18n.t('printing_now')}</span>
                  {:else}
                    <button
                      class="btn btn-success btn-sm"
                      disabled={printActive}
                      onclick={() => startPrint(file.path)}
                    >
                      <Icon name="play" /> {i18n.t('print_action')}
                    </button>
                  {/if}

                  <button
                    class="btn-row"
                    disabled={isLocked(file.path)}
                    onclick={() => rename(file.path)}
                    title={i18n.t('rename_action')}
                    aria-label={i18n.t('rename_action')}
                  >
                    <Icon name="edit" />
                  </button>
                  <button
                    class="btn-row btn-delete"
                    onclick={() => deleteFile(file.path)}
                    title={i18n.t('delete_action')}
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<style>

  .files-view {
    display: flex;
    flex-direction: column;
    gap: 14px;
    width: 100%;
    margin: 0 auto;
    padding: 16px;
  }

  .toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    background: #18191c;
    padding: 12px 16px;
    border-radius: 8px;
    border: 1px solid #282a30;
  }

  .disk-row {
    flex-basis: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 0.75rem;
    color: #9ca3af;
  }
  .disk-bar {
    flex: 1;
    max-width: 320px;
    height: 6px;
    border-radius: 3px;
    background: #121316;
    border: 1px solid #282a30;
    overflow: hidden;
  }
  .disk-bar i {
    display: block;
    height: 100%;
    background: #38bdf8;
  }
  .disk-row.warn .disk-bar i {
    background: #facc15;
  }
  .disk-row.warn strong {
    color: #facc15;
  }
  .disk-text strong {
    font-weight: 600;
    color: #e5e7eb;
  }

  .search-box {
    flex: 1;
    min-width: min(250px, 100%);
  }

  .input-search {
    box-sizing: border-box;
    width: 100%;
    background: #121316;
    border: 1px solid #374151;
    color: #f3f4f6;
    padding: 8px 12px;
    border-radius: 6px;
    font-size: 0.85rem;
  }
  .input-search:focus {
    outline: none;
    border-color: #38bdf8;
  }

  .actions-right {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }

  .sort-selector {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    font-size: 0.8rem;
    color: #9ca3af;
  }

  .sort-btn {
    background: none;
    border: 1px solid transparent;
    color: #9ca3af;
    padding: 4px 8px;
    border-radius: 4px;
    font-size: 0.75rem;
    cursor: pointer;
  }
  .sort-btn.active {
    background: #23252b;
    border-color: #374151;
    color: #38bdf8;
    font-weight: 600;
  }

  .stale-select {
    max-width: 100%;
    padding: 6px 8px;
    background: #121316;
    border: 1px solid #374151;
    border-radius: 6px;
    color: #d1d5db;
    font-size: 0.78rem;
    cursor: pointer;
  }
  .stale-select.active {
    border-color: #38bdf8;
    color: #38bdf8;
  }
  .stale-select:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .btn-upload {
    cursor: pointer;
    user-select: none;
  }

  .table-responsive {
    overflow-x: auto;
    background: #18191c;
    border: 1px solid #282a30;
    border-radius: 8px;
  }

  .files-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.82rem;
    text-align: left;
  }

  th {
    background: #151619;
    color: #9ca3af;
    font-weight: 600;
    font-size: 0.72rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    padding: 10px 8px;
    border-bottom: 1px solid #282a30;
    /* Long titles (e.g. "Estimated Time") wrap instead of widening the column. */
    white-space: normal;
    line-height: 1.3;
    vertical-align: bottom;
  }

  td {
    padding: 8px 8px;
    border-bottom: 1px solid #25272e;
    vertical-align: middle;
    color: #e5e7eb;
    white-space: nowrap;
  }
  tbody tr:last-child td {
    border-bottom: none;
  }

  .file-row:hover {
    background: #1f2126;
  }
  .file-row.active-print {
    background: rgba(2, 132, 199, 0.08);
    box-shadow: inset 3px 0 0 #0284c7;
  }

  .th-check, .td-check {
    width: 1%;
    padding-right: 0;
  }
  .row-check {
    width: 15px;
    height: 15px;
    margin: 0;
    display: block;
    accent-color: #0284c7;
    cursor: pointer;
  }
  .row-check:disabled {
    cursor: not-allowed;
    opacity: 0.35;
  }
  .file-row.selected {
    background: rgba(56, 189, 248, 0.06);
  }

  .selection-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 8px 16px;
    background: #18191c;
    border: 1px solid #0284c7;
    border-radius: 8px;
  }
  .stale-bar {
    border-color: #282a30;
  }
  .stale-info {
    flex: 1;
    min-width: 0;
    font-size: 0.8rem;
    color: #9ca3af;
  }
  .selection-count {
    flex: 1;
    font-size: 0.85rem;
    font-weight: 600;
    color: #38bdf8;
  }

  .th-preview, .td-preview {
    width: 44px;
  }

  .thumb-fallback {
    width: 44px;
    height: 44px;
    border-radius: 6px;
    background: #111215;
    border: 1px solid #282a30;
    display: flex;
    align-items: center;
    justify-content: center;
    object-fit: contain;
  }

  .thumb-fallback {
    font-size: 1.3rem;
    opacity: 0.5;
  }

  /* Takes the space left by the other columns; long names are ellipsized. */
  .td-filename {
    width: 100%;
    max-width: 0;
    min-width: 140px;
  }

  .file-title {
    font-size: 0.9rem;
    font-weight: 500;
    color: #f3f4f6;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sub {
    font-size: 0.7rem;
  }

  .profile {
    max-width: 140px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: #d1d5db;
  }
  .est {
    color: #38bdf8;
  }

  .text-muted { color: #9ca3af; }
  .text-right { text-align: right; }
  .font-mono { font-family: monospace; }

  .td-actions {
    width: 1%;
  }

  .file-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
  }

  .printing-pill {
    font-size: 0.75rem;
    background: rgba(56, 189, 248, 0.15);
    color: #38bdf8;
    border: 1px solid rgba(56, 189, 248, 0.3);
    padding: 4px 8px;
    border-radius: 4px;
    font-weight: 600;
    /* Two short lines instead of one wide pill keeps the actions column narrow. */
    white-space: normal;
    max-width: 86px;
    text-align: center;
    line-height: 1.2;
  }

  .btn-row {
    background: none;
    border: none;
    color: #9ca3af;
    font-size: 1rem;
    cursor: pointer;
    padding: 6px;
    border-radius: 4px;
  }
  .btn-row:hover:not(:disabled) {
    color: #f3f4f6;
    background: #282a30;
  }
  .btn-delete:hover:not(:disabled) {
    color: #ef4444;
  }
  .btn-row:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }

  .folder-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .folder {
    max-width: 100%;
    padding: 5px 10px;
    background: #18191c;
    border: 1px solid #282a30;
    border-radius: 6px;
    color: #d1d5db;
    font-size: 0.78rem;
    overflow-wrap: anywhere;
    text-align: left;
    cursor: pointer;
  }
  .folder:hover {
    border-color: #4b5563;
  }
  .folder.active {
    border-color: #38bdf8;
    color: #38bdf8;
  }
  .folder.new {
    border-style: dashed;
    color: #9ca3af;
  }
  .folder i {
    font-style: normal;
    color: #6b7280;
  }

  .move-select {
    max-width: 180px;
    min-width: 0;
    padding: 6px 8px;
    background: #121316;
    border: 1px solid #374151;
    border-radius: 6px;
    color: #d1d5db;
    font-size: 0.8rem;
    cursor: pointer;
  }

  .loading-state, .empty-state {
    text-align: center;
    padding: 40px;
    color: #6b7280;
    font-size: 0.95rem;
  }

  .btn {
    border: none;
    padding: 6px 12px;
    border-radius: 6px;
    font-weight: 500;
    cursor: pointer;
    font-size: 0.85rem;
    transition: all 0.15s ease;
  }
  .btn-sm { padding: 6px 10px; font-size: 0.8rem; }
  .btn-primary { background: #0284c7; color: white; }
  .btn-primary:hover { background: #0369a1; }
  .btn-secondary { background: #374151; color: white; }
  .btn-secondary:hover { background: #4b5563; }
  .btn-success { background: #16a34a; color: white; }
  .btn-success:hover:not(:disabled) { background: #15803d; }
  .btn-success:disabled { background: #374151; color: #6b7280; cursor: not-allowed; }
  .btn-danger { background: #dc2626; color: white; display: inline-flex; align-items: center; gap: 6px; }
  .btn-danger:hover:not(:disabled) { background: #b91c1c; }
  .btn:disabled { opacity: 0.6; cursor: not-allowed; }
</style>
