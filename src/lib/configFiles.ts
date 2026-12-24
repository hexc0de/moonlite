// Reading and writing the printer's config files, and the copies kept before every write.
import { moonraker } from './moonraker.svelte';

export interface ConfigFile {
  path: string;
  size: number;
  modified: number;
}

export interface ConfigCopy extends ConfigFile {
  /** When the content was replaced, Unix time in s. */
  time: number;
  /** Made by Moonlite; the others come from Klipper (SAVE_CONFIG) or from the user (*.bak). */
  own: boolean;
}

/** Folder in the config root; the names do not end in .cfg, so no [include *.cfg] picks them up. */
const COPIES_DIR = 'moonlite-backups';
const COPIES_KEPT = 10;

const copyPrefix = (path: string) => `${COPIES_DIR}/${path.replaceAll('/', '__')}.`;

export async function listConfigRoot(): Promise<ConfigFile[]> {
  const res = await moonraker.request('server.files.list', { root: 'config' }, { path: '/server/files/list' });
  return Array.isArray(res) ? res : [];
}

export async function readConfig(path: string): Promise<string> {
  const res = await fetch(moonraker.fileUrl('config', path), { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export async function writeConfig(path: string, text: string): Promise<void> {
  const slash = path.lastIndexOf('/');
  const form = new FormData();
  form.append('root', 'config');
  if (slash !== -1) form.append('path', path.slice(0, slash));
  form.append('file', new Blob([text], { type: 'text/plain' }), path.slice(slash + 1));
  const res = await fetch(moonraker.apiUrl('/server/files/upload'), { method: 'POST', body: form });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

/** Copies of one file, newest first: Moonlite's own, `<file>.bak…`, and Klipper's `printer-<date>.cfg`. */
export function copiesOf(path: string, root: ConfigFile[]): ConfigCopy[] {
  const own = copyPrefix(path);
  const dot = path.lastIndexOf('.');
  const klipper = { start: `${path.slice(0, dot)}-`, end: path.slice(dot) };
  return root
    .filter(
      (f) =>
        f.path.startsWith(own) ||
        f.path.startsWith(`${path}.bak`) ||
        (f.path.startsWith(klipper.start) && /^\d{8}_\d{6}$/.test(f.path.slice(klipper.start.length, -klipper.end.length)) && f.path.endsWith(klipper.end)),
    )
    .map((f) => ({ ...f, time: stampTime(f.path) ?? f.modified, own: f.path.startsWith(own) }))
    .sort((a, b) => b.time - a.time);
}

/** Stores `text` as a copy of the file and drops Moonlite's oldest copies of it. */
export async function keepCopy(path: string, text: string, root: ConfigFile[]): Promise<void> {
  await writeConfig(copyPrefix(path) + stamp(new Date()), text);
  const old = copiesOf(path, root).filter((c) => c.own).slice(COPIES_KEPT - 1);
  for (const c of old) {
    try {
      await moonraker.call('server.files.delete_file', { path: `config/${c.path}` });
    } catch (e) {
      console.warn('Could not delete an old config copy', c.path, e);
    }
  }
}

const two = (n: number) => String(n).padStart(2, '0');

function stamp(d: Date): string {
  return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
}

function stampTime(path: string): number | null {
  const m = /(\d{4})(\d\d)(\d\d)_(\d\d)(\d\d)(\d\d)(?:\.\w+)?$/.exec(path);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() / 1000 : null;
}
