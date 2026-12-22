import { describe, expect, it } from 'vitest';
import { applyLook, showsLook, takeLook } from './looks';
import { newProject, type SceneDoc } from './project';
import type { Item } from './types';

const light = (id: string, l: Item['light'] = {}): Item => ({ id, kind: 'light', catalogId: 'generic.light.fresnel', pos: { x: 0, y: 0 }, rotationDeg: 0, light: l });
const scene = (items: Item[]): SceneDoc => ({ ...newProject().scenes[0]!, items });

describe('looks', () => {
  it('puts levels, colour and haze back, and leaves places and rigging alone', () => {
    const day = scene([light('a', { intensityPct: 80, cct: 5600, heightCm: 200 })]);
    const look = takeLook({ ...day, haze: 0.2 }, 'l1', 'Day');
    const night: SceneDoc = { ...day, haze: 0.6, items: [{ ...light('a', { intensityPct: 10, cct: 3200, heightCm: 300, gels: [] }), pos: { x: 50, y: 0 }, hidden: true }] };
    expect(showsLook(night, look)).toBe(false);
    const back = applyLook(night, look);
    expect(back.items[0]).toMatchObject({ pos: { x: 50, y: 0 }, light: { intensityPct: 80, cct: 5600, heightCm: 300 } });
    expect(back.items[0]!.hidden).toBeUndefined();
    expect(back.haze).toBe(0.2);
    expect(showsLook(back, look)).toBe(true);
  });
  it('leaves lights added later as they are', () => {
    const look = takeLook(scene([light('a')]), 'l1', 'Day');
    const more = scene([light('a'), light('b', { intensityPct: 33 })]);
    expect(applyLook(more, look).items[1]).toEqual(more.items[1]);
    expect(showsLook(more, look)).toBe(true);
  });
});
