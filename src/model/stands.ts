// Which stand carries what. Lights go on the first stand that takes their weight and reaches their
// height: a light stand, then two- and three-step combos, a wind-up, and a Long John Silver. Boards
// and flags are on a C-stand, and frames of 6×6 and up on a combo stand at each side.
import { countedAs } from './power';
import { libraryItem } from '../library/items';
import { isDome, modSize } from './emitter';
import { itemFixture, itemLook, itemModifiers, standById } from './gear';
import type { Stand } from '../catalog/schema';
import { rigOf, RIGS } from './rig';
import { lightHeightCm } from './shadows';
import type { Item } from './types';

export type StandKind = 'low' | 'light' | 'c' | 'low-combo' | 'combo' | 'combo3' | 'low-windup' | 'windup' | 'long-john' | 'jumbo' | 'hi-hi';

/**
 * What each stand is rated for, from the Matthews (2018) and Kupo (2025) catalogues and Avenger's site, for a common one of its kind: `kg` at
 * most, and the lowest and highest it goes, cm.
 */
export const STAND_SPECS: Record<StandKind, { name: string; kg: number; min: number; max: number }> = {
  low: { name: 'Low stand', kg: 10, min: 50, max: 175 }, // Matthews Mini Preemie and Preemie Baby
  light: { name: 'Light stand', kg: 11, min: 107, max: 353 }, // Matthews Kit stand, triple riser
  c: { name: 'C-stand', kg: 10, min: 76, max: 321 }, // Matthews 20" and 40" C-stands
  combo: { name: 'Two-step combo stand', kg: 40, min: 126, max: 345 }, // Matthews Hollywood Combo, double riser
  combo3: { name: 'Three-step combo stand', kg: 30, min: 138, max: 450 }, // Matthews Hollywood Combo, triple riser
  windup: { name: 'Wind-up stand', kg: 80, min: 196, max: 386 }, // Kupo 484 (Avenger's Super Wind Up 40 is the same)
  'long-john': { name: 'Long John Silver stand', kg: 120, min: 177, max: 570 }, // Avenger B7057FF
  jumbo: { name: 'Jumbo stand', kg: 70, min: 230, max: 610 }, // Kupo 756M
  'hi-hi': { name: 'Hi-hi roller stand', kg: 40, min: 214, max: 632 }, // Matthews Hi-Hi Overhead
  'low-combo': { name: 'Low boy combo stand', kg: 33, min: 85, max: 194 }, // Matthews Low Boy Combo
  'low-windup': { name: 'Low wind-up stand', kg: 80, min: 156, max: 270 }, // Kupo 485
};
export const STAND_NAME = Object.fromEntries(Object.entries(STAND_SPECS).map(([k, v]) => [k, v.name])) as Record<StandKind, string>;

/** Tried in this order. */
const HEAVY: readonly StandKind[] = ['combo', 'combo3', 'windup', 'long-john', 'jumbo', 'hi-hi', 'low-combo', 'low-windup'];
const SMALL: readonly StandKind[] = ['light', 'combo3', 'hi-hi', 'low'];
const ON_ARM: readonly StandKind[] = ['c', 'combo', 'combo3', 'hi-hi'];

/** How high lights go, cm: as far as the tallest stand. */
export const LIGHT_HEIGHT_CM = [20, 630] as const;

/** The arms themselves, kg. */
const ARM_KG = { 'c-arm': 1.5, boom: 5, menace: 10 } as const;

/** From this weight up a light goes on a combo stand, kg: light stands in the catalogue mostly carry 9–10. */
export const HEAVY_KG = 8;
/** A soft light this wide catches air and pulls on its stand, whatever it weighs, cm. */
const BIG_CM = 120;

/** Typical weight of the stand-in lights with no real one of their kind in the catalogue, kg. */
const STAND_IN_KG: Record<string, number> = {
  fresnel: 4,
  'fresnel-2k': 9,
  'hmi-fresnel': 20,
  'hmi-par': 10,
  leko: 7.5,
  balloon: 9,
  spacelight: 9,
};

/** What's on the COB stand-ins' heads, kg. */
const BUILT_ON_KG: Record<string, number> = { 'cob-softbox': 2.2, 'cob-stripbox': 1.5, 'cob-lantern': 1.5 };
/** A stand-in light by itself, kg: what the real light it's counted as weighs (see power.ts), else typical for its kind. */
export function standInKg(item: Item): number {
  const id = item.catalogId?.replace('generic.light.', '') ?? '';
  const kg = countedAs(item)?.weightKg;
  return kg != null ? kg + (BUILT_ON_KG[id] ?? 0) : (STAND_IN_KG[id] ?? 3);
}

/** Head and modifiers, kg: from the catalogue, or a fair guess where it has no weight. */
export function lightWeightKg(item: Item): { kg: number; estimated: boolean } {
  const f = itemFixture(item);
  let estimated = !f || f.weightKg == null;
  let kg = f ? (f.weightKg ?? (f.powerW ?? 100) / 130) : standInKg(item);
  for (const m of itemModifiers(item)) {
    if (m.weightKg == null) estimated = true;
    kg += m.weightKg ?? (m.type === 'softbox' || m.type === 'lantern' ? 2 : 0.7);
  }
  return { kg: Math.round(kg * 10) / 10, estimated };
}

