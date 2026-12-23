import { describe, expect, it } from 'vitest';
import { sceneCounts } from './equipment';
import { BACKDROP_ID, BACKDROP_PATTERNS, backdropOf, backdropPicture, barStands, CHROMA_BLUE, CHROMA_GREEN, isChroma, REPEAT_CM } from './backdrops';
import { dragToPole } from './goalPost';
import { buildScene3D } from './scene3d';
import { occluders } from './shadows';
import type { Item } from './types';

const drop = (backdrop: Item['backdrop'] = {}, more: Partial<Item> = {}): Item => ({ id: 'b', kind: 'grip', catalogId: BACKDROP_ID, pos: { x: 0, y: 0 }, rotationDeg: 0, backdrop, ...more });
const cam: Item = { id: 'c', kind: 'camera', catalogId: 'generic.camera', pos: { x: 0, y: 400 }, rotationDeg: 0 };

describe('backdrops', () => {
  it('is 10 × 10 ft over the stands, with one more stand every few metres', () => {
    expect(barStands(272)).toEqual([-150, 150]);
    expect(barStands(600)).toHaveLength(3);
    expect(backdropOf(drop())).toMatchObject({ h: 300, w: 272, paper: true });
  });
  it('is a key screen in plain chroma green or blue only', () => {
    expect(isChroma(drop({ color: CHROMA_GREEN }))).toBe(true);
    expect(isChroma(drop({ color: CHROMA_BLUE }))).toBe(true);
    expect(isChroma(drop({ color: CHROMA_GREEN, pattern: 'brick' }))).toBe(false);
    expect(isChroma(drop({ color: CHROMA_GREEN, bare: true }))).toBe(false);
  });
  it('takes no lights', () => {
    const light: Item = { id: 'l', kind: 'light', catalogId: 'generic.light.cob', pos: { x: 0, y: 80 }, rotationDeg: 0, light: {} };
    expect(dragToPole(light, { x: 0, y: 5 }, [drop(), light])).toBeNull();
  });
  it('stops light with paper on it, not without', () => {
    expect(occluders([drop()])).toMatchObject([{ heightCm: 300 }]);
    expect(occluders([drop({ bare: true })])).toEqual([]);
    const on = buildScene3D(cam, [cam, drop({ color: CHROMA_GREEN })], []);
    expect(on.backdrops).toMatchObject([{ color: CHROMA_GREEN, w: 272, h: 300, sweep: 100 }]);
    expect(on.solids.every((s) => s.unseen)).toBe(true);
    expect(on.props).toMatchObject([{ model: 'backdrop' }]);
    const bare = buildScene3D(cam, [cam, drop({ bare: true })], []);
    expect(bare.backdrops).toEqual([]);
    expect(bare.props).toMatchObject([{ model: 'backdrop' }]);
  });
  it('is listed as its stands and its roll', () => {
    const names = [...sceneCounts({ setItems: [], items: [drop({ color: CHROMA_GREEN })] } as unknown as Parameters<typeof sceneCounts>[0]).values()].map((l) => (l as { name?: string; info?: { name: string } }).name ?? (l as unknown as { info: { name: string } }).info.name);
    expect(names).toEqual(['Backdrop stand set 3 m', 'Backdrop roll 2.72 m, chroma green', 'Sandbag']);
  });
  it.each(BACKDROP_PATTERNS.map(([p]) => p))('%s repeats without a seam', (pattern) => {
    if (pattern === 'glow') return;
    const at = (x: number) => backdropPicture({ pattern, color: '#808080' }, x, 8, x / 2).data;
    const [one, two] = [at(REPEAT_CM), at(REPEAT_CM * 2)];
    // The first pixels of the second repeat are those of the first (bar the fine weave).
    for (let i = 0; i < 40; i++) expect(Math.abs(two[(REPEAT_CM / 2) * 4 + i]! - one[i]!)).toBeLessThan(16);
  });
});
