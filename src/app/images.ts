// Pictures that belong to projects (a traced plan, the shot list's stills): too big for where the
// projects themselves are kept, so they live in the browser's database, by id. Without one
// (private windows, some previews) they last until the page closes.
import type { Project } from '../model/project';

interface Kept {
  data: string;
  at: number;
}
const DB = 'lfpd.images';
const memory = new Map<string, string>();
const waiting = new Set<(id: string, data: string) => void>();
/** Told of every picture as it's kept; returns how to stop. */
export const onImage = (fn: (id: string, data: string) => void) => {
  waiting.add(fn);
  return () => void waiting.delete(fn);
};

let opened: Promise<IDBDatabase> | undefined;
const db = () =>
  (opened ??= new Promise<IDBDatabase>((ok, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('images');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  }));
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((ok, fail) => {
    const t = d.transaction('images', mode);
    const r = fn(t.objectStore('images'));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => fail(t.error ?? r.error);
  });
}

/** Keeps a picture (a data: address). False when it's only kept until the page closes. */
export async function putImage(id: string, data: string): Promise<boolean> {
  memory.set(id, data);
  waiting.forEach((fn) => fn(id, data));
  try {
    await run('readwrite', (s) => s.put({ data, at: Date.now() } satisfies Kept, id));
    return true;
  } catch {
    return false;
  }
}

export async function getImage(id: string): Promise<string | null> {
  const had = memory.get(id);
  if (had) return had;
  try {
    const kept = (await run('readonly', (s) => s.get(id))) as Kept | undefined;
    if (kept) memory.set(id, kept.data);
    return kept?.data ?? null;
  } catch {
    return null;
  }
}

/** Every picture a project uses. */
export const imageIds = (p: Project): string[] => [
  ...new Set(p.scenes.flatMap((s) => [s.trace?.imageId, ...(s.shots ?? []).map((x) => x.stillId)]).filter((id): id is string => !!id)),
];

export async function imagesOf(p: Project): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const id of imageIds(p)) {
    const data = await getImage(id);
    if (data) out[id] = data;
  }
  return out;
}

/** Drops pictures no project uses any more (kept a day, so undo and other tabs aren't caught out). */
export async function sweepImages(used: ReadonlySet<string>): Promise<void> {
  try {
    const keys = (await run('readonly', (s) => s.getAllKeys())) as string[];
    for (const id of keys) {
      if (used.has(id)) continue;
      const kept = (await run('readonly', (s) => s.get(id))) as Kept | undefined;
      if (kept && Date.now() - kept.at > 86_400_000) await run('readwrite', (s) => s.delete(id));
    }
  } catch {
    // Nothing kept, nothing to sweep.
  }
}

/** Drawn no bigger than `max` pixels a side, as a JPEG on white. */
export function toJpeg(src: CanvasImageSource, w: number, h: number, max: number, quality = 0.85): { data: string; w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, 0, 0, c.width, c.height);
  return { data: c.toDataURL('image/jpeg', quality), w: c.width, h: c.height };
}

/** Pictures that came with a project file, kept under new ids so they never replace ones already here. */
export async function adoptImages(p: Project, images: Record<string, string>, uid: () => string): Promise<Project> {
  const ids = new Map(imageIds(p).filter((id) => images[id]).map((id) => [id, uid()]));
  await Promise.all([...ids].map(([old, id]) => putImage(id, images[old]!)));
  const to = (id: string | undefined) => (id ? ids.get(id) : undefined);
  return {
    ...p,
    scenes: p.scenes.map((s) => ({
      ...s,
      trace: s.trace && to(s.trace.imageId) ? { ...s.trace, imageId: to(s.trace.imageId)! } : undefined,
      shots: s.shots?.map((x) => ({ ...x, stillId: to(x.stillId) })),
    })),
  };
}
