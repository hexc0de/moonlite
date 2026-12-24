// G-code uploads, one after another, for the upload button and for files dropped on the page.
import { i18n } from './i18n.svelte';
import { moonraker } from './moonraker.svelte';
import { ui } from './ui.svelte';

export const GCODE_EXT = /\.(gcode|gco|g)$/i;

interface Job {
  file: File;
  /** Both fixed when the file is added, so a switch of the printer or folder cannot redirect it. */
  url: string;
  folder: string;
}

class UploadStore {
  /** File being sent, with the number of files waiting behind it. */
  current = $state<{ name: string; percent: number; waiting: number } | null>(null);

  /** Where new files go: the folder open in the Files tab, '' = the top level. */
  folder = '';

  private queue: Job[] = [];
  private xhr: XMLHttpRequest | null = null;

  add(files: Iterable<File>) {
    const url = moonraker.apiUrl('/server/files/upload');
    for (const file of files) {
      if (GCODE_EXT.test(file.name)) this.queue.push({ file, url, folder: this.folder });
      else ui.notify(i18n.t('upload_not_gcode', { name: file.name }), 'error');
    }
    if (this.current) this.current.waiting = this.queue.length;
    else void this.run();
  }

  /** Stops the current upload and drops the ones behind it. */
  cancel() {
    this.queue = [];
    this.xhr?.abort();
  }

  private async run() {
    let job: Job | undefined;
    while ((job = this.queue.shift())) {
      const name = job.file.name;
      this.current = { name, percent: 0, waiting: this.queue.length };
      const error = await this.send(job);
      if (error === null) ui.notify(i18n.t('upload_done', { name }), 'success');
      else if (error) ui.notify(`${i18n.t('upload_failed')}: ${name} (${error})`, 'error');
      // The file list reloads by itself on Moonraker's notify_filelist_changed.
    }
    this.current = null;
  }

  /** Resolves to null when done, '' when cancelled, else to an error text. fetch() reports no upload progress. */
  private send({ file, url, folder }: Job): Promise<string | null> {
    return new Promise((resolve) => {
      const xhr = (this.xhr = new XMLHttpRequest());
      const done = (result: string | null) => {
        this.xhr = null;
        resolve(result);
      };
      xhr.open('POST', url);
      xhr.upload.onprogress = (e) => {
        if (this.current && e.lengthComputable) this.current.percent = Math.round((e.loaded / e.total) * 100);
      };
      xhr.onload = () => done(xhr.status >= 200 && xhr.status < 300 ? null : serverError(xhr));
      xhr.onerror = () => done(i18n.t('upload_no_connection'));
      xhr.onabort = () => done('');
      const form = new FormData();
      form.append('root', 'gcodes');
      if (folder) form.append('path', folder);
      form.append('file', file, file.name);
      xhr.send(form);
    });
  }
}

/** Moonraker explains itself in { error: { message } }, e.g. when the file is being printed. */
function serverError(xhr: XMLHttpRequest): string {
  try {
    const message = JSON.parse(xhr.responseText)?.error?.message;
    if (message) return String(message);
  } catch {
    // e.g. an HTML error page of nginx
  }
  return `HTTP ${xhr.status}`;
}

export const uploads = new UploadStore();
