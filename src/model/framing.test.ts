import { describe, expect, it } from 'vitest';
import { applyTemplate } from '../templates/apply';
import { getTemplate } from '../templates/registry';
import { cameraFrame } from './cameraView';
import { frameAimDeg } from './framing';
import { applyCameraFocus } from './project';
import type { Item } from './types';

// The camera stands below, looking up the plan (0°); 180° faces it.
const cam = (extra: Item['camera'] = {}): Item => ({ id: 'c', kind: 'camera', pos: { x: 0, y: 300 }, rotationDeg: 0, camera: { focalMm: 50, focusActorId: 'a', ...extra } });
const person = (rotationDeg: number, extra: Partial<Item> = {}): Item => ({ id: 'p', kind: 'person', actorId: 'a', pos: { x: 0, y: 0 }, rotationDeg, ...extra });

/** Where the person's middle lands across the frame: 0 left edge, 1 right edge. */
const across = (c: Item, items: Item[]) => {
  const shot = applyCameraFocus([c, ...items]).find((i) => i.id === c.id)!;
  const pts = cameraFrame(shot, items).shapes.filter((s) => s.id.startsWith('p') && s.kind === 'person').flatMap((s) => s.points.map((q) => q[0]));
  return ((Math.min(...pts) + Math.max(...pts)) / 2 + 1) / 2;
};

describe('rule of thirds', () => {
  it('puts someone looking right on the left third, and the other way round', () => {
    expect(across(cam(), [person(90)])).toBeCloseTo(1 / 3, 1);
    expect(across(cam(), [person(140)])).toBeCloseTo(1 / 3, 1);
    expect(across(cam(), [person(270)])).toBeCloseTo(2 / 3, 1);
    expect(across(cam(), [person(220)])).toBeCloseTo(2 / 3, 1);
  });
  it('holds on any lens and from behind', () => {
    for (const focalMm of [24, 85]) expect(across(cam({ focalMm }), [person(45)])).toBeCloseTo(1 / 3, 1);
  });
  it('centres someone facing the lens, on a green screen, or by choice', () => {
    expect(across(cam(), [person(180)])).toBeCloseTo(0.5, 2);
    expect(across(cam({ centered: true }), [person(90)])).toBeCloseTo(0.5, 2);
    const screen: Item = { id: 's', kind: 'set', catalogId: 'generic.set.green-screen', pos: { x: 0, y: -250 }, rotationDeg: 0 };
    expect(across(cam(), [person(90), screen])).toBeCloseTo(0.5, 2);
  });
  it('goes by who they look at, before they have turned', () => {
    const other: Item = { id: 'o', kind: 'person', actorId: 'b', pos: { x: 200, y: 0 }, rotationDeg: 0 };
    const p = person(270, { lookAtActorId: 'b' });
    expect(frameAimDeg(cam(), p, [p, other])).toBeCloseTo(frameAimDeg(cam(), person(90), []));
  });
  it('never jumps as someone turns towards the lens and past it', () => {
    let last = frameAimDeg(cam(), person(150), []);
    for (let d = 150; d <= 210; d += 1) {
      const now = frameAimDeg(cam(), person(d), []);
      expect(Math.abs(((now - last + 540) % 360) - 180)).toBeLessThan(1);
      last = now;
    }
  });
  it('leaves the presenter templates centred', () => {
    for (const id of ['teleprompter', 'green-screen']) {
      const items = applyTemplate(getTemplate(id)!, { cameras: 2 }, { origin: { x: 0, y: 0 } }).shots[0]!.items;
      expect(items.filter((i) => i.kind === 'camera').every((i) => i.camera?.centered)).toBe(true);
    }
  });
});
