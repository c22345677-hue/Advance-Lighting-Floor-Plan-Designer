import { describe, expect, it } from 'vitest';
import { DEFAULT_RUG_COLOR, RUG_PATTERNS, rugPicture } from './rugs';
import { buildScene3D } from './scene3d';
import type { Item } from './types';

describe('rugs', () => {
  const cam: Item = { id: 'C', kind: 'camera', catalogId: 'generic.camera', pos: { x: 0, y: 400 }, rotationDeg: 0 };
  const rug: Item = { id: 'R', kind: 'prop', catalogId: 'generic.prop.rug', pos: { x: 0, y: 0 }, rotationDeg: 30 };
  it('the camera sees them, in their pattern and colour', () => {
    expect(buildScene3D(cam, [cam, rug], []).rugs).toEqual([{ id: 'R', pos: { x: 0, y: 0 }, rotationDeg: 30, w: 200, d: 300, pattern: 'border', color: DEFAULT_RUG_COLOR }]);
    expect(buildScene3D(cam, [cam, { ...rug, rug: { pattern: 'persian', color: '#8e2f2b' } }], []).rugs[0]).toMatchObject({ pattern: 'persian', color: '#8e2f2b' });
    expect(buildScene3D(cam, [cam, { ...rug, hidden: true }], []).rugs).toEqual([]);
  });
  it.each(RUG_PATTERNS.map(([p]) => p))('%s: opaque, mostly not one flat colour unless solid', (pattern) => {
    for (const [w, d] of [[200, 300], [300, 80], [40, 40]] as const) {
      const p = rugPicture({ pattern, color: '#8e2f2b' }, w, d, 160);
      expect(Math.max(p.width, p.height)).toBeLessThanOrEqual(160);
      expect(p.data.length).toBe(p.width * p.height * 4);
      const reds: number[] = [];
      for (let i = 0; i < p.data.length; i += 4) {
        expect(p.data[i + 3]).toBe(255);
        reds.push(p.data[i]!);
      }
      const mid = reds.reduce((a, b) => a + b, 0) / reds.length;
      const spread = Math.sqrt(reds.reduce((a, b) => a + (b - mid) ** 2, 0) / reds.length);
      if (pattern === 'plain') expect(spread).toBeLessThan(25);
      else expect(spread).toBeGreaterThan(15);
    }
  });
});
