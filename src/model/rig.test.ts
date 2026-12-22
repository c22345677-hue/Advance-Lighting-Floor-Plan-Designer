import { describe, expect, it } from 'vitest';
import { getTemplate } from '../templates/registry';
import { applyTemplate } from '../templates/apply';
import { focusScene, newScene } from './project';
import { armTo, plantStand, rigOf, sideOf, standPos, swingStand } from './rig';
import type { Item, LightProps } from './types';

const lamp = (rig?: LightProps['rig'], rotationDeg = 0): Item => ({ id: 'L', kind: 'light', catalogId: 'generic.light.fresnel', pos: { x: 100, y: 50 }, rotationDeg, light: { rig } });

describe('light on an arm', () => {
  it('has its stand under it without an arm', () => {
    expect(rigOf(lamp())).toBeNull();
    expect(standPos(lamp())).toEqual({ x: 100, y: 50 });
  });
  it('puts the stand to its own left, right or behind to start with', () => {
    const at = (side: 'left' | 'right' | 'behind', rot = 0) => {
      const p = standPos(lamp({ type: 'boom', side, reachCm: 200 }, rot));
      return [Math.round(p.x), Math.round(p.y)];
    };
    expect(at('left')).toEqual([-100, 50]);
    expect(at('right')).toEqual([300, 50]);
    expect(at('behind')).toEqual([100, 250]);
    expect(at('left', 90)).toEqual([100, -150]);
  });
  it('leaves the stand where it is when the light turns, and knows the side it is on', () => {
    const l = plantStand(lamp({ type: 'boom', side: 'left', reachCm: 200 }));
    const turned = { ...l, rotationDeg: 90 };
    expect(standPos(turned)).toEqual(standPos(l));
    expect([sideOf(l), sideOf(turned), sideOf({ ...l, rotationDeg: 30 })]).toEqual(['left', 'behind', null]);
    expect(plantStand(l)).toBe(l);
  });
  it('stretches the arm when either end moves, and takes the stand along at full length', () => {
    const l = plantStand(lamp({ type: 'boom', side: 'left', reachCm: 200 }));
    const to = (pos: { x: number; y: number }) => standPos({ ...l, pos, light: { rig: armTo(l, standPos(l), pos) } });
    // The stand is at (-100, 50).
    expect(to({ x: 150, y: 90 }).x).toBeCloseTo(-100);
    expect(to({ x: 150, y: 90 }).y).toBeCloseTo(50);
    expect(to({ x: 400, y: 50 }).x).toBeCloseTo(50);
    expect(rigOf({ ...l, light: { rig: armTo(l, { x: 100, y: 5000 }) } })!).toMatchObject({ angleDeg: 180, reachCm: 350 });
  });
  it('plants every stand in a scene, and swings it when what carries the light turns', () => {
    const s = focusScene({ ...newScene('x'), items: [lamp({ type: 'boom', side: 'left', reachCm: 200 })] });
    expect(s.items[0]!.light!.rig!.angleDeg).toBe(270);
    expect(standPos(swingStand(s.items[0]!, 90)).y).toBeCloseTo(-150);
  });
  it('keeps the length to what the arm can reach and ignores unknown arms', () => {
    expect(rigOf(lamp({ type: 'c-arm', reachCm: 900 }))!.reachCm).toBe(130);
    expect(rigOf(lamp({ type: 'crane' as never }))).toBeNull();
  });
});

describe('templates with live views', () => {
  it('every dinner single sees its own actor clear of the others', () => {
    for (const actors of [4, 5, 6]) {
      const items = applyTemplate(getTemplate('dinner-table')!, { actors, cameras: 4 }, { origin: { x: 0, y: 0 } }).shots[0]!.items;
      const people = items.filter((i) => i.kind === 'person');
      const locked = items.filter((i) => i.camera?.focusActorId).map((c) => ({ c, on: people[Number(c.camera!.focusActorId!.slice(1))]! }));
      expect(new Set(locked.map((x) => x.on.id)).size).toBe(3);
      for (const { c, on } of locked.slice(0, 2)) {
        const [vx, vy] = [on.pos.x - c.pos.x, on.pos.y - c.pos.y];
        const len = Math.hypot(vx, vy);
        for (const q of people) {
          if (q === on || ((q.pos.x - c.pos.x) * vx + (q.pos.y - c.pos.y) * vy) / len > len) continue;
          expect(Math.abs((q.pos.x - c.pos.x) * vy - (q.pos.y - c.pos.y) * vx) / len).toBeGreaterThan(25);
        }
      }
    }
  });
});
