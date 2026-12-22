// A project packed into a link. Everything is in the part after the #, which browsers never send
// to a server, so whoever has the link has the plan and nobody else does. Pictures (a traced
// plan, stills) don't fit in a link and stay behind.
import { parseProjectFile, toProjectFile, type OpenResult } from './projectFile';
import type { Project } from './project';

export const SHARE_PREFIX = '#p=';
/** Longer links than this are cut short by some chat and mail apps. */
export const LONG_LINK = 8000;

const pipe = async (bytes: Uint8Array, through: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array> => {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(through as ReadableWritablePair<Uint8Array, BlobPart>).getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > limit) {
      void reader.cancel();
      throw new Error('too big');
    }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/** Only what someone looking at it needs: no reset layouts, no pictures. */
const lean = (p: Project): Project => ({
  ...p,
  scenes: p.scenes.map((s) => ({ ...s, baseline: undefined, trace: undefined, shots: s.shots?.map((x) => ({ ...x, stillId: undefined })) })),
});

/** Numbers to a hundredth: a tenth of a millimetre is plenty. */
const trim = (_: string, v: unknown) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v);

export async function packProject(p: Project): Promise<string> {
  const ids = new Map<string, number>();
  const { project } = JSON.parse(toProjectFile(lean(p), [])) as { project: Project };
  // Ids are long and don't compress: number them (they get new ones when the link is opened).
  const text = JSON.stringify(project, trim).replace(UUID, (id) => {
    if (!ids.has(id)) ids.set(id, ids.size);
    return `~${ids.get(id)!.toString(36)}~`;
  });
  const packed = await pipe(new TextEncoder().encode(text), new CompressionStream('deflate-raw'));
  let bin = '';
  for (let k = 0; k < packed.length; k += 0x8000) bin += String.fromCharCode(...packed.subarray(k, k + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function unpackProject(code: string, uid: () => string): Promise<OpenResult> {
  try {
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const text = new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw'), 20_000_000));
    const ids = new Map<string, string>();
    const full = text.replace(/~([0-9a-z]+)~/g, (_, k: string) => {
      if (!ids.has(k)) ids.set(k, uid());
      return ids.get(k)!;
    });
    // Checked just like a project file: a link can come from anyone.
    return parseProjectFile(`{"app":"lighting-floor-plan-designer","version":1,"project":${full}}`, uid());
  } catch {
    return { ok: false, error: 'This link is incomplete or damaged. Some apps cut long links short: ask for the project file instead.' };
  }
}
