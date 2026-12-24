// What Moonraker's update manager knows: installed and available versions, and the running update.
import { errorMessage, ui } from './ui.svelte';
import { i18n } from './i18n.svelte';
import { moonraker } from './moonraker.svelte';

export interface Updatable {
  name: string;
  /** Operating system packages; they have no version and cannot be rolled back. */
  system: boolean;
  version: string;
  remote: string;
  /** Version before the last update; empty when there is nothing to go back to. */
  rollback: string;
  /** New commits or packages. 0 for a release that is only compared by version. */
  count: number;
  available: boolean;
  /** Subjects of the new commits, or names of the packages. */
  changes: string[];
  /** Why Moonraker will refuse to update it (local changes, a broken repository). */
  problem: string;
}

const LOG_LINES = 200;

class Updates {
  items = $state.raw<Updatable[]>([]);
  loaded = $state(false);
  loading = $state(false);
  error = $state('');
  /** Name of what is being updated, from this page or another client; '' = nothing. */
  running = $state('');
  log = $state<string[]>([]);

  available = $derived(this.items.filter((i) => i.available));

  private generation = 0;
  /** Printer the values belong to. */
  private source = '';

  constructor() {
    moonraker.onUpdateEvent((event) => {
      if (event === null) {
        void this.load();
        return;
      }
      if (event.message) this.log = [...this.log, event.message].slice(-LOG_LINES);
      this.running = event.complete ? '' : (event.application ?? '');
      if (event.complete) void this.load();
    });
  }

  /** `refresh` makes Moonraker ask GitHub and the package lists again, which takes a while. */
  async load(refresh = false) {
    const gen = ++this.generation;
    if (this.source !== moonraker.address) {
      this.source = moonraker.address;
      this.items = [];
      this.loaded = false;
      this.running = '';
      this.log = [];
    }
    this.loading = true;
    this.error = '';
    try {
      const res = await moonraker.call('machine.update.status', { refresh }, refresh ? 0 : undefined);
      if (gen !== this.generation) return;
      this.items = Object.entries(res?.version_info ?? {}).map(([name, info]) => parse(name, info as Record<string, any>));
      if (!res?.busy) this.running = '';
      this.loaded = true;
    } catch (e) {
      if (gen === this.generation) this.error = errorMessage(e);
    } finally {
      if (gen === this.generation) this.loading = false;
    }
  }

  run(item: Updatable) {
    return this.work(item, () => moonraker.updateSoftware(item.name));
  }

  rollBack(item: Updatable) {
    return this.work(item, () => moonraker.rollBackSoftware(item.name));
  }

  private async work(item: Updatable, action: () => Promise<boolean>) {
    this.log = [];
    this.running = item.name;
    const ok = await action();
    this.running = '';
    // Moonraker restarts after its own update and may take the answer along; the versions are
    // read again on the reconnect.
    if (!moonraker.isWsOpen) return;
    if (ok) ui.notify(`${item.system ? i18n.t('updates_system') : item.name}: ${i18n.t('updates_done')}`, 'success');
    void this.load();
  }
}

const known = (v: unknown): string => (typeof v === 'string' && v !== '?' ? v : '');

function parse(name: string, info: Record<string, any>): Updatable {
  const system = info.package_count !== undefined;
  const commits: any[] = info.commits_behind ?? [];
  const count = system ? info.package_count : (info.commits_behind_count ?? commits.length);
  const version = known(info.version);
  const remote = known(info.remote_version);
  const git = info.detected_type === 'git_repo' || info.configured_type === 'git_repo' || info.commits_behind !== undefined;
  const broken = git && (info.is_valid === false || info.corrupt || info.is_dirty);
  return {
    name,
    system,
    version,
    remote,
    rollback: system || known(info.rollback_version) === version ? '' : known(info.rollback_version),
    count,
    available: count > 0 || (!git && !system && !!remote && remote !== version),
    changes: system ? (info.package_list ?? []) : commits.map((c) => c.subject ?? ''),
    problem: broken ? [...(info.warnings ?? []), info.is_dirty ? 'Repo is dirty' : ''].filter(Boolean).join('\n') || 'Repo is not valid' : '',
  };
}

export const updates = new Updates();
