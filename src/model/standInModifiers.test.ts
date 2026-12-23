import { describe, expect, it } from 'vitest';
import { MODIFIERS } from '../catalog/data';
import { modifiersFor } from '../catalog/modifiers';
import { FIXTURES } from '../catalog/data';
import { standInModifiers } from '../catalog/standIns';
import { doorsOf, hasDoors, lightBeamDeg, lightStyle, zoomRange } from './emitter';
import { lightLumens } from './exposure';
import { itemModifiers } from './gear';
import { doorsOnLens, isMainModifier, withAccessory, withCobHead, withMainModifier } from './standInModifiers';
import { lampWatts, lightWatts } from './power';
import type { Item } from './types';

const light = (catalogId: string, props: Item['light'] = {}): Item => ({ id: 'l', kind: 'light', catalogId, pos: { x: 0, y: 0 }, rotationDeg: 30, light: props });

describe('swapping modifiers', () => {
  it('a COB with a reflector gets a softbox: same lamp, level and colour, its own beam', () => {
    const cob = light('generic.light.cob', { intensityPct: 60, gels: ['x'], beamDeg: 30 });
    const soft: Item = { ...cob, ...withCobHead(cob, 'generic.light.cob-softbox') };
    expect(lightStyle(soft)).toBe('cob-softbox');
    expect(lightBeamDeg(soft)).toBe(100);
    expect(soft.light).toMatchObject({ intensityPct: 60, gels: ['x'] });
    expect(lampWatts(soft)).toBe(300);
    expect(lightWatts(soft)).toEqual({ w: 350, estimated: true }); // counted as an LS 300d II
    expect(lightLumens(soft)).toEqual(lightLumens(cob));
    const back: Item = { ...soft, ...withCobHead(soft, 'generic.light.cob') };
    expect(lightBeamDeg(back)).toBe(55);
  });

  it('a COB with a fresnel lens focuses and takes barn doors; a reflector does not', () => {
    const cob = light('generic.light.cob', { intensityPct: 60 });
    expect(standInModifiers(cob.catalogId).some((m) => m.type === 'barndoors')).toBe(false);
    const lens: Item = { ...cob, ...withCobHead(cob, 'generic.light.cob-fresnel') };
    expect(zoomRange(lens)).toEqual([45, 15]);
    expect(lampWatts(lens)).toBe(300);
    expect(hasDoors(lens)).toBe(false);
    const doors = standInModifiers(lens.catalogId).find((m) => m.type === 'barndoors')!;
    const shut: Item = { ...lens, light: { ...withAccessory(lens, doors.id, true), doors: [50, 0, 0, 0] } };
    expect(doorsOf(shut)).toEqual([0.5, 0, 0, 0]);
    // Swapped for a reflector, the doors come off with the lens.
    expect(hasDoors({ ...shut, ...withCobHead(shut, 'generic.light.cob') })).toBe(false);
  });

  it('a real COB light is offered barn doors only while it wears a fresnel lens', () => {
    for (const f of FIXTURES.filter((x) => x.family === 'cob')) {
      const fits = modifiersFor(f, MODIFIERS);
      const offered = (id?: string) => doorsOnLens({ ...light(f.id), light: withMainModifier(light(f.id), id) }, fits).some((m) => m.type === 'barndoors');
      expect(offered()).toBe(false);
      for (const m of fits.filter(isMainModifier)) expect(offered(m.id)).toBe(m.type === 'fresnel');
    }
  });

  it('stand-in panels take plain modifiers, and a grid narrows the beam', () => {
    const p = light('generic.light.led-panel');
    const grid: Item = { ...p, light: withAccessory(p, 'generic.modifier.grid', true) };
    expect(lightBeamDeg(grid)).toBe(40);
    expect(withAccessory(grid, 'generic.modifier.grid', false).modifierIds).toBeUndefined();
    expect(withMainModifier(grid, 'generic.modifier.softbox').modifierIds).toEqual(['generic.modifier.softbox']);
  });

  it('a real light wears one main modifier at a time', () => {
    const f = FIXTURES.find((x) => modifiersFor(x, MODIFIERS).filter(isMainModifier).length > 1)!;
    const [a, b] = modifiersFor(f, MODIFIERS).filter(isMainModifier);
    const one: Item = { ...light(f.id), light: withMainModifier(light(f.id), a!.id) };
    const two: Item = { ...one, light: withMainModifier(one, b!.id) };
    expect(itemModifiers(two).map((m) => m.id)).toEqual([b!.id]);
  });
});
