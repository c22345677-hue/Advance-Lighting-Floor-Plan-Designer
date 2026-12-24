// Sculpts people beside the app (see people.ts).
import { bodyParts, headParts, type Look } from './human';

self.onmessage = (e: MessageEvent<{ which: 'head' | 'body'; look: Look }>) => {
  const { which, look } = e.data;
  const parts = [...(which === 'head' ? headParts(look) : bodyParts(look))];
  // Handed over, not copied (some parts share an array).
  const all = new Set<ArrayBufferLike>();
  for (const { geometry } of parts) for (const a of Object.values(geometry) as (Float32Array | Uint32Array | undefined)[]) if (a) all.add(a.buffer);
  self.postMessage(parts, { transfer: [...all] as ArrayBuffer[] });
};
