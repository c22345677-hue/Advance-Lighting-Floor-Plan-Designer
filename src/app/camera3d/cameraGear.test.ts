import { describe, expect, it } from 'vitest';
import { GENERIC } from '../../catalog/generic';
import { buildScene3D } from '../../model/scene3d';
import type { Item } from '../../model/types';
import { applyTemplate } from '../../templates/apply';
import { getTemplate } from '../../templates/registry';
import { cameraModel } from './cameraGear';

const bounds = (h: number, prompt: boolean) => {
  const [lo, hi] = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]];
  for (const m of cameraModel(h, prompt)) {
    expect(m.geometry.positions.every(Number.isFinite) && m.geometry.normals.every(Number.isFinite)).toBe(true);
    m.geometry.positions.forEach((v, k) => {
      lo[k % 3] = Math.min(lo[k % 3]!, v * 100);
      hi[k % 3] = Math.max(hi[k % 3]!, v * 100);
    });
  }
  return { lo, hi };
};

describe('the camera and its teleprompter', () => {
  it('stands on the floor at any height, the prompter reaching out in front', () => {
    for (const h of [110, 150, 220]) for (const p of [false, true]) expect(Math.abs(bounds(h, p).lo[1]!)).toBeLessThan(1.5);
    expect(bounds(150, true).hi[2]! - bounds(150, false).hi[2]!).toBeGreaterThan(15);
    expect(cameraModel(150, true).some((m) => m.stuff === 'pane')).toBe(true);
    expect(cameraModel(150).some((m) => m.stuff === 'pane')).toBe(false);
  });
  it('is on every camera of the teleprompter template, and on no other', () => {
    const cams = (id: string) => {
      const r = applyTemplate(getTemplate(id)!, {}, { origin: { x: 0, y: 0 } });
      const items = r.shots[0]!.items;
      const me: Item = { id: 'me', kind: 'camera', catalogId: GENERIC.camera, pos: { x: 0, y: 900 }, rotationDeg: 0 };
      return buildScene3D(me, items, []).props.filter((p) => p.model === 'camera');
    };
    expect(cams('teleprompter').length).toBeGreaterThan(0);
    expect(cams('teleprompter').every((p) => p.prompter)).toBe(true);
    expect(cams('green-screen').some((p) => p.prompter)).toBe(false);
  });
});
