// For a browser tab in the background: the print progress in its title, and a short sound when
// a print ends, pauses or fails. System notifications would need HTTPS, which printers do not have.
import { moonraker } from './moonraker.svelte';
import { printPercent, remainingSeconds } from './printTime';
import { printers } from './printers.svelte';
import { storageGet, storageSet } from './storage';

export type AlertSound = 'done' | 'pause' | 'error';

/** Notes as [Hz, start s, length s]. */
const TUNES: Record<AlertSound, [number, number, number][]> = {
  done: [[523, 0, 0.16], [659, 0.17, 0.16], [784, 0.34, 0.4]],
  pause: [[659, 0, 0.2], [494, 0.28, 0.35]],
  error: [[330, 0, 0.22], [330, 0.32, 0.22], [247, 0.64, 0.5]],
};
const VOLUME = 0.25;

/** Per browser, not in the shared settings: the desktop may beep while the phone stays quiet. */
const SOUND_KEY = 'moonlite_sounds';

/** A pause asked for in this tab is no news; the PAUSE macro may take a while to finish. */
const OWN_PAUSE_MS = 30_000;

function shortTime(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
}

class PrintAlerts {
  sounds = $state(storageGet(SOUND_KEY) !== 'off');

  private audio: AudioContext | null = null;
  /** Number of the latest sound: only its end may put the context to sleep. */
  private playing = 0;
  private last: { printer: string; state: string } | null = null;

  constructor() {
    // Browsers allow sound only after the user touched the page.
    const unlock = () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      if (this.sounds) void this.prepare();
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  setSounds(on: boolean) {
    this.sounds = on;
    storageSet(SOUND_KEY, on ? 'on' : 'off');
    if (on) void this.play('done');
  }

  /** Title of the browser tab. The printer name tells tabs on different printers apart. */
  get title(): string {
    const name = printers.multiple ? `${printers.current.name} · Moonlite` : 'Moonlite';
    if (!moonraker.connected) return name;
    if (['shutdown', 'error'].includes(moonraker.state.klippy)) return `⚠ ${name}`;
    const print = moonraker.state.print;
    const left = remainingSeconds(print);
    switch (print.state) {
      case 'printing':
        return [`${printPercent(print)}%`, left > 0 ? shortTime(left) : '', name].filter(Boolean).join(' · ');
      case 'paused':
        return `⏸ ${printPercent(print)}% · ${name}`;
      case 'complete':
        return `✓ ${name}`;
      case 'error':
        return `⚠ ${name}`;
      default:
        return name;
    }
  }

  /** Call on every change of the print or Klipper state. */
  watch() {
    const printer = printers.currentId;
    const { klippy, print } = moonraker.state;
    // Klipper restarting or not known yet says nothing about the print.
    const state = klippy === 'ready' ? print.state : klippy === 'shutdown' || klippy === 'error' ? 'error' : null;
    if (state === null) return;
    const before = this.last?.printer === printer ? this.last.state : null;
    this.last = { printer, state };
    if (before !== 'printing' && before !== 'paused') return;
    if (state === 'complete') this.alert('done');
    else if (state === 'error') this.alert('error');
    else if (state === 'paused' && before === 'printing' && Date.now() - moonraker.pauseRequestedAt > OWN_PAUSE_MS) {
      this.alert('pause');
    }
  }

  private alert(sound: AlertSound) {
    if (this.sounds) void this.play(sound);
  }

  /** The audio context sleeps between sounds, so it costs nothing. */
  private async prepare() {
    try {
      this.audio ??= new AudioContext();
      await this.audio.resume();
      await this.audio.suspend();
    } catch {
      // no sound output
    }
  }

  async play(sound: AlertSound) {
    const id = ++this.playing;
    try {
      const audio = (this.audio ??= new AudioContext());
      // resume() stays pending until the page is touched; a sound hours late would only confuse.
      await Promise.race([audio.resume(), new Promise((r) => setTimeout(r, 1000))]);
      if (audio.state !== 'running') return;
      const t0 = audio.currentTime + 0.05;
      let last: OscillatorNode | null = null;
      for (const [hz, start, length] of TUNES[sound]) {
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = 'triangle';
        osc.frequency.value = hz;
        gain.gain.setValueAtTime(0, t0 + start);
        gain.gain.linearRampToValueAtTime(VOLUME, t0 + start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + start + length);
        osc.connect(gain).connect(audio.destination);
        osc.start(t0 + start);
        osc.stop(t0 + start + length);
        last = osc;
      }
      if (last) last.onended = () => id === this.playing && void audio.suspend();
    } catch {
      // no sound output
    }
  }
}

export const printAlerts = new PrintAlerts();
