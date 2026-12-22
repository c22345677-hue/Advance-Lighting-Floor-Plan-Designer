// Image export (PNG or JPEG): file names, the title strip, and saving into a chosen folder (where the browser
// lets a page pick one) or the Downloads folder.

export interface ExportOptions {
  /** PNG (sharp, bigger files) or JPEG (smaller). */
  format?: 'png' | 'jpeg';
  /** The whole plan fitted in, or just what's on screen. */
  area: 'plan' | 'view';
  /** Standard (2×) or high (4×) resolution. */
  quality: 'standard' | 'high';
  /** Project, scene, date and a scale bar along the bottom. */
  title: boolean;
  /** The open camera views in a row under the plan (on unless turned off). */
  cameras?: boolean;
}

export const DEFAULT_EXPORT: ExportOptions = { format: 'png', area: 'plan', quality: 'standard', title: true };

/** File extension for the chosen format (PNG unless JPEG was picked). */
export const imageExt = (o: ExportOptions) => (o.format === 'jpeg' ? 'jpg' : 'png');

export const exportPixelRatio = (o: ExportOptions) => (o.quality === 'high' ? 4 : 2);

/** Today as YYYY-MM-DD (local time). */
export function isoDate(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** A name safe on every file system: no slashes, colons and the like, no trailing dots. */
export const safeName = (s: string) =>
  s
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    // Long names would be refused by the file system.
    .slice(0, 80)
    .replace(/[. ]+$/, '');

/** "Project - Scene - 2026-10-27" (before the number). */
export function fileBase(project: string, scene: string, date = isoDate()): string {
  return [safeName(project) || 'Floor plan', safeName(scene), date].filter(Boolean).join(' - ');
}

export const fileName = (base: string, n: number, ext = 'png') => `${base} - ${String(n).padStart(2, '0')}.${ext}`;

/** The next free number for `base`, given the names already there (folder) or saved so far. */
export function nextNumber(base: string, taken: Iterable<string>): number {
  let max = 0;
  const pre = `${base} - `;
  for (const name of taken) {
    if (!name.startsWith(pre)) continue;
    const m = /^(\d+)\.(?:jpe?g|png)$/i.exec(name.slice(pre.length));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max + 1;
}

/** The lettering has loaded (else the first image would be drawn, and measured, in a stand-in font). */
export async function fontsReady(): Promise<void> {
  const need = ["500 14px 'Barlow Semi Condensed'", "600 14px 'Barlow Semi Condensed'", "400 14px 'IBM Plex Mono'"];
  await Promise.race([Promise.all(need.map((f) => document.fonts.load(f))).catch(() => undefined), new Promise((r) => setTimeout(r, 3000))]);
}

/** `s` cut short with an ellipsis to fit `width`. */
function fitText(g: CanvasRenderingContext2D, s: string, width: number): string {
  if (g.measureText(s).width <= width) return s;
  let n = s.length;
  while (n > 1 && g.measureText(`${s.slice(0, n).trimEnd()}…`).width > width) n--;
  return `${s.slice(0, n).trimEnd()}…`;
}

/** Pick a round scale-bar length that draws between ~80 and ~240 px at `pxPerCm`. */
function scaleBar(pxPerCm: number): { cm: number; px: number } {
  for (const cm of [10, 20, 50, 100, 200, 500, 1000, 2000, 5000]) if (cm * pxPerCm >= 80) return { cm, px: cm * pxPerCm };
  return { cm: 5000, px: 5000 * pxPerCm };
}

/** Where the camera views go: one centred row, never wider than they need to be, labels underneath. */
export function cameraRow(n: number, width: number, k: number): { w: number; h: number; label: number; gap: number; x0: number; height: number } {
  const gap = Math.round(14 * k);
  const w = n ? Math.floor(Math.min((width - gap * (n + 1)) / n, width * 0.42)) : 0;
  const h = Math.round((w * 9) / 16);
  const label = Math.round(26 * k);
  return { w, h, label, gap, x0: Math.round((width - n * w - (n - 1) * gap) / 2), height: n ? gap + h + label : 0 };
}

/**
 * The plan as an image (PNG, or JPEG when `mime` says so): on the plan's own background, with the title strip along the bottom
 * when asked for. `pxPerCm` is the image's scale, for the scale bar.
 */
export async function composeImage(
  plan: HTMLCanvasElement,
  o: { title: string[] | null; pxPerCm: number; bg: string; ink: string; k: number; mime?: 'image/png' | 'image/jpeg'; cameras?: { name: string; picture: HTMLCanvasElement }[] },
): Promise<Blob> {
  const strip = o.title ? Math.round(44 * o.k) : 0;
  const c = document.createElement('canvas');
  c.width = plan.width;
  const cams = o.cameras ?? [];
  const row = cameraRow(cams.length, plan.width, o.k);
  c.height = plan.height + row.height + strip;
  const g = c.getContext('2d')!;
  g.fillStyle = o.bg;
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(plan, 0, 0);
  if (cams.length) {
    g.fillStyle = o.ink;
    g.globalAlpha = 0.25;
    g.fillRect(0, plan.height, c.width, Math.max(1, o.k * 0.75));
    g.globalAlpha = 1;
    g.font = `600 ${14 * o.k}px 'Barlow Semi Condensed', 'Arial Narrow', sans-serif`;
    g.textBaseline = 'middle';
    cams.forEach((cam, i) => {
      const x = row.x0 + i * (row.w + row.gap);
      const y = plan.height + row.gap;
      g.drawImage(cam.picture, x, y, row.w, row.h);
      g.fillText(fitText(g, cam.name, row.w), x, y + row.h + row.label / 2);
    });
  }
  if (o.title) {
    const y = plan.height + row.height;
    const pad = 14 * o.k;
    g.fillStyle = o.ink;
    g.globalAlpha = 0.08;
    g.fillRect(0, y, c.width, strip);
    g.globalAlpha = 1;
    g.textBaseline = 'middle';
    const mid = y + strip / 2;
    const [head0 = '', ...rest] = o.title;
    // A long project name makes room for the scene, the date and the scale bar.
    const bar = scaleBar(o.pxPerCm);
    g.font = `500 ${14 * o.k}px 'Barlow Semi Condensed', 'Arial Narrow', sans-serif`;
    const others = rest.reduce((n, t) => n + g.measureText(`  ·  ${t}`).width, 0);
    g.font = `600 ${15 * o.k}px 'Barlow Semi Condensed', 'Arial Narrow', sans-serif`;
    const head = fitText(g, head0, Math.max(c.width * 0.25, c.width - 3 * pad - others - bar.px - 60 * o.k));
    g.fillText(head, pad, mid);
    let x = pad + g.measureText(head).width;
    g.font = `500 ${14 * o.k}px 'Barlow Semi Condensed', 'Arial Narrow', sans-serif`;
    for (const t of rest) {
      const s = fitText(g, `  ·  ${t}`, c.width - pad - x);
      g.fillText(s, x, mid);
      x += g.measureText(s).width;
    }
    // Scale bar at the right.
    const label = bar.cm >= 100 ? `${bar.cm / 100} m` : `${bar.cm} cm`;
    const lw = g.measureText(label).width;
    const x1 = c.width - pad - lw - 8 * o.k;
    const x0 = x1 - bar.px;
    if (x0 > x + pad) {
      g.fillText(label, x1 + 8 * o.k, mid);
      g.fillRect(x0, mid - 1.5 * o.k, bar.px, 3 * o.k);
      g.fillRect(x0, mid - 6 * o.k, 2 * o.k, 12 * o.k);
      g.fillRect(x1 - 2 * o.k, mid - 6 * o.k, 2 * o.k, 12 * o.k);
    }
  }
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('Could not make the image'))), o.mime ?? 'image/png', 0.92));
}

