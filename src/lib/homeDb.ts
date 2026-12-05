// The Moonraker database of the printer that serves the page ("moonlite" namespace):
// Moonlite's own data that should follow the user to every browser.
import { homeTarget, targetBaseUrl } from './moonraker.svelte';

const NAMESPACE = 'moonlite';
const REQUEST_TIMEOUT_MS = 5_000;

/** fetch() with a timeout that throws on HTTP errors; the error carries `status`. */
export async function fetchJson(url: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  return res.json();
}

function itemUrl(): string {
  return `${targetBaseUrl(homeTarget())}/server/database/item`;
}

/** The stored value, `undefined` when the key does not exist yet. Throws when Moonraker is unreachable. */
export async function dbGet(key: string): Promise<unknown> {
  try {
    const res = await fetchJson(`${itemUrl()}?namespace=${NAMESPACE}&key=${encodeURIComponent(key)}`);
    return res?.result?.value;
  } catch (e: any) {
    if (e?.status === 404) return undefined;
    throw e;
  }
}

export async function dbSet(key: string, value: unknown): Promise<void> {
  await fetchJson(itemUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ namespace: NAMESPACE, key, value }),
  });
}
