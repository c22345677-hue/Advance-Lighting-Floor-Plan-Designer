// Which stand carries what: heavy or big lights go on combo stands, the rest on ordinary light
// stands (or a C-stand when they hang from its arm), boards and flags on a C-stand, and frames
// of 6×6 and up on a combo stand at each side.
import { libraryItem } from '../library/items';
import { isDome, modSize } from './emitter';
import { itemFixture, itemLook, itemModifiers, standById } from './gear';
import { rigOf } from './rig';
import type { Item } from './types';

export type StandKind = 'light' | 'c' | 'combo';
export const STAND_NAME: Record<StandKind, string> = { light: 'Light stand', c: 'C-stand', combo: 'Combo stand' };

/** From this weight up a light goes on a combo stand, kg: light stands in the catalogue mostly carry 9–10. */
export const HEAVY_KG = 8;
/** A soft light this wide catches air and pulls on its stand, whatever it weighs, cm. */
const BIG_CM = 120;

/** Typical weight of the stand-in lights, with the modifier that's part of them, kg. */
const STAND_IN_KG: Record<string, number> = {
  cob: 3.5,
  'cob-fresnel': 5.8,
  'cob-softbox': 7,
  'cob-stripbox': 5,
  'cob-lantern': 5,
  'led-panel': 2.5,
  'led-panel-2x1': 4,
  'led-panel-4x1': 6,
  'soft-panel-large': 10,
  'mat-1x1': 1,
  mat: 3,
  'tube-60': 0.5,
  tube: 1,
  fresnel: 4,
  'fresnel-2k': 9,
  'hmi-fresnel': 20,
  'hmi-par': 10,
  leko: 7.5,
  'ring-light': 3,
  pocket: 0.3,
  practical: 1,
  balloon: 9,
  spacelight: 9,
  'air-panel': 7,
};

/** Head and modifiers, kg: from the catalogue, or a fair guess where it has no weight. */
export function lightWeightKg(item: Item): { kg: number; estimated: boolean } {
  const f = itemFixture(item);
  let estimated = !f || f.weightKg == null;
  let kg = f ? (f.weightKg ?? (f.powerW ?? 100) / 130) : (STAND_IN_KG[item.catalogId?.replace('generic.light.', '') ?? ''] ?? 3);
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

/** The stand a light is on: the one picked for it, else by its arm, weight and size. Null: none of its own. */
export function standKind(item: Item): StandKind | null {
  if (!needsStand(item)) return null;
  const picked = standById(item.light?.standId);
  if (picked) return picked.type === 'c-stand' ? 'c' : picked.type === 'light' ? 'light' : 'combo';
  const heavy = lightWeightKg(item).kg >= HEAVY_KG || isBig(item);
  const rig = rigOf(item);
  if (rig) return rig.type === 'c-arm' && !heavy ? 'c' : 'combo';
  return heavy ? 'combo' : 'light';
}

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
