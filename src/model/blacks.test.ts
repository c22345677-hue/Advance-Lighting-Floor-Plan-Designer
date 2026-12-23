import { describe, expect, it } from 'vitest';
import { blackCloth, clothHeights, clothSpan, isBlack, takesFloppy } from './blacks';
import { itemLook } from './gear';
import { buildScene3D, WALL_HEIGHT_CM } from './scene3d';
import type { Item } from './types';

const flag = (id: string, grip?: Item['grip']): Item => ({ id: 'f', kind: 'grip', catalogId: `generic.grip.${id}`, pos: { x: 0, y: 0 }, rotationDeg: 0, grip });

describe('black flags', () => {
  it('turn on their stand: the plan shows the side they cover', () => {
    expect(itemLook(flag('flag')).w).toBe(90);
    expect(itemLook(flag('flag', { turn: 'vertical' })).w).toBe(60);
    expect(itemLook(flag('flag', { turn: 'diagonal' })).w).toBe(106);
    expect(itemLook(flag('flag', { turn: 'nonsense' as never })).w).toBe(90);
  });
  it('a 4×4 opens to a 4×8, standing unless laid down', () => {
    for (const f of [flag('floppy', { floppy: true }), flag('frame-4x4', { fabric: 'solid', floppy: true })]) {
      expect(clothSpan(blackCloth(f)!)).toEqual({ across: 120, up: 240 });
      expect(itemLook({ ...f, grip: { ...f.grip, turn: 'horizontal' } }).w).toBe(240);
    }
    expect(takesFloppy(flag('flag'))).toBe(false);
    expect(itemLook(flag('flag', { floppy: true })).w).toBe(90);
  });
  it('a frame counts only with a black in it', () => {
    expect(isBlack(flag('frame-4x4'))).toBe(false);
    expect(isBlack(flag('frame-4x4', { fabric: 'silk' }))).toBe(false);
    expect(isBlack(flag('frame-6x6', { fabric: 'solid' }))).toBe(false);
  });
  it('fits under the ceiling whichever way, and only 4×4s show a frame', () => {
    for (const id of ['flag-18x24', 'flag', 'cutter', 'floppy'])
      for (const turn of ['horizontal', 'vertical', 'diagonal'] as const) {
        const c = blackCloth(flag(id, { turn, floppy: true }))!;
        const [h0, h1] = clothHeights(c, WALL_HEIGHT_CM);
        expect(h0).toBeGreaterThanOrEqual(5);
        expect(h1).toBeLessThan(WALL_HEIGHT_CM);
        expect(c.edge).toBe(id === 'floppy');
      }
  });
  it('is one model in the camera view, whose cloth and stand agree', () => {
    const cam: Item = { id: 'c', kind: 'camera', catalogId: 'generic.camera', pos: { x: 0, y: 300 }, rotationDeg: 0 };
    const d = buildScene3D(cam, [cam, flag('frame-4x4', { fabric: 'solid', floppy: true })], []);
    expect(d.props.map((p) => p.model)).toEqual(['flag-stand']);
    expect(d.solids.every((s) => s.unseen)).toBe(true);
  });
});
