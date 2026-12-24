// What a light hangs from: straight on its stand (the default), or out on an arm with the stand
// off to one side, so the stand stays out of the shot.
import { aimAt, normDeg, rotate } from './geometry';
import type { Item, Vec2 } from './types';

export type RigType = 'c-arm' | 'boom' | 'menace';
export type RigSide = 'left' | 'right' | 'behind';

/** The middle of a long arm's counterweight, in from the end of its pole. */
export const BOOM_WEIGHT_IN_CM = 22;

export const RIGS: Record<RigType, { name: string; min: number; max: number; default: number; slope: number; tailCm: number }> = {
  // `slope`: how much the arm climbs to the light per cm of reach; `tailCm`: how far it sticks
  // out past the stand (the counterweight's end) at most.
  'c-arm': { name: 'C-stand arm', min: 40, max: 130, default: 90, slope: 0, tailCm: 18 },
  boom: { name: 'Boom arm', min: 80, max: 350, default: 180, slope: 0.25, tailCm: 90 },
  menace: { name: 'Menace arm', min: 200, max: 600, default: 350, slope: 0.15, tailCm: 130 },
};

type RigProps = NonNullable<NonNullable<Item['light']>['rig']>;

/** Which way each side is from the light, as it faces. */
const SIDE_DEG: Record<RigSide, number> = { left: 270, right: 90, behind: 180 };

/** The light's arm with its length in range, or null when it sits straight on its stand.
 *  `angleDeg`: the way from the light to its stand on the plan. */
export function rigOf(item: Item): { type: RigType; angleDeg: number; reachCm: number; tailCm: number } | null {
  const r = item.kind === 'light' ? item.light?.rig : undefined;
  const spec = r && Object.hasOwn(RIGS, r.type) ? RIGS[r.type] : undefined;
  // On a goal post's pole it has no arm or stand of its own (it gets them back when it comes off).
  if (!r || !spec || item.light?.onPole) return null;
  const reachCm = Math.min(spec.max, Math.max(spec.min, Number(r.reachCm) || spec.default));
  const angleDeg = Number.isFinite(r.angleDeg) ? r.angleDeg! : sideDeg(item, r.side ?? 'left');
  return { type: r.type, angleDeg, reachCm, tailCm: Math.min(spec.tailCm, reachCm * 0.45) };
}

/** The way to the light's own left, right or back on the plan. */
export const sideDeg = (item: Item, side: RigSide): number => normDeg(item.rotationDeg + (SIDE_DEG[side] ?? SIDE_DEG.left));

/** The side the stand is on as the light faces now, or null when it's somewhere in between. */
export function sideOf(item: Item): RigSide | null {
  const r = rigOf(item);
  const off = (side: RigSide) => Math.abs(normDeg(r!.angleDeg - sideDeg(item, side) + 180) - 180);
  return r ? ((['left', 'right', 'behind'] as const).find((side) => off(side) < 1) ?? null) : null;
}

/** Where the light's stand is on the plan (under the light when there's no arm). */
export function standPos(item: Item): Vec2 {
  const r = rigOf(item);
  if (!r) return item.pos;
  const u = rotate({ x: 0, y: -r.reachCm }, r.angleDeg);
  return { x: item.pos.x + u.x, y: item.pos.y + u.y };
}

/**
 * The arm that joins the light at `pos` to a stand at `stand`: as long as the arm can be, it
 * reaches all the way; past that the stand ends up at the arm's end, in the same direction.
 */
export function armTo(item: Item, stand: Vec2, pos: Vec2 = item.pos): RigProps | undefined {
  const r = rigOf(item);
  if (!r) return item.light?.rig;
  const [dist, { min, max }] = [Math.hypot(stand.x - pos.x, stand.y - pos.y), RIGS[r.type]];
  return { type: r.type, angleDeg: dist < 1 ? r.angleDeg : normDeg(aimAt(pos, stand)), reachCm: Math.min(max, Math.max(min, dist)) };
}

/** The light with its stand swung round it by `deg` (when both turn as part of something bigger). */
export function swingStand(item: Item, deg: number): Item {
  const r = rigOf(item);
  return r && deg ? { ...item, light: { ...item.light, rig: { type: r.type, reachCm: item.light!.rig!.reachCm, angleDeg: normDeg(r.angleDeg + deg) } } } : item;
}

/** Fixes a stand that's still placed by side to the floor: from here on the light turns without it. */
export function plantStand(item: Item): Item {
  const r = rigOf(item);
  if (!r || Number.isFinite(item.light!.rig!.angleDeg)) return item;
  return { ...item, light: { ...item.light, rig: { type: r.type, reachCm: item.light!.rig!.reachCm, angleDeg: r.angleDeg } } };
}
