// How a camera frames the person it's on: by the rule of thirds, a third of the way in from one
// side with the open space on the side they look towards. Someone facing the lens is centred, and
// so is anyone in front of a green or blue screen, or whose camera is set to centre them.
import { GENERIC } from '../catalog/generic';
import { isChroma } from './backdrops';
import { fabricById } from '../library/fabrics';
import { aimAt } from './geometry';
import { DEFAULT_LENS_MM, horizontalFovDeg } from './lens';
import { facePos, isLying } from './poses';
import type { Item, Vec2 } from './types';

/** Turned this far from the lens still counts as facing it; by the second angle they're fully on
 *  the third. In between the camera eases across, so turning someone never makes it jump. */
const FACING_DEG = 4;
const TURNED_DEG = 10;

/** Signed difference between two bearings, -180..180. */
const diff = (a: number, b: number) => ((((a - b) % 360) + 540) % 360) - 180;

const isKeyScreen = (i: Item) => {
  if (i.hidden) return false;
  const fabric = fabricById(i.grip?.fabric)?.kind;
  return i.catalogId === GENERIC.greenScreen || isChroma(i) || fabric === 'green' || fabric === 'blue';
};

/** Which way someone faces: at whoever they look at, else as they're turned. */
function facingDeg(p: Item, all: readonly Item[], at: (i: Item) => Vec2): number {
  // Lying down, the room in the frame goes to the rest of them.
  if (isLying(p)) return p.rotationDeg + 180;
  const seen = p.lookAtActorId && p.lookAtActorId !== p.actorId ? all.find((i) => i.actorId === p.lookAtActorId) : undefined;
  return seen ? aimAt(at(p), at(seen)) : p.rotationDeg;
}

/**
 * Where the camera points to frame `who`, in degrees. `at` gives positions while things are being
 * dragged.
 */
export function frameAimDeg(cam: Item, who: Item, all: readonly Item[], at: (i: Item) => Vec2 = (i) => i.pos): number {
  const straight = aimAt(at(cam), facePos(who, at(who)));
  if (who.kind !== 'person' || cam.camera?.centered || all.some(isKeyScreen)) return straight;
  // Positive: they look towards the right of the frame.
  const off = diff(straight + 180, facingDeg(who, all, at));
  const turned = Math.min(Math.abs(off), 180 - Math.abs(off));
  const ease = Math.max(0, Math.min(1, (turned - FACING_DEG) / (TURNED_DEG - FACING_DEG)));
  // A third of the way in is a third of the half width from the middle.
  const half = Math.tan((horizontalFovDeg(cam.camera?.focalMm ?? DEFAULT_LENS_MM) * Math.PI) / 360);
  const shift = (Math.atan(half / 3) * 180) / Math.PI;
  return (((straight + Math.sign(off) * ease * shift) % 360) + 360) % 360;
}

/** From someone's eyes to the top of their hair, cm. */
const CROWN_CM = 13;
/** The gap over a head, as a part of the frame's height; and how much of the room left over when
 *  the whole person fits is put above them (the rest is floor). */
const HEADROOM = 0.07;
const SPARE_ABOVE = 0.25;

/**
 * How far the camera tilts (degrees, up is positive) to frame someone whose eyes are `eyesCm` off
 * the floor, `distCm` away: a small gap above their head. Close up, where that would put the eyes
 * too low, they're on the upper third instead and the frame may cut into the hair.
 */
export function headroomPitchDeg(cameraCm: number, eyesCm: number, distCm: number, hfovDeg: number): number {
  const half = Math.tan((hfovDeg * Math.PI) / 360) / (16 / 9);
  /** The tilt that puts height `cm` at `y` in the frame (-1 bottom, 1 top). */
  const tilt = (cm: number, y: number) => Math.atan((cm - cameraCm) / distCm) - Math.atan(y * half);
  const crown = eyesCm + CROWN_CM;
  const spare = 1 - crown / (2 * half * distCm);
  const gap = Math.max(HEADROOM, spare * SPARE_ABOVE);
  return (Math.min(tilt(eyesCm, 1 / 3), tilt(crown, 1 - 2 * gap)) * 180) / Math.PI;
}
