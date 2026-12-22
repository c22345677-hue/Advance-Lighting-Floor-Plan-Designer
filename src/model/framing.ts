// How a camera frames the person it's on: by the rule of thirds, a third of the way in from one
// side with the open space on the side they look towards. Someone facing the lens is centred, and
// so is anyone in front of a green or blue screen, or whose camera is set to centre them.
import { GENERIC } from '../catalog/generic';
import { fabricById } from '../library/fabrics';
import { aimAt } from './geometry';
import { DEFAULT_LENS_MM, horizontalFovDeg } from './lens';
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
  return i.catalogId === GENERIC.greenScreen || fabric === 'green' || fabric === 'blue';
};

/** Which way someone faces: at whoever they look at, else as they're turned. */
function facingDeg(p: Item, all: readonly Item[], at: (i: Item) => Vec2): number {
  const seen = p.lookAtActorId && p.lookAtActorId !== p.actorId ? all.find((i) => i.actorId === p.lookAtActorId) : undefined;
  return seen ? aimAt(at(p), at(seen)) : p.rotationDeg;
}

/**
 * Where the camera points to frame `who`, in degrees. `at` gives positions while things are being
 * dragged.
 */
export function frameAimDeg(cam: Item, who: Item, all: readonly Item[], at: (i: Item) => Vec2 = (i) => i.pos): number {
  const straight = aimAt(at(cam), at(who));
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
