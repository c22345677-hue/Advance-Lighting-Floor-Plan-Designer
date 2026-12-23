import { describe, expect, it } from 'vitest';
import { flagCloth, clothHeights, clothSpan, flagName, isFlag, isFloppy } from './blacks';
import { netPass } from './exposure';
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
  it('a floppy is a 4×8, hanging unless laid down, and a 4×4 flag is not one', () => {
    for (const f of [flag('floppy'), flag('floppy', { floppy: true }), flag('frame-4x4', { fabric: 'solid', floppy: true })]) {
      expect(clothSpan(flagCloth(f)!)).toEqual({ across: 120, up: 240 });
      expect(itemLook({ ...f, grip: { ...f.grip, turn: 'horizontal' } }).w).toBe(240);
    }
    expect(clothSpan(flagCloth(flag('floppy', { floppy: false }))!)).toEqual({ across: 120, up: 120 });
    expect(clothSpan(flagCloth(flag('flag-4x4'))!)).toEqual({ across: 120, up: 120 });
    expect([isFloppy(flag('flag')), isFloppy(flag('flag-4x4')), isFloppy(flag('floppy'))]).toEqual([false, false, true]);
    expect(itemLook(flag('flag', { floppy: true })).w).toBe(90);
  });
  it('a frame counts with a black, a net or a silk in it', () => {
    expect(isFlag(flag('frame-4x4'))).toBe(false);
    expect(isFlag(flag('frame-4x4', { fabric: 'silk' }))).toBe(true);
    expect(isFlag(flag('frame-4x4', { fabric: '250' }))).toBe(false);
    expect(isFlag(flag('frame-6x6', { fabric: 'solid' }))).toBe(false);
  });
  it('fits under the ceiling whichever way, and only 4×4s show a frame', () => {
    for (const id of ['flag-18x24', 'flag', 'flag-4x4', 'cutter', 'floppy'])
      for (const turn of ['horizontal', 'vertical', 'diagonal'] as const) {
        const c = flagCloth(flag(id, { turn, floppy: true }))!;
        const [h0, h1] = clothHeights(c, WALL_HEIGHT_CM);
        expect(h0).toBeGreaterThanOrEqual(5);
        expect(h1).toBeLessThan(WALL_HEIGHT_CM);
        expect(c.edge).toBe(id === 'floppy' || id === 'flag-4x4');
      }
  });
  it('nets and silks wear their colour, black and white none', () => {
    const colour = (id: string, grip?: Item['grip']) => flagCloth(flag(id, grip))!.binding;
    expect([colour('net-single'), colour('net-double'), colour('silk')]).toEqual(['green', 'red', 'yellow']);
    expect(colour('flag', { fabric: 'net-double' })).toBe('red');
    expect([colour('flag'), colour('flag', { fabric: 'ultrabounce' }), colour('cookie')]).toEqual([undefined, undefined, undefined]);
  });
  it('goes by its cloth and size', () => {
    expect(flagName(flag('flag'))).toBe('Flag 24×36');
    expect(flagName(flag('cutter', { size: '10×42' }))).toBe('Cutter 10×42');
    expect(flagName(flag('flag-4x4'))).toBe('Flag 4×4');
    expect(flagName(flag('floppy'))).toBe('Floppy 4×8');
    expect(flagName(flag('net-double', { size: '18×24' }))).toBe('Double net 18×24');
    expect(flagName(flag('flag', { size: '10″', fabric: 'net-single' }))).toBe('Single net dot 10″');
  });
  it('a net takes some of the light, from its own side of the plan only', () => {
    const net = { ...flag('net-double'), pos: { x: 0, y: 100 } };
    expect(netPass({ x: 0, y: 0 }, { x: 0, y: 200 }, [net])).toBe(0.5);
    expect(netPass({ x: 0, y: 0 }, { x: 0, y: 90 }, [net])).toBe(1);
    expect(netPass({ x: 100, y: 0 }, { x: 100, y: 200 }, [net])).toBe(1);
    expect(netPass({ x: 0, y: 0 }, { x: 0, y: 200 }, [{ ...net, rotationDeg: 90 }])).toBe(1);
  });
  it('is one model in the camera view, whose cloth and stand agree', () => {
    const cam: Item = { id: 'c', kind: 'camera', catalogId: 'generic.camera', pos: { x: 0, y: 300 }, rotationDeg: 0 };
    const d = buildScene3D(cam, [cam, flag('frame-4x4', { fabric: 'solid', floppy: true })], []);
    expect(d.props.map((p) => p.model)).toEqual(['flag-stand']);
    expect(d.solids.every((s) => s.unseen)).toBe(true);
  });
});
