import { describe, expect, it } from 'vitest';
import { carriedTo, carrier, holdAt, itemOf, type Aim } from './carry';
import type { Item } from './types';

const at = (id: string, kind: Item['kind'], x: number, y: number, extra: Partial<Item> = {}): Item => ({ id, kind, pos: { x, y }, rotationDeg: 0, ...extra });
const aim: Aim = { pos: { x: 0, y: 0 }, rotationDeg: 0, pitchDeg: -10 };

describe('carrying things on a walk', () => {
  it('finds whose piece it is', () => {
    const items = [at('w', 'set', 0, 0), at('f', 'grip', 0, 0)];
    expect(itemOf('f-stand', items)?.id).toBe('f');
    expect(itemOf('w#2', items)?.id).toBe('w');
    expect(itemOf('gone', items)).toBeNull();
  });
  it('stays where it is until the aim moves, then goes along with it', () => {
    const h = holdAt(aim, { x: 40, y: -300 });
    const still = carriedTo(h, aim);
    expect(still.x).toBeCloseTo(40);
    expect(still.y).toBeCloseTo(-300);
    const round = carriedTo(h, { ...aim, rotationDeg: 90 });
    expect(round.x).toBeCloseTo(300);
    expect(round.y).toBeCloseTo(40);
    const far = (p: number) => Math.hypot(...(Object.values(carriedTo(h, { ...aim, pitchDeg: p })) as [number, number]));
    expect(far(0)).toBeGreaterThan(far(-10));
    expect(far(-30)).toBeLessThan(far(-10));
    // Never out of reach or underfoot, whatever the aim.
    expect(far(85)).toBeLessThanOrEqual(1500);
    expect(far(-85)).toBeGreaterThanOrEqual(59);
    const walked = carriedTo(h, { ...aim, pos: { x: 100, y: 0 } });
    expect(walked.x).toBeCloseTo(140);
  });
  it('moves what hangs together, together', () => {
    const cart = at('cart', 'set', 0, 0);
    const box = at('box', 'set', 50, 0, { attachedTo: { to: 'cart', offset: { x: 50, y: 0 }, rotDeg: 0 } });
    const p = carrier(box, [cart, box], 'standing')({ x: 60, y: 10 });
    expect(p.get('cart')?.pos).toEqual({ x: 10, y: 10 });
    expect(p.get('box')?.pos).toEqual({ x: 60, y: 10 });
  });
  it('puts someone on a chair and takes them off again', () => {
    const chair = at('chair', 'set', 300, 0, { catalogId: 'generic.prop.chair' });
    const who = at('a', 'person', 0, 0, { pose: 'seated' });
    const go = carrier(who, [chair, who], 'seated');
    expect(go({ x: 300, y: 0 }).get('a')?.onProp?.to).toBe('chair');
    const off = go({ x: 0, y: 200 }).get('a')!;
    expect(off.onProp).toBeUndefined();
    expect(off.pos).toEqual({ x: 0, y: 200 });
  });
  it('slides a door along its wall, never off it', () => {
    const wall = at('w', 'set', 0, 0, { wall: { points: [{ x: -300, y: 0 }, { x: 300, y: 0 }], closed: false } });
    const door = at('d', 'set', 0, 0, { catalogId: 'generic.set.door', inWall: { wallId: 'w' } as Item['inWall'] });
    const p = carrier(door, [wall, door], 'standing')({ x: 120, y: 90 }).get('d')!;
    expect(p.pos!.x).toBeCloseTo(120);
    expect(p.pos!.y).toBeCloseTo(0);
  });
});
