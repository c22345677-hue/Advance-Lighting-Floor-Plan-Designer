import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyParts, headParts, lookOf, type Look } from './human';

const asked: { which: string; grain: number }[] = [];
let allowed = true;
vi.mock('./sculptor?worker', () => ({
  default: class {
    onmessage?: (e: { data: unknown }) => void;
    constructor() {
      if (!allowed) throw new Error('no workers here');
    }
    postMessage({ which, look }: { which: string; look: Look }) {
      asked.push({ which, grain: look.grain });
      setTimeout(() => this.onmessage?.({ data: [...(which === 'head' ? headParts(look) : bodyParts(look))] }), 0);
    }
  },
}));
const look = (grain: number) => lookOf('someone', false, {}, grain);

describe('sculpting people beside the app', () => {
  beforeEach(() => {
    vi.resetModules();
    asked.length = 0;
    allowed = true;
  });

  it('makes what is needed first, the roughest before the rest, and what may be needed soon last', async () => {
    const { humanParts, sculptAhead, sculpted, whenSculpted } = await import('./people');
    const told = () => new Promise<void>((r) => whenSculpted(r));
    expect(sculptAhead([look(4)])).toBe(true);
    expect(humanParts(look(5))).toBeNull();
    expect(humanParts(look(6))).toBeNull();
    await told();
    expect(sculpted(look(6))?.head.length).toBeGreaterThan(0);
    expect(sculpted(look(4))).toBeNull();
    await told();
    expect(sculpted(look(5))).not.toBeNull();
    await told();
    expect(sculpted(look(4))).not.toBeNull();
    expect(asked.map((a) => a.grain)).toEqual([6, 6, 5, 5, 4, 4]);
    expect(sculptAhead([look(4)])).toBe(false);
  });

  it('does without a worker where there is none', async () => {
    allowed = false;
    const { humanParts, sculptAhead, whenSculpted } = await import('./people');
    expect(sculptAhead([look(5)])).toBe(false);
    expect(humanParts(look(6))).toBeNull();
    await new Promise<void>((r) => whenSculpted(r));
    expect(humanParts(look(6))?.body.length).toBeGreaterThan(0);
    expect(asked).toEqual([]);
  });
});