/** Lights that sit on a table or set, not a stand: practicals, bulbs and pocket lights; a space light hangs from the ceiling. */
export function needsStand(item: Item): boolean {
  if (item.light?.onPole) return false;
  if (rigOf(item)) return true;
  const f = itemFixture(item);
  if (f) return f.family !== 'bulb' && f.family !== 'pocket';
  return item.catalogId !== 'generic.light.practical' && item.catalogId !== 'generic.light.spacelight';
}

/** Deep, wide lights: big softboxes, domes and inflatables (a mat is wide but weighs and catches next to nothing). */
function isBig(item: Item): boolean {
  const { w, d, shape } = itemLook(item);
  if (shape === 'inflatable' && Math.min(w, d) >= BIG_CM) return true;
  return itemModifiers(item).some((m) => (m.type === 'softbox' || m.type === 'dome' || isDome(m)) && (modSize(m, w)?.w ?? 0) >= BIG_CM);
}

/** What the stand has to carry, kg: the light, and its arm with the counterweight that balances it. */
function loadKg(item: Item): number {
  const { kg } = lightWeightKg(item);
  const rig = rigOf(item);
  if (!rig) return kg;
  return Math.round((kg + ARM_KG[rig.type] + (rig.type === 'c-arm' ? 0 : (kg * rig.reachCm) / rig.tailCm)) * 10) / 10;
}

/** How high the stand goes up, cm: to the light, or to where a climbing arm is clamped on it. */
function reachUpCm(item: Item): number {
  const h = lightHeightCm(item);
  const rig = rigOf(item);
  return rig ? h - Math.max(0, Math.min(rig.reachCm * RIGS[rig.type].slope, h - 100)) : h;
}

export interface StandPlan {
  kind: StandKind;
  name: string;
  /** What it's rated for, and how high it goes (null: not in the catalogue). */
  maxKg: number | null;
  maxCm: number | null;
  loadKg: number;
  estimated: boolean;
  /** The model picked for it, while it carries the light and reaches its height. */
  picked?: Stand;
  /** The model picked for it, when it doesn't: why not. */
  unfit?: { stand: Stand; why: 'heavy' | 'tall' | 'low' };
  /** Not even the best stand does it. */
  short?: 'heavy' | 'tall' | 'low';
}

/** What a stand from the catalogue looks like. */
function looksLike(s: Stand): StandKind {
  if (s.type === 'c-stand') return 'c';
  if (/long john/i.test(s.model)) return 'long-john';
  if (/jumbo/i.test(s.model) && (s.maxHeightCm ?? 0) > 400) return 'jumbo';
  if (s.type === 'base') return 'low-combo';
  if (s.type === 'wind-up') return (s.minHeightCm ?? 170) < 155 ? 'low-windup' : 'windup';
  const max = s.maxHeightCm ?? 300;
  if (s.type === 'light') return max < 180 ? 'low' : 'light';
  return max < 200 ? 'low-combo' : max > 500 ? 'hi-hi' : max > 380 ? 'combo3' : 'combo';
}

/** The stand a light is on: the one picked for it, else the first that takes its weight, size, arm and height. Null: none of its own. */
export function standPlan(item: Item): StandPlan | null {
  if (!needsStand(item)) return null;
  const { kg, estimated } = lightWeightKg(item);
  const load = loadKg(item);
  const up = reachUpCm(item);
  const misfit = (s: { kg: number | null; min: number | null; max: number | null }) =>
    s.kg != null && load > s.kg ? 'heavy' : s.max != null && up > s.max ? 'tall' : s.min != null && up < s.min ? 'low' : undefined;
  const stand = standById(item.light?.standId);
  const why = stand && misfit({ kg: stand.loadCapacityKg, min: stand.minHeightCm, max: stand.maxHeightCm });
  if (stand && !why) return { kind: looksLike(stand), name: `${stand.brand} ${stand.model}`, maxKg: stand.loadCapacityKg, maxCm: stand.maxHeightCm, loadKg: load, estimated, picked: stand };
  const rig = rigOf(item);
  const heavy = kg >= HEAVY_KG || isBig(item) || (!!rig && rig.type !== 'c-arm');
  const list = heavy ? HEAVY : rig ? ON_ARM : SMALL;
  const off = (k: StandKind) => Math.max(up - STAND_SPECS[k].max, STAND_SPECS[k].min - up, 0);
  // None fits: the one that comes nearest to the height among those that carry it.
  const strong = list.filter((k) => load <= STAND_SPECS[k].kg);
  const kind = strong.find((k) => !off(k)) ?? [...strong].sort((a, b) => off(a) - off(b))[0] ?? 'long-john';
  const spec = STAND_SPECS[kind];
  return { kind, name: spec.name, maxKg: spec.kg, maxCm: spec.max, loadKg: load, estimated, unfit: stand && why ? { stand, why } : undefined, short: misfit(spec) };
}

export const standKind = (item: Item): StandKind | null => standPlan(item)?.kind ?? null;

/** The stands a board, flag or frame comes with. */
export function gripStands(item: Item): { kind: 'c' | 'combo'; count: 1 | 2 } | null {
  if (item.kind !== 'grip') return null;
  const lib = libraryItem(item.catalogId);
  switch (lib?.shape) {
    case 'flag':
    case 'polyboard':
    case 'mirror':
      return { kind: 'c', count: 1 };
    case 'frame':
      // A V-flat stands by itself.
      if (lib.id.endsWith('vflat')) return null;
      return itemLook(item).w >= 170 ? { kind: 'combo', count: 2 } : { kind: 'c', count: 1 };
    default:
      return null;
  }
}
