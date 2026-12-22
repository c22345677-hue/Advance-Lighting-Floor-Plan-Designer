import { describe, expect, it } from 'vitest';
import { fixtureById } from './gear';
import { FIXTURES } from '../catalog/data';
import { luxFrom } from './exposure';
import { MEASURED_IDS, measuredCandela, measurementsOf } from './photometrics';
import type { Item, LightProps } from './types';

const light = (catalogId: string, l: LightProps = {}): Item => ({ id: 'L', kind: 'light', catalogId, pos: { x: 0, y: 0 }, rotationDeg: 0, light: { heightCm: 160, ...l } });
const at = (l: Item, m: number) => luxFrom(l, { x: 0, y: -m * 100 }, [l])!.lux;

describe('makers’ measured output', () => {
  it('every measurement belongs to a fixture whose page is listed', () => {
    for (const id of MEASURED_IDS) {
      expect(fixtureById(id), id).toBeTruthy();
      for (const m of measurementsOf(id)) expect(m.source, id).toMatch(/^https:/);
    }
    expect(new Set(FIXTURES.map((f) => f.id)).size).toBe(FIXTURES.length);
  });
  it('the meter reads what the maker measured, bare', () => {
    expect(at(light('aputure.ls-600d-pro'), 3)).toBeCloseTo(2600, -2);
    expect(at(light('aputure.ls-600d-pro'), 6)).toBeCloseTo(650, -1);
    expect(at(light('aputure.ls-600d-pro', { intensityPct: 50 }), 3)).toBeCloseTo(1300, -2);
  });
  it('and with the reflector or lens they tested', () => {
    expect(at(light('aputure.storm-1000c', { modifierIds: ['aputure.storm-1000c-45-reflector'] }), 3)).toBeCloseTo(14200, -2);
    const f = (spotPct: number) => at(light('aputure.ls-600d-pro', { modifierIds: ['aputure.f10-fresnel'], spotPct }), 3);
    expect(f(0)).toBeCloseTo(11440, -2);
    expect(f(100)).toBeCloseTo(29300, -2);
    expect(f(50)).toBeGreaterThan(f(0));
  });
  it('near readings of a tube agree with far ones once its length is allowed for', () => {
    const cd = measuredCandela(light('aputure.infinibar-pb12'))!;
    expect(cd).toBeGreaterThan(600);
    expect(cd).toBeLessThan(850);
  });
  it('through anything they did not measure, it works from the bare light', () => {
    const soft = light('aputure.ls-600d-pro', { modifierIds: ['aputure.lantern-65-cm'] });
    expect(measuredCandela(soft)).toBeNull();
    expect(at(soft, 3)).toBeLessThan(2600);
    expect(at(soft, 3)).toBeGreaterThan(50);
  });
  it('nothing published: none', () => expect(measurementsOf('generic.light.cob')).toEqual([]));
});
