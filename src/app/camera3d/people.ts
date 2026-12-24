// Sculpting people takes a moment, so it's done beside the app, in a worker: the views keep moving
// meanwhile. Where there can't be one it's done here, a part at a time between frames.
import { bodyParts, headParts, shapeKeys, type Look, type Part } from './human';
import Sculptor from './sculptor?worker';

export type Which = 'head' | 'body';
interface Job {
  key: string;
  which: Which;
  look: Look;
  /** Not needed yet, but likely soon. */
  ahead: boolean;
}

const cache = new Map<string, Part[]>();
const queue = new Map<string, Job>();
const waiting = new Set<() => void>();
let busy = false;
/** What was last worked on: whoever is waiting is told once a batch is through, and at the end. */
let told: number | null = null;
const batch = (j: Job) => (j.ahead ? 0 : j.look.grain);

let worker: Worker | null | undefined;
let answer: ((parts: Part[] | null) => void) | null = null;
function sculptor(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Sculptor();
    worker.onmessage = (e: MessageEvent<Part[]>) => answer?.(e.data);
    // Not allowed here, or it couldn't be fetched: from now on without.
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      answer?.(null);
    };
  } catch {
    worker = null;
  }
  return worker;
}

function here(job: Job, done: (parts: Part[]) => void) {
  const work = job.which === 'head' ? headParts(job.look) : bodyParts(job.look);
  const parts: Part[] = [];
  const step = () => {
    const next = work.next();
    if (next.done) return done(parts);
    parts.push(next.value);
    setTimeout(step, 0);
  };
  setTimeout(step, 0);
}

function next() {
  // The roughest first: they're quick, and stand in until the fine ones are done.
  const job = [...queue.values()].sort((a, b) => batch(b) - batch(a))[0];
  const now = job ? batch(job) : null;
  if (told !== null && now !== told) {
    told = now;
    const tell = [...waiting];
    waiting.clear();
    // (They may ask for more, so what's next is looked up again.)
    for (const f of tell) f();
    return next();
  }
  told = now;
  busy = !!job;
  if (!job) return;
  const done = (parts: Part[]) => {
    queue.delete(job.key);
    cache.set(job.key, parts);
    // Plenty for a crowd; the oldest go first.
    if (cache.size > 80) cache.delete(cache.keys().next().value!);
    next();
  };
  const w = sculptor();
  if (!w) return here(job, done);
  answer = (parts) => {
    answer = null;
    if (parts) done(parts);
    else {
      dropAhead();
      if (queue.has(job.key)) here(job, done);
      else next();
    }
  };
  w.postMessage({ which: job.which, look: job.look });
}
const start = () => {
  if (busy) return;
  busy = true;
  setTimeout(next, 0);
};
const dropAhead = () => {
  for (const [key, j] of queue) if (j.ahead) queue.delete(key);
};

const jobs = (look: Look): [string, Which][] => {
  const [h, b] = shapeKeys(look);
  return [[h, 'head'], [b, 'body']];
};
function had(key: string): Part[] | undefined {
  const parts = cache.get(key);
  if (parts) {
    // Used again: last in line to be let go of.
    cache.delete(key);
    cache.set(key, parts);
  }
  return parts;
}

/** A person's shapes, the head's relative to `headAt`; null while they're still being made (see `whenSculpted`). */
export function humanParts(look: Look): { head: Part[]; body: Part[] } | null {
  for (const [key, which] of jobs(look)) {
    if (cache.has(key)) continue;
    queue.set(key, { key, which, look, ahead: false });
    start();
  }
  return sculpted(look);
}
/** The same if they're there already; asks for nothing. */
export function sculpted(look: Look): { head: Part[]; body: Part[] } | null {
  const [h, b] = shapeKeys(look);
  const [head, body] = [had(h), had(b)];
  return head && body ? { head, body } : null;
}

/** Makes these too when there's nothing more urgent, in place of what was last asked for ahead. False if they're all there, or never will be. */
export function sculptAhead(looks: Look[]): boolean {
  if (!sculptor()) return false;
  dropAhead();
  let more = false;
  for (const look of looks)
    for (const [key, which] of jobs(look)) {
      if (cache.has(key)) continue;
      more = true;
      if (!queue.has(key)) queue.set(key, { key, which, look, ahead: true });
      start();
    }
  return more;
}

/** Calls back once, when more of what was asked for is sculpted. */
export const whenSculpted = (f: () => void): (() => void) => {
  waiting.add(f);
  return () => waiting.delete(f);
};
