// Lighting looks: the same set-up lit differently (day, night, cue 3). A look keeps how every
// light is set, the haze and the daylight; where things stand stays the scene's.
import { sceneItems, type SceneDoc } from './project';
import type { Sun } from './sun';
import type { Item, LightProps } from './types';

/** What of a light belongs to a look. */
const KEPT = ['intensityPct', 'cct', 'colorMode', 'hue', 'sat', 'gels', 'gel', 'diffusion', 'spotPct', 'doors', 'skirt'] as const satisfies readonly (keyof LightProps)[];
export type LightLook = Pick<LightProps, (typeof KEPT)[number]> & { hidden?: boolean };

export interface Look {
  id: string;
  name: string;
  /** By light (item id). Lights added since aren't in it, and are left as they are. */
  lights: Record<string, LightLook>;
  haze?: number;
  sun?: Sun;
}

const lookOf = (i: Item): LightLook => {
  const out: Record<string, unknown> = {};
  for (const k of KEPT) if (i.light?.[k] !== undefined) out[k] = structuredClone(i.light[k]);
  if (i.hidden) out.hidden = true;
  return out as LightLook;
};

/** The scene's lights as they are now. */
export const takeLook = (s: SceneDoc, id: string, name: string): Look => ({
  id,
  name,
  lights: Object.fromEntries(sceneItems(s).filter((i) => i.kind === 'light').map((i) => [i.id, lookOf(i)])),
  ...(s.haze !== undefined ? { haze: s.haze } : {}),
  ...(s.sun ? { sun: structuredClone(s.sun) } : {}),
});

/** The scene lit that way. */
export function applyLook(s: SceneDoc, look: Look): SceneDoc {
  const set = (i: Item): Item => {
    const l = i.kind === 'light' ? look.lights[i.id] : undefined;
    if (!l) return i;
    const { hidden, ...own } = structuredClone(l);
    const light = { ...i.light };
    for (const k of KEPT) delete light[k];
    return { ...i, hidden: hidden || undefined, light: { ...light, ...own } };
  };
  return { ...s, setItems: s.setItems.map(set), items: s.items.map(set), haze: look.haze ?? s.haze, sun: look.sun ? structuredClone(look.sun) : undefined };
}

const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
};

/** Is the scene lit exactly as this look has it (lights deleted or added since don't matter)? */
export const showsLook = (s: SceneDoc, look: Look): boolean =>
  sceneItems(s).every((i) => i.kind !== 'light' || !look.lights[i.id] || same(lookOf(i), look.lights[i.id])) && (look.haze ?? s.haze) === s.haze && same(look.sun, s.sun);
