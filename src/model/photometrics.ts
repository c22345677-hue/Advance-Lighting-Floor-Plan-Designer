// What the makers measured: lux on the beam's axis at a stated distance, at full output and
// daylight (or the nearest white they give), bare and with the reflectors and lenses they
// tested. The numbers are in catalog/photometrics.json; each comes from the page given with it,
// or else the one listed first in the fixture's `sources`. Where there's nothing published the meter estimates from wattage.
import table from '../../catalog/photometrics.json';
import type { ModifierType } from '../catalog/schema';
import { lightBeamDeg, zoomRange } from './emitter';
import { fixtureById, itemFixture, itemModifiers } from './gear';
import type { Item } from './types';

export type MeasuredWith = 'bare' | 'reflector' | 'fresnel-flood' | 'fresnel-spot' | 'flood' | 'spot';
export interface Measurement {
  with: MeasuredWith;
  /** Beam angle, when it's stated. */
  deg: number | null;
  lux: number;
  distM: number;
  source: string;
}

const BY_ID = new Map<string, Measurement[]>();
for (const [id, w, deg, lux, distM, url] of table as unknown as [string, MeasuredWith, number | null, number, number, string?][]) {
  BY_ID.set(id, [...(BY_ID.get(id) ?? []), { with: w, deg, lux, distM, source: url ?? fixtureById(id)?.sources[0] ?? '' }]);
}
export const measurementsOf = (fixtureId: string | undefined): Measurement[] => BY_ID.get(fixtureId ?? '') ?? [];
export const MEASURED_IDS = [...BY_ID.keys()];

/** Don't change what comes out of the front (doors are worked out on their own). */
const NEUTRAL: ModifierType[] = ['barndoors', 'adapter'];

/**
 * Candela on the axis from a lux reading. Close to a big panel or a long tube light falls off
 * slower than the square of the distance, so readings taken there are put right for its size.
 */
function candela(m: Measurement, light: Item): number {
  const f = itemFixture(light);
  const d = m.distM;
  const sides = [f?.sizeCm?.l, f?.sizeCm?.w, f?.sizeCm?.h].map((v) => (v ?? 0) / 100).sort((a, b) => b - a);
  const [long, short] = [sides[0]!, sides[1]!];
  if (f?.family === 'tube' && long > 0) {
    const h = long / 2;
    return (m.lux * long * d) / ((h * d) / (d * d + h * h) + Math.atan(h / d));
  }
  const soft = f?.family === 'panel' || f?.family === 'mat' || f?.family === 'inflatable';
  // Lit by lenses into a narrow beam, a panel doesn't glow evenly: only soft ones are put right.
  return m.lux * (d * d + (soft && (m.deg ?? 120) > 40 ? (long * short) / Math.PI : 0));
}

const blend = (a: number, b: number, t: number) => a * (b / a) ** Math.min(1, Math.max(0, t));

/** Candela on the axis at full output as the light is set up now, when the maker measured it that way. */
export function measuredCandela(light: Item): number | null {
  const all = measurementsOf(light.catalogId);
  if (!all.length) return null;
  const get = (w: MeasuredWith) => all.find((m) => m.with === w);
  const cd = (m: Measurement | undefined) => (m ? candela(m, light) : null);
  const mods = itemModifiers(light).filter((m) => !NEUTRAL.includes(m.type));
  if (mods.length > 1) return null;
  const mod = mods[0];
  // Focused by a lens: between the flood and spot readings, by how far it's spotted in.
  const between = (flood: Measurement | undefined, spot: Measurement | undefined, zoom: [number, number] | null) => {
    if (!flood || !spot) return null;
    const z = zoom ?? [flood.deg ?? 45, spot.deg ?? 15];
    return blend(candela(flood, light), candela(spot, light), (z[0] - lightBeamDeg(light)) / Math.max(1, z[0] - z[1]));
  };
  if (!mod) {
    if (get('flood')) return between(get('flood'), get('spot'), zoomRange(light));
    // A beam angle set by hand isn't what they measured.
    return light.light?.beamDeg ? null : cd(get('bare'));
  }
  if (light.light?.beamDeg && mod.type !== 'fresnel') return null;
  if (mod.type === 'fresnel') return between(get('fresnel-flood'), get('fresnel-spot'), zoomRange(light));
  if (mod.type === 'reflector') {
    const refl = all.filter((m) => m.with === 'reflector');
    const named = /(\d+(?:\.\d+)?)\s*°/.exec(mod.model);
    // Named by its angle: only the reading for that reflector. Otherwise the widest they tested.
    if (named) return cd(refl.find((m) => m.deg != null && Math.abs(m.deg - Number(named[1])) <= 3));
    return cd([...refl].sort((a, b) => (b.deg ?? 0) - (a.deg ?? 0))[0]);
  }
  return null;
}

/** The bare light's candela and beam, for working out what it gives through anything else. */
export function measuredBare(light: Item): { candela: number; deg: number } | null {
  const m = measurementsOf(light.catalogId).find((x) => x.with === 'bare' || x.with === 'flood');
  if (!m) return null;
  const bare: Item = { ...light, light: { ...light.light, modifierIds: undefined, beamDeg: undefined, spotPct: undefined, skirt: undefined } };
  return { candela: candela(m, light), deg: m.deg ?? lightBeamDeg(bare) };
}
