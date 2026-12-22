// What a light hangs from: straight on its stand (the default), or out on an arm with the stand
// off to one side, so the stand stays out of the shot.
import { rotate } from './geometry';
import type { Item, Vec2 } from './types';

export type RigType = 'c-arm' | 'boom' | 'menace';
export type RigSide = 'left' | 'right' | 'behind';

export const RIGS: Record<RigType, { name: string; min: number; max: number; default: number; slope: number; tailCm: number }> = {
  // `slope`: how much the arm climbs to the light per cm of reach; `tailCm`: how far it sticks
  // out past the stand (the counterweight's end) at most.
  'c-arm': { name: 'C-stand arm', min: 40, max: 130, default: 90, slope: 0, tailCm: 18 },
  boom: { name: 'Boom arm', min: 80, max: 350, default: 180, slope: 0.25, tailCm: 90 },
  menace: { name: 'Menace arm', min: 200, max: 600, default: 350, slope: 0.15, tailCm: 130 },
};

/** The light's arm with its length in range, or null when it sits straight on its stand. */
export function rigOf(item: Item): { type: RigType; side: RigSide; reachCm: number; tailCm: number } | null {
  const r = item.kind === 'light' ? item.light?.rig : undefined;
  const spec = r && Object.hasOwn(RIGS, r.type) ? RIGS[r.type] : undefined;
  if (!r || !spec) return null;
  const reachCm = Math.min(spec.max, Math.max(spec.min, Number(r.reachCm) || spec.default));
  return { type: r.type, side: r.side ?? 'left', reachCm, tailCm: Math.min(spec.tailCm, reachCm * 0.45) };
}

/** Unit direction from the light to its stand, in the light's own axes (it faces up, −y). */
const TO_STAND: Record<RigSide, Vec2> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, behind: { x: 0, y: 1 } };
export const toStand = (side: RigSide): Vec2 => TO_STAND[side] ?? TO_STAND.left;

/** Where the light's stand is on the plan (under the light when there's no arm). */
export function standPos(item: Item): Vec2 {
  const r = rigOf(item);
  if (!r) return item.pos;
  const u = rotate(toStand(r.side), item.rotationDeg);
  return { x: item.pos.x + u.x * r.reachCm, y: item.pos.y + u.y * r.reachCm };
}
