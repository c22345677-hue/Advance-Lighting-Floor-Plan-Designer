import { describe, expect, it } from 'vitest';
import { applyTemplate } from '../templates/apply';
import { listTemplates } from '../templates/registry';
import { aimAt } from './geometry';
import { horizontalFovDeg } from './lens';
import { buildScene3D } from './scene3d';
import { pointInPolygon } from './shadows';
import type { Item, Vec2 } from './types';
import { walkStart, WALK_LENS_MM } from './walkStart';
import { wallPoints } from './walls';

const at = (id: string, kind: Item['kind'], x: number, y: number, extra: Partial<Item> = {}): Item => ({ id, kind, pos: { x, y }, rotationDeg: 0, ...extra });
const start = (items: Item[]) => {
  const solids = buildScene3D(at('walk', 'camera', 0, 0), items, []).solids;
  return { ...walkStart(items, solids, horizontalFovDeg(WALK_LENS_MM)), solids };
};
const off = (s: { pos: Vec2; rotationDeg: number }, p: Vec2) => Math.abs(((aimAt(s.pos, p) - s.rotationDeg + 540) % 360) - 180);
const room = (half: number) => at('room', 'set', 0, 0, { wall: { points: [{ x: -half, y: -half }, { x: half, y: -half }, { x: half, y: half }, { x: -half, y: half }], closed: true } });

describe('where a walk begins', () => {
  it('is behind a single camera and beside it', () => {
    const s = start([at('a', 'person', 0, 0), at('c', 'camera', 0, 300)]);
    expect(s.pos.y).toBeGreaterThan(300);
    expect(Math.abs(s.pos.x)).toBeGreaterThan(60);
    expect(off(s, { x: 0, y: 0 })).toBeLessThan(1);
    expect(off(s, { x: 0, y: 300 })).toBeGreaterThan(8);
  });
  it('follows the side the cameras are on', () => {
    const s = start([at('a', 'person', 0, 0), at('c', 'camera', 300, 50), at('d', 'camera', 300, -50)]);
    expect(s.pos.x).toBeGreaterThan(300);
  });
  it('is off to the side when two cameras face each other', () => {
    const s = start([at('a', 'person', -60, 0), at('b', 'person', 60, 0), at('c', 'camera', -300, 0), at('d', 'camera', 300, 0)]);
    expect(Math.abs(s.pos.x)).toBeLessThan(150);
    expect(s.pos.y).toBeGreaterThan(200);
  });
  it('is at the bottom of the plan without a camera', () => {
    expect(start([at('a', 'person', 0, 0)]).pos.y).toBeGreaterThan(200);
    expect(Number.isFinite(start([]).pos.x)).toBe(true);
  });
  it('stays inside the room', () => {
    const s = start([room(260), at('a', 'person', 0, -50), at('c', 'camera', 0, 200)]);
    expect(pointInPolygon(s.pos, wallPoints(room(230)))).toBe(true);
  });
  it.each(listTemplates().map((t) => [t.id, t] as const))('overlooks the %s template', (_, t) => {
    const r = applyTemplate(t, {}, { origin: { x: 0, y: 0 } });
    const items = [...r.setItems, ...r.shots[0]!.items];
    const s = start(items);
    const seen = items.filter((i) => i.kind === 'person' && off(s, i.pos) < 24);
    expect(seen).toHaveLength(items.filter((i) => i.kind === 'person').length);
    expect(s.solids.some((q) => q.h0 < 165 && pointInPolygon(s.pos, q.points))).toBe(false);
    for (const i of items) if (i.kind === 'person' || i.kind === 'camera') expect(Math.hypot(i.pos.x - s.pos.x, i.pos.y - s.pos.y)).toBeGreaterThan(60);
  });
});
