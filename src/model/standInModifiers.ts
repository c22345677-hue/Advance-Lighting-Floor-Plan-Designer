// Swapping what's on a light. Each COB stand-in is a head with one modifier built in, so another
// modifier means another stand-in (the lamp behind it stays the same). Other stand-ins, and
// anything that fits in front of a modifier, take the plain ones listed here.
import type { Modifier, ModifierType } from '../catalog/schema';
import { LENS_DOORS } from '../catalog/standIns';
import { itemFixture, itemModifiers, modifierById } from './gear';
import { lightWatts } from './power';
import type { Item } from './types';

/** The COB stand-ins, by what's on the head. */
export const COB_HEADS = [
  { catalogId: 'generic.light.cob', name: 'Reflector' },
  { catalogId: 'generic.light.cob-fresnel', name: 'Fresnel lens' },
  { catalogId: 'generic.light.cob-softbox', name: 'Softbox' },
  { catalogId: 'generic.light.cob-stripbox', name: 'Strip box' },
  { catalogId: 'generic.light.cob-lantern', name: 'Lantern' },
] as const;

export const isCobStandIn = (item: Item) => COB_HEADS.some((h) => h.catalogId === item.catalogId);

/** Modifiers that shape the light: a light wears one at a time. The rest go on top of it. */
const MAIN: ReadonlySet<ModifierType> = new Set<ModifierType>(['reflector', 'fresnel', 'projection', 'parallel-beam', 'softbox', 'lantern', 'dome']);
export const isMainModifier = (m: Modifier) => MAIN.has(m.type);
/** Made for the modifier (or face) they sit on, so they come off with it. */
const FITTED: ReadonlySet<ModifierType> = new Set<ModifierType>(['grid', 'barndoors', 'diffusion', 'skirt']);

/** What of `fits` can go on a COB light now: barn doors only on a fresnel lens (plain ones where its maker's aren't listed). */
export function doorsOnLens(item: Item, fits: readonly Modifier[]): Modifier[] {
  if (itemFixture(item)?.family !== 'cob') return [...fits];
  const lens = [...itemModifiers(item)].reverse().find(isMainModifier)?.type === 'fresnel';
  const doors = fits.filter((m) => m.type === 'barndoors' && !/reflectors \(/i.test(m.model));
  const rest = fits.filter((m) => m.type !== 'barndoors');
  return lens ? [...rest, ...(doors.length ? doors : [modifierById(LENS_DOORS)!])] : rest;
}

/** A changed modifier brings its own beam: an angle set for the old one no longer applies. */
const ownBeam = { beamDeg: undefined, spotPct: undefined };

/** Another modifier on a COB stand-in: same place, lamp, level and colour. */
export function withCobHead(item: Item, catalogId: string): Pick<Item, 'catalogId' | 'sizeCm' | 'light'> {
  const lantern = catalogId === 'generic.light.cob-lantern';
  return {
    catalogId,
    sizeCm: undefined,
    light: { ...item.light, ...ownBeam, modifierIds: undefined, skirt: lantern ? item.light?.skirt : undefined, lampW: lightWatts(item).w },
  };
}

/** The light's main modifier swapped for another one (none: taken off). */
export function withMainModifier(item: Item, id: string | undefined): NonNullable<Item['light']> {
  const keep = itemModifiers(item).filter((m) => !isMainModifier(m) && !FITTED.has(m.type));
  const ids = [...keep.map((m) => m.id), ...(id ? [id] : [])];
  return { ...item.light, ...ownBeam, modifierIds: ids.length ? ids : undefined, skirt: undefined };
}

/** Something added on top of what's there, or taken off. */
export function withAccessory(item: Item, id: string, on: boolean): NonNullable<Item['light']> {
  const rest = (item.light?.modifierIds ?? []).filter((x) => x !== id);
  const ids = on ? [...rest, id] : rest;
  return { ...item.light, ...ownBeam, modifierIds: ids.length ? ids : undefined };
}