// ---- Where files go ------------------------------------------------------------------------

type DirHandle = FileSystemDirectoryHandle & {
  queryPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>;
  values?: () => AsyncIterable<FileSystemHandle>;
};

/** Can this browser save into a folder the user picks? (Desktop Chrome and Edge, not phones.) */
export const canPickFolder = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;

const DB = 'lfpd.export';
function db(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}
async function kv<T>(key: string, value?: T | null): Promise<T | undefined> {
  const d = await db();
  return new Promise((ok, fail) => {
    const t = d.transaction('kv', value === undefined ? 'readonly' : 'readwrite');
    const s = t.objectStore('kv');
    const r = value === undefined ? s.get(key) : value === null ? s.delete(key) : s.put(value, key);
    r.onsuccess = () => ok(value === undefined ? (r.result as T) : undefined);
    r.onerror = () => fail(r.error);
  });
}

/** The folder chosen for exports, if any. */
export async function exportFolder(): Promise<DirHandle | null> {
  if (!canPickFolder()) return null;
  try {
    return ((await kv<DirHandle>('folder')) as DirHandle | undefined) ?? null;
  } catch {
    return null;
  }
}

/** Ask for a folder to save into; null if cancelled. */
export async function chooseExportFolder(): Promise<DirHandle | null> {
  try {
    const h = (await (window as unknown as { showDirectoryPicker: (o: object) => Promise<DirHandle> }).showDirectoryPicker({ mode: 'readwrite', id: 'lfpd-export' })) as DirHandle;
    await kv('folder', h);
    return h;
  } catch {
    return null;
  }
}

export const clearExportFolder = () => kv('folder', null).catch(() => undefined);

const COUNT_KEY = 'lfpd.exportNames.v1';
const savedNames = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(COUNT_KEY) ?? '[]');
  } catch {
    return [];
  }
};
const rememberName = (name: string) => {
  try {
    localStorage.setItem(COUNT_KEY, JSON.stringify([...savedNames().slice(-500), name]));
  } catch {
    // Numbering just starts over without storage.
  }
};

/**
 * Save the image as `base - NN.<ext>`, NN the next free number: into the chosen folder when there
 * is one (and it's still allowed), else to Downloads. Returns where it went.
 */
export async function saveImage(blob: Blob, base: string, ext = 'png'): Promise<{ name: string; folder: string | null }> {
  const dir = await exportFolder();
  if (dir) {
    let perm: PermissionState = (await dir.queryPermission?.({ mode: 'readwrite' })) ?? 'granted';
    if (perm !== 'granted') perm = (await dir.requestPermission?.({ mode: 'readwrite' }).catch(() => 'denied' as const)) ?? 'denied';
    if (perm === 'granted') {
      try {
        const names: string[] = [];
        if (dir.values) for await (const h of dir.values()) names.push(h.name);
        const name = fileName(base, nextNumber(base, names), ext);
        const f = await dir.getFileHandle(name, { create: true });
        const w = await f.createWritable();
        await w.write(blob);
        await w.close();
        return { name, folder: dir.name };
      } catch {
        // The folder was moved, deleted or is full: Downloads instead.
      }
    }
  }
  const name = fileName(base, nextNumber(base, savedNames()), ext);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  rememberName(name);
  return { name, folder: null };
}
