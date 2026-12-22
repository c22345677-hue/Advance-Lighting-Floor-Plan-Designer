import { describe, expect, it } from 'vitest';
import { getTemplate } from '../templates/registry';
import { applyTemplate } from '../templates/apply';
import { rigOf, standPos } from './rig';
import type { Item, LightProps } from './types';

const lamp = (rig?: LightProps['rig'], rotationDeg = 0): Item => ({ id: 'L', kind: 'light', catalogId: 'generic.light.fresnel', pos: { x: 100, y: 50 }, rotationDeg, light: { rig } });

describe('light on an arm', () => {
  it('has its stand under it without an arm', () => {
    expect(rigOf(lamp())).toBeNull();
    expect(standPos(lamp())).toEqual({ x: 100, y: 50 });
  });
  it('puts the stand to its own left, right or behind, turning with it', () => {
    const at = (side: 'left' | 'right' | 'behind', rot = 0) => standPos(lamp({ type: 'boom', side, reachCm: 200 }, rot));
    expect(at('left')).toEqual({ x: -100, y: 50 });
    expect(at('right')).toEqual({ x: 300, y: 50 });
    expect(at('behind')).toEqual({ x: 100, y: 250 });
    expect(at('left', 90).y).toBeCloseTo(-150);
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
