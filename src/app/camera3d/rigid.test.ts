import { describe, expect, it } from 'vitest';
import { buildScene3D } from '../../model/scene3d';
import type { Item, Vec2 } from '../../model/types';
import { rigids, shift } from './rigid';

describe('things that only moved', () => {
  it('works out the turn and move that bring something from one place to another', () => {
    const s = shift({ pos: { x: 100, y: 0 }, deg: 0 }, { pos: { x: 50, y: 20 }, deg: 90 });
    // Turned clockwise round the origin it's at (0, 100).
    expect(s.deg).toBe(90);
    expect(s.by.x).toBeCloseTo(50);
    expect(s.by.y).toBeCloseTo(-80);
  });

  const cam: Item = { id: 'C', kind: 'camera', catalogId: 'generic.camera', pos: { x: 0, y: 400 }, rotationDeg: 0 };
  const rug = (pos: Vec2, rotationDeg: number, more: Partial<Item> = {}): Item => ({ id: 'R', kind: 'prop', catalogId: 'generic.prop.rug', pos, rotationDeg, ...more });
  const of = (i: Item) => rigids(buildScene3D(cam, [cam, i], [])).get('rug R')!;
  it('looks the same wherever it stands, but not when it changed itself', () => {
    const a = of(rug({ x: 0, y: 0 }, 0));
    const b = of(rug({ x: 33.3, y: -71 }, 25));
    expect(b.key).toBe(a.key);
    expect(b.at).toEqual({ pos: { x: 33.3, y: -71 }, deg: 25 });
    expect(of(rug({ x: 0, y: 0 }, 0, { rug: { pattern: 'persian', color: '#8e2f2b' } })).key).not.toBe(a.key);
  });
  const light = (pos: Vec2, rotationDeg: number, heightCm = 200): Item => ({ id: 'L', kind: 'light', catalogId: 'generic.light.cob', pos, rotationDeg, light: { heightCm } }) as Item;
  const lamp = (i: Item) => [...rigids(buildScene3D(cam, [cam, i], []))].filter(([n]) => n === 'light L').map(([, r]) => r)[0];
  it('knows a light that was moved and turned, and one that was raised', () => {
    const a = lamp(light({ x: 0, y: 0 }, 0));
    if (!a) throw new Error('no light');
    expect(lamp(light({ x: 120, y: 45 }, 77))!.key).toBe(a.key);
    expect(lamp(light({ x: 0, y: 0 }, 0, 240))!.key).not.toBe(a.key);
  });
});
