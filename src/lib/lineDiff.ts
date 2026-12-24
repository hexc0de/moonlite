export interface DiffLine {
  type: 'same' | 'add' | 'del' | 'gap';
  text: string;
  /** Line number in the new text; in the old one for a deleted line. */
  no: number;
}

/** Unchanged lines shown around every change. */
const CONTEXT = 2;
/** Above this many cells the middle part is shown as replaced as a whole. */
const MAX_CELLS = 4_000_000;

/** The changed lines of two texts with a little context; "gap" stands for the lines left out. */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before.split('\n');
  const b = after.split('\n');
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;

  const all: DiffLine[] = [];
  for (let i = 0; i < head; i++) all.push({ type: 'same', text: b[i], no: i + 1 });
  all.push(...middle(a, b, head, a.length - tail, b.length - tail));
  for (let j = b.length - tail; j < b.length; j++) all.push({ type: 'same', text: b[j], no: j + 1 });
  return withContext(all);
}

/** Longest common subsequence of a[from..aEnd) and b[from..bEnd). */
function middle(a: string[], b: string[], from: number, aEnd: number, bEnd: number): DiffLine[] {
  const n = aEnd - from;
  const m = bEnd - from;
  const out: DiffLine[] = [];
  const del = (i: number) => out.push({ type: 'del', text: a[from + i], no: from + i + 1 });
  const add = (j: number) => out.push({ type: 'add', text: b[from + j], no: from + j + 1 });
  let i = 0;
  let j = 0;
  if (n * m <= MAX_CELLS) {
    const w = m + 1;
    const len = new Uint32Array((n + 1) * w);
    for (let y = n - 1; y >= 0; y--) {
      for (let x = m - 1; x >= 0; x--) {
        len[y * w + x] =
          a[from + y] === b[from + x] ? len[(y + 1) * w + x + 1] + 1 : Math.max(len[(y + 1) * w + x], len[y * w + x + 1]);
      }
    }
    while (i < n && j < m) {
      if (a[from + i] === b[from + j]) {
        out.push({ type: 'same', text: b[from + j], no: from + j + 1 });
        i++;
        j++;
      } else if (len[(i + 1) * w + j] >= len[i * w + j + 1]) del(i++);
      else add(j++);
    }
  }
  while (i < n) del(i++);
  while (j < m) add(j++);
  return out;
}

function withContext(all: DiffLine[]): DiffLine[] {
  const keep = new Uint8Array(all.length);
  all.forEach((line, i) => {
    if (line.type === 'same') return;
    for (let k = Math.max(0, i - CONTEXT); k <= Math.min(all.length - 1, i + CONTEXT); k++) keep[k] = 1;
  });
  const out: DiffLine[] = [];
  let skipped = false;
  all.forEach((line, i) => {
    if (keep[i]) {
      if (skipped && out.length) out.push({ type: 'gap', text: '', no: 0 });
      skipped = false;
      out.push(line);
    } else skipped = true;
  });
  return out;
}
