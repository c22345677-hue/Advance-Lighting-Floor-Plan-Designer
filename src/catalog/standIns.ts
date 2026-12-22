// Plain modifiers for the stand-in lights (no brand, no weight), until the real light is picked.
import type { Modifier, ModifierType } from './schema';

const PANELS = ['led-panel', 'led-panel-2x1', 'led-panel-4x1', 'soft-panel-large', 'pocket'];
const MATS = ['mat', 'mat-1x1'];
const TUBES = ['tube', 'tube-60'];

const G = (id: string, model: string, type: ModifierType, fits: string[], sizeCm: Modifier['sizeCm'] = null): Modifier => ({
  id: `generic.modifier.${id}`,
  brand: '',
  model,
  type,
  mounts: [],
  fitsFixtureIds: fits.map((f) => `generic.light.${f}`),
  weightKg: null,
  sizeCm,
  sources: [],
});

/** The lens of the COB + fresnel lens stand-in. */
export const COB_FRESNEL_LENS = 'generic.modifier.cob-fresnel';
/** Barn doors for a COB light: they go on a fresnel lens, not on a reflector. */
export const LENS_DOORS = 'generic.modifier.fresnel-barndoors';

export const STAND_IN_MODIFIERS: readonly Modifier[] = [
  G('softbox', 'Softbox', 'softbox', PANELS),
  G('barndoors', 'Barn doors', 'barndoors', PANELS),
  G('grid', '40° grid', 'grid', [...PANELS, ...MATS, ...TUBES, 'cob-softbox', 'cob-stripbox']),
  G('diffusion', 'Diffusion', 'diffusion', [...PANELS, ...MATS]),
  G('cob-fresnel', 'Fresnel lens 15–45°', 'fresnel', [], { l: 34, w: 34, h: 20 }),
  G('fresnel-barndoors', 'Barn doors', 'barndoors', ['cob-fresnel']),
  // Only for plans saved when a reflector could still take them.
  G('reflector-barndoors', 'Barn doors', 'barndoors', [], { l: 50, w: 50, h: 16 }),
  G('reflector-grid', '30° grid', 'grid', ['cob'], { l: 48, w: 48, h: 3 }),
];

export const standInModifiers = (catalogId: string | undefined): Modifier[] =>
  catalogId ? STAND_IN_MODIFIERS.filter((m) => m.fitsFixtureIds.includes(catalogId)) : [];
