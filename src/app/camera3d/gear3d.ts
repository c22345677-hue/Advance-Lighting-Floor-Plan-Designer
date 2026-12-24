// Models of the lighting gear for the camera views: each kind of fixture with its modifiers,
// yoke and stand, and grip arms (the camera: cameraGear.ts). A fixture's origin is where it sits on
// the plan at its rigged height; it faces +z.
import { barStands } from '../../model/backdrops';
import type { StandKind } from '../../model/stands';
import { ARM_BESIDE_CM, ARM_OUT_CM, FLOPPY_LEAN_DEG, flagPin, type FlagCloth } from '../../model/blacks';
import { DOLLY_DECK_CM, type DollyMount } from '../../model/dolly';
import type { LightStyle } from '../../model/emitter';
import { BOOM_WEIGHT_IN_CM } from '../../model/rig';
import type { ModifierType } from '../../catalog/schema';
import { Kit, type Model, type Stuff } from './kit';
import type { P3 } from './sculpt';

export interface FixtureSpec {
  style: LightStyle;
  /** Across and front to back, cm. */
  w: number;
  d: number;
  /** How tall the face is (panels, mats, softboxes), cm. */
  h: number;
  upright?: boolean;
  mods: { type: ModifierType; w: number; depth: number; dome?: boolean }[];
  /** How far each barn door is closed, 0–1: top, right, bottom, left. */
  doors?: readonly number[];
  /** A gel in front of it. */
  gel?: boolean;
  /** Its maker's colour on the housing. */
  tone?: 'red' | 'blue';
  /** One of a kind within its style: a square-section tube, a space light. */
  make?: 'bar' | 'spacelight' | 'leko';
}

/** The aluminium ring a softbox's rods go into. */
function speedRing(k: Kit, z: number, ring: number) {
  const r = ring / 2 + 0.8;
  k.turned('alu', [0, 0, 0], [[r - 1.6, z - 1.6], [r, z - 1.6], [r, z + 0.8], [r - 1.6, z + 0.8]], 28);
}

/** A square or rectangular softbox from the ring at z0 to its lit front at z1. */
function softbox(k: Kit, z0: number, z1: number, w: number, h: number, ring: number) {
  const back = ring / 2;
  const zs = [0, 0.3, 0.65, 1];
  // The rods bow the fabric out a little on the way.
  const at = (t: number, full: number) => back + (full / 2 - back) * Math.pow(t, 0.8);
  for (let i = 0; i + 1 < zs.length; i++) {
    const [a, b] = [zs[i]!, zs[i + 1]!];
    const za = z0 + (z1 - z0) * a;
    const zb = z0 + (z1 - z0) * b;
    const [xa, ya, xb, yb] = [at(a, w), at(a, h), at(b, w), at(b, h)];
    k.sheet('fabric', [[-xa, ya, za], [xa, ya, za], [xb, yb, zb], [-xb, yb, zb]]);
    k.sheet('fabric', [[-xa, -ya, za], [xa, -ya, za], [xb, -yb, zb], [-xb, -yb, zb]]);
    k.sheet('fabric', [[xa, -ya, za], [xa, ya, za], [xb, yb, zb], [xb, -yb, zb]]);
    k.sheet('fabric', [[-xa, -ya, za], [-xa, ya, za], [-xb, yb, zb], [-xb, -yb, zb]]);
  }
  // The rods under the fabric show as a welt along each corner, and the white stitching round the front.
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.path('black', zs.map((t) => [sx * at(t, w), sy * at(t, h), z0 + (z1 - z0) * t] as P3), 1);
  for (const s of [-1, 1]) {
    k.box('linen', [0, (s * at(0.96, h)), z1 - 3.4], [w * 0.95, 0.5, 0.35], 0);
    k.box('linen', [s * at(0.96, w), 0, z1 - 3.4], [0.5, h * 0.95, 0.35], 0);
  }
  speedRing(k, z0, ring);
  // The lit front sits just inside a black lip.
  k.box('glow', [0, 0, z1 - 2], [w - 2.4, h - 2.4, 0.6], 0.2);
  for (const s of [-1, 1]) {
    k.box('fabric', [0, (s * (h - 1)) / 2, z1], [w, 1.4, 4], 0.3);
    k.box('fabric', [(s * (w - 1)) / 2, 0, z1], [1.4, h, 4], 0.3);
  }
}

/** A deep round softbox (octa, parabolic). */
function dome(k: Kit, z0: number, z1: number, w: number, ring: number) {
  const n = 7;
  const profile = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [ring / 2 + (w / 2 - ring / 2) * Math.sin((t * Math.PI) / 2) ** 0.8, z0 + (z1 - z0) * t] as const;
  });
  k.turned('fabric', [0, 0, 0], [...profile, [w / 2, z1 + 1.5], [w / 2 - 1.2, z1 + 1.5], [w / 2 - 1.4, z1 - 2]], 16);
  // Its rods, pulling the fabric into sixteen panels, and the stitching round the mouth.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    k.path('black', profile.filter((_, q) => q % 2 === 0 || q === n).map(([r, z]) => [Math.cos(a) * r, Math.sin(a) * r, z] as P3), 0.9);
  }
  k.turned('linen', [0, 0, 0], [[w / 2 + 0.1, z1 - 2.6], [w / 2 + 0.35, z1 - 2.3], [w / 2 + 0.1, z1 - 2]], 16);
  speedRing(k, z0, ring);
  k.turned('glow', [0, 0, 0], [[w / 2 - 1.3, z1 - 2], [0, z1 - 1.4]], 32);
}

/** The bowl of a hard reflector: dark outside with a rolled lip, polished steps inside. */
function reflector(k: Kit, z0: number, z1: number, w: number, ring: number) {
  const r0 = ring / 2;
  const r1 = w / 2;
  const curve = [0, 0.12, 0.35, 0.68, 1].map((t) => [r0 + (r1 - r0) * Math.pow(t, 0.8), z0 + (z1 - z0) * t] as const);
  k.turned('shell', [0, 0, 0], [[r0 + 1.2, z0], [r0 + 1.2, z0 + 1.6], ...curve.slice(1), [r1 + 0.7, z1 - 0.5], [r1 + 0.7, z1 + 0.3], [r1, z1 + 0.3]], 36);
  // Brightest round the lamp, darker towards the mouth.
  const inside = curve.map(([r, z]) => [Math.max(0.1, r - 0.35), z + 0.1] as const);
  k.turned('glowSoft', [0, 0, 0], inside.slice(0, 3), 36, true);
  k.turned('glowDim', [0, 0, 0], inside.slice(2), 36, true);
  k.turned('alu', [0, 0, 0], [[r1 - 0.4, z1], [r1, z1 + 0.35]], 36, true);
  k.turned('glow', [0, 0, 0], [[r0 * 0.75, z0 + 0.4], [r0 * 0.4, z0 + 1.6], [0, z0 + 2]], 20);
}

/** A hexagonal wire guard over a round lens of radius `r`. */
function wireGuard(k: Kit, z: number, r: number) {
  const a = r / 3.2;
  const seen = new Set<string>();
  for (let i = -5; i <= 5; i++)
    for (let j = -5; j <= 5; j++) {
      const [cx, cy] = [a * 1.5 * i, a * Math.sqrt(3) * (j + (i % 2 ? 0.5 : 0))];
      for (let q = 0; q < 6; q++) {
        const p = [q, q + 1].map((e) => [cx + a * Math.cos((e * Math.PI) / 3), cy + a * Math.sin((e * Math.PI) / 3)] as [number, number]);
        const id = p.map((v) => v.map((u) => Math.round(u * 10)).join()).sort().join(' ');
        if (seen.has(id) || p.every((v) => Math.hypot(...v) > r)) continue;
        seen.add(id);
        // Wires end at the ring.
        const [b, c] = p.map((v) => {
          const l = Math.hypot(...v);
          return (l > r ? [(v[0] / l) * r, (v[1] / l) * r, z] : [v[0], v[1], z]) as P3;
        }) as [P3, P3];
        k.rod('steel', b, c, Math.max(0.22, r * 0.018), undefined, 4);
      }
    }
}

/** The stepped glass of a Fresnel lens, `r` across from its middle, its front at `z`. */
function fresnelLens(k: Kit, z: number, r: number) {
  const steps = [1, 0.86, 0.72, 0.58, 0.42];
  steps.forEach((q, i) => {
    const next = steps[i + 1] ?? 0;
    const lift = i * 0.12;
    k.turned(i % 2 ? 'glow' : 'glowSoft', [0, 0, 0], [[r * q, z - 1 + lift], [r * (q * 0.35 + next * 0.65), z - 0.45 + lift], [r * next, z - 0.35 + lift]], 36);
  });
}

/** Barn doors round a front `w` × `h` at `z`: how far each is closed, 0–1 (top, right, bottom, left). */
export interface Doors {
  z: number;
  w: number;
  h: number;
  len: number;
}

/** The angle a door stands at, off straight ahead: open and out to the sides, or folded in over the front. */
const doorAngle = (vertical: boolean, closed: number) => (((vertical ? 32 : 23) - closed * (vertical ? 114 : 107)) * Math.PI) / 180;

/** The corners of door `n` (0 top, 1 right, 2 bottom, 3 left), hinge side first. */
export function doorCorners({ z, w, h, len }: Doors, n: number, closed: number): [P3, P3, P3, P3] {
  const vertical = n % 2 === 0;
  // Right as seen from behind the light is +x (it faces +z in a left-handed world).
  const s = n < 2 ? 1 : -1;
  const a = (vertical ? w : h) / 2;
  const out = (vertical ? h : w) / 2;
  const t = doorAngle(vertical, closed);
  const b = a + len * (vertical ? 0.25 : -0.12) * (1 - closed * 0.8);
  const end = out + len * Math.sin(t);
  // Folded in, the sides lie over the top and bottom.
  const far = z + len * Math.cos(t) + (vertical ? 0 : closed * 1.2);
  const p = (u: number, o: number, zz: number): P3 => (vertical ? [u, s * o, zz] : [s * o, u, zz]);
  return [p(-a, out, z), p(a, out, z), p(b, end, far), p(-b, end, far)];
}

function barndoors(k: Kit, z: number, w: number, h: number, depth: number, closed: readonly number[] = [0, 0, 0, 0]): Doors {
  const d = { z, w, h, len: Math.max(depth, Math.min(w, h) * 0.45) };
  for (let n = 0; n < 4; n++) k.sheet('black', doorCorners(d, n, closed[n] ?? 0));
  // The frame, with a hinge along each door.
  for (const s of [-1, 1]) {
    k.box('black', [0, (s * h) / 2, z], [w, 1, 1.4]);
    k.box('black', [(s * w) / 2, 0, z], [1, h, 1.4]);
    for (const q of [-0.3, 0.3]) {
      k.rod('steel', [w * q - 1.6, (s * h) / 2 + s * 0.3, z + 0.5], [w * q + 1.6, (s * h) / 2 + s * 0.3, z + 0.5], 1, 1, 8);
      k.rod('steel', [(s * w) / 2 + s * 0.3, h * q - 1.6, z + 0.5], [(s * w) / 2 + s * 0.3, h * q + 1.6, z + 0.5], 1, 1, 8);
    }
  }
  return d;
}

/** The honeycomb of a fabric grid across the front. */
function eggcrate(k: Kit, z: number, w: number, h: number, depth: number) {
  const nx = Math.max(3, Math.round(w / 9));
  const ny = Math.max(2, Math.round(h / 9));
  for (let i = 0; i <= nx; i++) k.box('fabric', [-w / 2 + (w * i) / nx, 0, z + depth / 2], [0.35, h, depth], 0);
  for (let i = 0; i <= ny; i++) k.box('fabric', [0, -h / 2 + (h * i) / ny, z + depth / 2], [w, 0.35, depth], 0);
}

/** The socket under a yoke that goes over the stand's pin, with its T-screw. */
function receiver(k: Kit, y0: number, z: number) {
  k.rod('metal', [0, y0 - 7, z], [0, y0, z], 3.8);
  k.rod('steel', [0, y0 - 4, z], [4.6, y0 - 4, z], 1);
  k.rod('rubber', [4.6, y0 - 5.8, z], [4.6, y0 - 2.2, z], 1.3);
}

/** The U a fixture tilts in, down to the socket for its stand: flat bar, or bent from round tube. */
function yoke(k: Kit, half: number, drop: number, z = 0, tube = false, accent: Stuff = 'metal') {
  const x = half + (tube ? 2.2 : 1.6);
  const bend = Math.min(x * 0.55, drop * 0.45, 9);
  // Small lights hang in a thinner one.
  const t = Math.max(0.6, Math.min(1, x / 11));
  const corner = [0, 0.25, 0.5, 0.75, 1].map((q) => (q * Math.PI) / 2);
  if (tube) {
    const right = corner.map((a) => [x - bend + Math.cos(a) * bend, -drop + bend - Math.sin(a) * bend, z] as P3);
    k.path('black', [[x, 1.5, z], ...right, ...right.map(([u, v, w]) => [-u, v, w] as P3).reverse(), [-x, 1.5, z]], 2.5);
  } else {
    for (const s of [-1, 1]) {
      k.box('metal', [s * x, (bend - drop) / 2 - 0.2, z], [0.9 * t, drop - bend + 3.6, 3.6 * t], 0.3);
      // The bar bends in towards the base.
      k.side('metal', [[z - 1.8 * t, 0], [z + 1.8 * t, 0], [z + 1.8 * t, -0.9], [z - 1.8 * t, -0.9]], 0.1, s * x);
      k.path('metal', corner.map((a) => [s * (x - bend + Math.cos(a) * bend), -drop + bend - Math.sin(a) * bend, z] as P3), 1.5 * t);
    }
    k.box('metal', [0, -drop, z], [(x - bend) * 2, 1.1 * t, 3.8 * t], 0.3);
  }
  receiver(k, -drop, z);
  // Hubs it tilts on: a disc each side, and the lever that locks it.
  for (const s of [-1, 1]) {
    k.rod('black', [s * (x - 1), 0, z], [s * (x + 1.4 * t), 0, z], 5.4 * t, 5 * t, 20);
    k.rod(accent, [s * (x + 1.4 * t), 0, z], [s * (x + 1.7 * t), 0, z], 3.6 * t, 3.4 * t, 20);
  }
  k.path('black', [[x + 1.8 * t, 0, z], [x + 3.4 * t, 0, z], [x + 4.4 * t, -7 * t, z + 0.6]], 1.6 * t);
}

/** The housing of a Fresnel or open-face head from behind: a round lens tube on a box. */
function lampOutline(r: number, low: number): [number, number][] {
  const arc = Array.from({ length: 21 }, (_, i) => {
    const a = ((-38 + (i / 20) * 256) * Math.PI) / 180;
    return [Math.cos(a) * r, Math.sin(a) * r] as [number, number];
  });
  return [...arc, [-r * 0.76, -low + r * 0.1], [-r * 0.66, -low], [r * 0.66, -low], [r * 0.76, -low + r * 0.1]];
}

export interface Fixture {
  /** Turns and tilts with the light. */
  head: Model;
  /** Stays upright: the yoke, turned with the light (upside down when it hangs from an arm). */
  yoke: Model;
  /** The tilting axis: how far in front of (or behind) the middle, cm. */
  pivot: number;
  /** From the axis to the end of the stand under it (or the arm over it), cm. */
  drop: number;
  /** Held by the middle of its back, with the stand behind it. */
  behind?: boolean;
  /** Hung from the ceiling or a grid: lines up instead of a stand. */
  hung?: boolean;
  /** Stands on a lamp foot of its own. */
  lamp?: boolean;
  /** The gel over its front (see-through, so drawn by itself). */
  gel?: Model;
  /** Its lit front: how far ahead of the middle, and its size, cm. */
  face: { z: number; w: number; h: number };
  doors?: Doors;
}

export function fixtureModel(f: FixtureSpec): Fixture {
  const k = new Kit();
  const y = new Kit();
  let pivot = 0;
  let drop = 0;
  const accent: Stuff = f.tone === 'red' ? 'red' : 'metal';
  let behind = false;
  let doors: Doors | undefined;
  const hang = (half: number, down: number, z: number, tube = false) => {
    yoke(y, half, down, 0, tube, f.tone === 'blue' ? 'azure' : accent);
    pivot = z;
    drop = down + 7;
  };
  const { w, d } = f;
  let front = d / 2;
  let faceW = w;
  let faceH = f.h;
  const main = f.mods.some((m) => ['softbox', 'lantern', 'dome', 'reflector', 'fresnel', 'projection', 'parallel-beam'].includes(m.type));

  /** The head of a COB light: a wedge that rises to the handle at its back, vents along its sides,
   *  the back panel in its maker's colour, and the bayonet mount in front. */
  const cobHead = (hw: number, len: number, back: number) => {
    const hh = hw * 1.05;
    const z = (t: number) => back + len * t;
    const big = hw > 13;
    k.side('shell', [[z(1), hh * 0.46], [z(0.96), hh * 0.5], [z(0.42), hh * 0.46], [z(0.06), hh * 0.56], [z(0), hh * 0.5], [z(0.07), -hh * 0.3], [z(0.12), -hh * 0.36], [z(0.6), -hh * 0.5], [z(0.96), -hh * 0.5], [z(1), -hh * 0.46]], hw * 0.94);
    // The shoulders: a slimmer strip down each side takes the hard edge off the block.
    k.side('shell', [[z(0.98), hh * 0.38], [z(0.42), hh * 0.36], [z(0.08), hh * 0.42], [z(0.12), -hh * 0.26], [z(0.6), -hh * 0.4], [z(0.98), -hh * 0.4]], hw);
    // Vents, slanted along both sides and across the top.
    for (let i = 0; i < 7; i++) {
      const t = 0.16 + i * 0.045;
      k.side('black', [[z(t + 0.05), hh * 0.3], [z(t + 0.072), hh * 0.3], [z(t + 0.012), -hh * 0.22], [z(t - 0.01), -hh * 0.22]], hw + 0.5);
      k.box('black', [0, hh * (0.485 - i * 0.004), z(0.5 + i * 0.05)], [hw * 0.6, 0.7, len * 0.02], 0.1);
    }
    // The back: coloured panel, screen, dial and sockets.
    k.side(accent === 'red' ? 'red' : 'black', [[z(0.02) - 0.5, hh * 0.4], [z(0.02), hh * 0.4], [z(0.07), -hh * 0.27], [z(0.07) - 0.5, -hh * 0.27]], hw * 0.84);
    k.group([0, hh * 0.12, z(0.036) - 0.6], [-3, 0, 0], () => {
      k.box('black', [0, 0, 0], [hw * 0.62, hh * 0.34, 0.5], 0.2);
      k.box('screen', [-hw * 0.08, 0, -0.3], [hw * 0.36, hh * 0.22, 0.2], 0.1);
      k.rod('steel', [hw * 0.2, 0, 0], [hw * 0.2, 0, -1], hw * 0.1);
    });
    k.rod('rubber', [-hw * 0.2, -hh * 0.18, z(0.07) - 0.8], [-hw * 0.2, -hh * 0.18, z(0.07)], hw * 0.12);
    if (big) {
      // The handle carries on from the top of the back.
      const lift = hh * 0.56 + Math.min(4, hw * 0.24);
      for (const s of [-1, 1]) k.path('shell', [[s * hw * 0.3, hh * 0.5, z(0.04)], [s * hw * 0.3, lift, z(0.02)], [s * hw * 0.27, lift, z(0.3)], [s * hw * 0.24, hh * 0.46, z(0.42)]], Math.min(2, hw * 0.12));
      k.rod('rubber', [-hw * 0.3, lift, z(0.02)], [hw * 0.3, lift, z(0.02)], Math.min(2.2, hw * 0.13));
    }
    hang(hw / 2, hh / 2 + (big ? 7 : 3.5), back + len * 0.55);
  };

  switch (f.style) {
    case 'monolight':
    case 'compact':
    case 'cob-reflector': {
      const refl = f.style === 'cob-reflector' ? d * 0.34 : 0;
      cobHead(w, d - refl - 2.5, -d / 2);
      const ring = Math.min(w * 0.92, 16);
      const z = d / 2 - refl - 2.5;
      // The mount: a bare aluminium ring with the locking lever on it.
      k.turned('alu', [0, 0, 0], [[0, z], [ring / 2 + 0.6, z], [ring / 2 + 0.6, z + 2.5], [ring / 2 - 0.4, z + 2.5], [ring / 2 - 0.8, z + 1.4], [0, z + 1.4]], 32);
      for (const a of [30, 150, 270]) k.group([0, 0, z + 1.2], [0, 0, a], () => k.box('metal', [ring / 2 + 0.7, 0, 0], [0.8, ring * 0.16, 1.4], 0.2));
      k.rod(accent, [ring / 2 + 0.4, ring * 0.24, z + 1.2], [ring / 2 + 2.2, ring * 0.3, z + 1.2], 1.1);
      if (refl) {
        reflector(k, z + 2, d / 2, w * 1.5, ring * 0.86);
        faceW = faceH = w * 1.5;
      } else {
        // The bare emitter under its glass.
        if (!main) {
          k.turned('silver', [0, 0, 0], [[ring * 0.38, z + 1.5], [ring * 0.38, z + 1.7], [0, z + 1.7]], 28);
          k.ball('glow', [0, 0, z + 1.4], [ring * 0.28, ring * 0.28, ring * 0.2], 16);
        }
        faceW = faceH = ring;
      }
      break;
    }
    case 'cob-softbox': {
      const hw = Math.min(26, w * 0.45 + 6);
      const len = Math.min(32, d * 0.36);
      cobHead(hw, len, -d / 2);
      softbox(k, -d / 2 + len, d / 2, w, f.h, hw * 0.8);
      break;
    }
    case 'fresnel':
    case 'par': {
      // Painted end plates on an aluminium housing: the round lens over the box with the electrics.
      const open = f.style === 'par';
      const [paint, housing]: [Stuff, Stuff] = f.tone === 'blue' ? ['azure', 'alu'] : ['shell', 'shell'];
      const r = w * 0.47;
      const low = r * 1.34;
      const z0 = -d / 2;
      const z1 = d / 2 - (open ? 0 : d * 0.12);
      const [zf, zb] = [z1 - (z1 - z0) * 0.16, z0 + (z1 - z0) * 0.14];
      const out = lampOutline(r, low);
      const small = (q: number) => out.map(([x, y]) => [x * q, y * q] as const);
      k.extrude(housing, small(0.95), zb, zf, 1, 0, open);
      k.extrude(paint, out, zf, z1 - 1.6, 1, 0, open);
      // An open face looks in on its reflector: only the box below it is closed.
      if (open) k.box(paint, [0, -(r * 0.86 + low) / 2, z1 - 2.6], [r * 1.36, low - r * 0.86, 2], 0.2);
      k.extrude(paint, out, zb, zb + (z1 - z0) * 0.05);
      k.extrude(paint, small(0.97), zb, z0, 0.84);
      // Cooling slots down the sides, a groove along each edge of the extrusion.
      for (const s of [-1, 1]) {
        for (const yy of [0.25, -0.12, -0.5]) k.box('metal', [s * r * (yy > -0.4 ? 0.95 - Math.abs(yy) * 0.1 : 0.79), r * yy, (zf + zb) / 2 + 1], [0.7, 0.7, (zf - zb) * 0.86], 0.1);
        for (let i = 0; i < 4; i++) k.box('black', [s * r * 0.735, -low * (0.62 + i * 0.09), z1 - (z1 - z0) * 0.55], [1, 0.8, (zf - zb) * 0.5], 0.1);
      }
      // Along the top: the vent that keeps light in, and the latch of the lens door.
      for (let i = 0; i < 5; i++) k.box('black', [0, r * 0.95, zb + (zf - zb) * (0.2 + i * 0.15)], [r * 0.9, 1.4, (zf - zb) * 0.06], 0.2);
      k.box('black', [0, r * 1.02, z1 - 2.4], [r * 0.22, r * 0.14, 3.4], 0.3);
      // Front panel under the lens: vents and the focus knob; at the back ribs, knob and cable.
      for (let i = 0; i < 3; i++) k.box('black', [-r * 0.12, -low * (0.83 + i * 0.05), z1 - 1.5], [r * 0.66, r * 0.035, 0.5], 0.1);
      k.rod('black', [r * 0.46, -low * 0.86, z1 - 1.8], [r * 0.46, -low * 0.86, z1 - 0.2], r * 0.26, r * 0.22, 20);
      for (let i = 0; i < 6; i++) {
        const yy = r * (0.5 - i * 0.18);
        k.box(paint, [0, yy, z0 - 0.1], [Math.sqrt(Math.max(0.1, 0.62 - (yy / r) ** 2)) * r * 1.7, r * 0.07, 1.1], 0.4);
      }
      k.rod('black', [r * 0.38, -low * 0.74, z0 - 1.6], [r * 0.38, -low * 0.74, z0 + 1], r * 0.3, r * 0.34, 20);
      k.path('rubber', [[-r * 0.32, -low * 0.72, z0 + 0.5], [-r * 0.32, -low * 0.74, z0 - 3], [-r * 0.34, -low - 6, z0 - 4.5]], 1.7);
      // The lens in its black ring, with the ears that hold barn doors and scrims.
      const lens = r * 0.86;
      k.turned('black', [0, 0, 0], [[r * 0.99, z1 - 2], [r * 0.99, z1], [lens, z1], [lens, z1 - 2.6]], 40);
      for (const a of [45, 135, 225, 315]) k.group([0, 0, 0], [0, 0, a], () => k.box('black', [r * 1.03, 0, z1 + 0.4], [r * 0.12, r * 0.2, 3], 0.3));
      if (open) {
        // No lens: the ribbed reflector, and the lamp in its middle.
        const rows = [1, 0.84, 0.68, 0.52, 0.36, 0.2].map((q) => [lens * q, z1 - 1.4 - (1 - q * q) * d * 0.3] as const);
        rows.slice(1).forEach((q, i) => k.turned(i > 2 ? 'glow' : i % 2 ? 'glowDim' : 'glowSoft', [0, 0, 0], [rows[i]!, q], 36, true));
        k.rod('glow', [0, 0, z1 - 1.4 - d * 0.29], [0, 0, z1 - d * 0.16], lens * 0.26, lens * 0.2);
        k.turned('glow', [0, 0, 0], [[lens * 0.22, z1 - 1.4 - d * 0.288], [0, z1 - 1.4 - d * 0.288]], 24);
      } else fresnelLens(k, z1 - 0.8, lens);
      if (!open || w > 40) wireGuard(k, z1 - 0.3, lens);
      const heavy = w >= 50;
      if (heavy)
        // Big heads sit on tube skids.
        for (const s of [-1, 1]) k.path('black', [[s * r * 0.8, -low * 0.8, z1 - 3], [s * r * 0.86, -low - 1.5, z1 - 1], [s * r * 0.86, -low - 1.5, z0 + 1], [s * r * 0.8, -low * 0.8, z0 + 3]], 2);
      hang(r, low + (heavy ? 9 : 6), -d * 0.02, true);
      faceW = faceH = lens * 2;
      if (!open && !f.mods.some((m) => m.type === 'barndoors')) doors = barndoors(k, z1 + 1, w * 0.94, w * 0.94, w * 0.5, f.doors);
      front = z1;
      break;
    }
    case 'spot': {
      if (f.make !== 'leko') {
        // A focusing LED spot: an ordinary head with a lens barrel on it, its zoom ring ribbed.
        const r = w * 0.38;
        cobHead(w, d * 0.5, -d / 2);
        k.turned('shell', [0, 0, 0], [[r * 0.9, 0], [r, d * 0.02], [r, d * 0.46], [r * 1.12, d * 0.47], [r * 1.12, d / 2], [r * 0.84, d / 2], [r * 0.84, d / 2 - 2]], 32);
        for (let i = 0; i < 24; i++) k.group([0, 0, 0], [0, 0, i * 15], () => k.box('black', [r * 1.02, 0, d * 0.28], [r * 0.08, r * 0.12, d * 0.14], 0.1));
        k.turned('alu', [0, 0, 0], [[r, d * 0.12], [r * 1.04, d * 0.125], [r * 1.04, d * 0.14], [r, d * 0.145]], 32);
        k.turned('glow', [0, 0, 0], [[r * 0.84, d / 2 - 2], [r * 0.5, d / 2 - 1.2], [0, d / 2 - 0.8]], 32);
        faceW = faceH = r * 1.7;
        break;
      }
      // An ellipsoidal: the lamp cap, the egg of the reflector housing, the shutter barrel with its
      // handles, the lens tube and the gel frame holder.
      const r = w * 0.36;
      k.turned('shell', [0, 0, 0], [[0, -d / 2], [r * 0.4, -d / 2], [r * 0.46, -d * 0.47], [r * 0.46, -d * 0.39], [r * 0.7, -d * 0.37], [r * 1.02, -d * 0.31], [r * 1.14, -d * 0.24], [r * 1.1, -d * 0.16], [r * 0.95, -d * 0.13]], 32);
      for (let i = 0; i < 5; i++) k.turned('black', [0, 0, 0], [[r * 0.98, -d * (0.3 - i * 0.03) - 0.3], [r * (1.1 + (i < 3 ? i * 0.04 : 0.08)), -d * (0.3 - i * 0.03)], [r * 0.98, -d * (0.3 - i * 0.03) + 0.3]], 32);
      k.rod('rubber', [0, 0, -d / 2 - 1.6], [0, 0, -d / 2], r * 0.34, r * 0.4);
      k.path('rubber', [[r * 0.3, -r * 0.2, -d * 0.46], [r * 0.5, -r * 0.9, -d * 0.5], [r * 0.5, -r * 2.4, -d * 0.48]], 1.4);
      k.turned('shell', [0, 0, 0], [[r * 0.98, -d * 0.13], [r * 0.98, d * 0.02], [r * 0.8, d * 0.03], [r * 0.8, d * 0.4], [r * 0.92, d * 0.41], [r * 0.92, d * 0.44], [r * 0.8, d * 0.44]], 32);
      // Ribs along the lens tube, and the focus knob on top of it.
      for (let i = 0; i < 12; i++) k.group([0, 0, 0], [0, 0, i * 30 + 15], () => k.box('shell', [r * 0.82, 0, d * 0.21], [r * 0.08, r * 0.07, d * 0.34], 0.1));
      k.rod('black', [0, r * 0.8, d * 0.18], [0, r * 1.12, d * 0.18], r * 0.3);
      // The holder in front: eight-sided, with its clips.
      const eight = (q: number) => Array.from({ length: 8 }, (_, i) => [Math.cos(((i + 0.5) * Math.PI) / 4) * q, Math.sin(((i + 0.5) * Math.PI) / 4) * q] as const);
      for (let i = 0; i < 8; i++) {
        const [a, b] = [eight(r * 1.12)[i]!, eight(r * 1.12)[(i + 1) % 8]!];
        const [c, e] = [eight(r * 0.8)[i]!, eight(r * 0.8)[(i + 1) % 8]!];
        for (const z of [d * 0.45, d * 0.49]) k.sheet('black', [[a[0], a[1], z], [b[0], b[1], z], [e[0], e[1], z], [c[0], c[1], z]]);
        if (i !== 1) k.sheet('black', [[a[0], a[1], d * 0.45], [b[0], b[1], d * 0.45], [b[0], b[1], d * 0.49], [a[0], a[1], d * 0.49]]);
      }
      k.turned('glow', [0, 0, 0], [[r * 0.78, d * 0.42], [r * 0.5, d * 0.44], [0, d * 0.45]], 32);
      // Shutter handles in their slot.
      k.turned('steel', [0, 0, 0], [[r, -d * 0.075], [r * 1.03, -d * 0.07], [r * 1.03, -d * 0.05], [r, -d * 0.045]], 32);
      for (const a of [0, 90, 180, 270])
        k.group([0, 0, -d * 0.06], [0, 0, a + 4], () => {
          k.box('steel', [0, r * 1.25, 0], [r * 0.5, r * 0.5, 0.2], 0);
          k.box('rubber', [0, r * 1.55, 0], [r * 0.56, r * 0.16, 0.8], 0.2);
        });
      hang(r * 1.08, w / 2 + 7, -d * 0.02);
      faceW = faceH = r * 1.6;
      break;
    }
    case 'panel':
    case 'pocket':
    case 'mat':
    case 'air-panel': {
      const h = f.h;
      if (f.style === 'air-panel') {
        k.box('glow', [0, 0, 0], [w, h, Math.min(24, w * 0.2)], Math.min(11, w * 0.09));
        front = Math.min(24, w * 0.2) / 2;
        for (const s of [-1, 1]) k.box('fabric', [0, (s * h) / 2 - s * 1.5, 0], [w * 0.9, 2.4, 6], 1);
      } else {
        const t = f.style === 'mat' ? 1.6 : Math.max(2, d);
        const lip = f.style === 'pocket' ? 0.5 : Math.min(2.2, w * 0.05);
        const bare = !f.mods.some((m) => m.type === 'softbox');
        front = t / 2;
        if (f.style === 'mat') {
          // Fabric with a black hem, held flat by a sprung cross behind it.
          k.box('fabric', [0, 0, 0], [w, h, t], 0.6);
          if (bare) k.box('glow', [0, 0, t / 2], [w - lip * 2, h - lip * 2, 0.5], 0.2);
          for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
            k.rod('alu', [sx * 3, sy * 3, -3.6], [(sx * w) / 2 - sx * 1.5, (sy * h) / 2 - sy * 1.5, -1.2], 1.3);
            k.box('black', [(sx * w) / 2 - sx * 1.6, (sy * h) / 2 - sy * 1.6, -0.6], [3.4, 3.4, 2.4], 0.4);
          }
          k.rod('black', [0, 0, -5.4], [0, 0, -2.4], 9, 9, 24);
          k.rod('steel', [0, 0, -6], [0, 0, -5.4], 4);
        } else if (f.style === 'pocket') {
          k.box('shell', [0, 0, 0], [w, h, t], Math.min(1.2, t * 0.4));
          k.box(accent, [0, 0, t / 2 - 0.35], [w + 0.15, h + 0.15, 0.3], 0.1);
          if (bare) k.box('glow', [0, 0, t / 2], [w - lip * 2, h - lip * 2, 0.5], 0.2);
          k.box('screen', [-w * 0.18, h * 0.12, -t / 2 - 0.05], [w * 0.36, h * 0.36, 0.1], 0);
          for (let i = 0; i < 3; i++) k.rod('black', [w * (0.12 + i * 0.13), h / 2, 0], [w * (0.12 + i * 0.13), h / 2 + 0.3, 0], 0.9);
          k.rod('steel', [0, 0, -t / 2 - 1], [0, 0, -t / 2], 1.6);
        } else {
          // A deep frame round the lit front, the back drawn in to its cooling fins and controls.
          const deep = t >= 5;
          const zb = deep ? t * 0.06 : -t / 2;
          k.box('shell', [0, 0, (t / 2 + zb) / 2], [w, h, t / 2 - zb], Math.min(0.8, t * 0.3));
          for (const s of [-1, 1]) {
            k.box('black', [0, (s * (h - lip)) / 2, t / 2 + 0.3], [w, lip, 0.8], 0.2);
            k.box('black', [(s * (w - lip)) / 2, 0, t / 2 + 0.3], [lip, h, 0.8], 0.2);
          }
          if (bare) k.box('glow', [0, 0, t / 2], [w - lip * 2, h - lip * 2, 0.5], 0);
          const corners = [[w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2], [w / 2, -h / 2]] as const;
          if (deep) {
            k.extrude('shell', corners.map(([x, yy]) => [x * 0.99, yy * 0.99] as const), zb, -t * 0.42, 0.84);
            const n = Math.min(26, Math.floor((w * 0.8) / 2.6));
            for (let i = 0; i < n; i++) {
              const x = w * 0.8 * ((i + 0.5) / n - 0.5);
              if (Math.abs(x) > Math.min(w * 0.18, 13)) k.box('black', [x, 0, -t * 0.42 - 0.6], [0.6, h * 0.66, 2], 0.1);
            }
          }
          const bz = deep ? -t * 0.42 : -t / 2;
          const [mw, mh] = [Math.min(w * 0.34, 24), Math.min(h * 0.62, 24)];
          const md = deep ? 3.2 : 1.6;
          k.box('metal', [0, 0, bz - md / 2], [mw, mh, md], 0.6);
          k.box('screen', [0, mh * 0.24, bz - md - 0.05], [mw * 0.56, mh * 0.3, 0.2], 0);
          for (const i of [-1, 0, 1]) k.rod('rubber', [i * mw * 0.28, -mh * 0.12, bz - md - 0.9], [i * mw * 0.28, -mh * 0.12, bz - md], mw * 0.13);
          for (const i of [-1, 1]) k.rod('black', [i * mw * 0.2, -mh * 0.36, bz - md - 0.6], [i * mw * 0.2, -mh * 0.36, bz - md], mw * 0.15);
          if (deep && h > 24) k.path('black', [[-w * 0.13, h * 0.42, -t * 0.2], [-w * 0.13, h / 2 + 4, -t * 0.26], [w * 0.13, h / 2 + 4, -t * 0.26], [w * 0.13, h * 0.42, -t * 0.2]], 1.8);
        }
      }
      if (f.style === 'panel') hang(w / 2, h / 2 + 4, 0, true);
      else {
        behind = true;
        pivot = f.style === 'mat' ? -4 : -front - 1;
      }
      break;
    }
    case 'ring': {
      // A flat ring: the diffuser in front, ribs round the back, a bar across it to the stand.
      const r = w / 2;
      const inner = r * 0.68;
      const t = Math.min(2.2, r * 0.12);
      k.turned('shell', [0, 0, 0], [[inner, t], [inner, -t * 0.7], [inner + 0.8, -t], [r - 0.8, -t], [r, -t * 0.7], [r, t]].map(([a, b]) => [a!, b!] as const).reverse(), 56);
      k.turned('shell', [0, 0, 0], [[inner, -t], [inner, t]], 56, true);
      k.turned('glow', [0, 0, 0], [[r - 0.5, t * 0.8], [r - 0.9, t * 1.15], [inner + 0.9, t * 1.15], [inner + 0.5, t * 0.8]], 56);
      for (let i = 0; i < 40; i++) k.group([0, 0, -t], [0, 0, i * 9], () => k.group([(r + inner) / 2, 0, 0], [0, 0, 28], () => k.box('black', [0, 0, 0], [(r - inner) * 0.72, 0.5, 0.5], 0.1)));
      k.box('black', [0, 0, -t - 0.7], [2.6, r * 2 - 1, 1.2], 0.4);
      k.box('black', [0, -r * 0.4, -t - 1.6], [6, 9, 1.8], 0.5);
      behind = true;
      pivot = -t - 1.4;
      front = t;
      break;
    }
    case 'tube':
    case 'air-tube': {
      const r = f.style === 'air-tube' ? Math.max(4, d / 2) : Math.max(1.8, d / 2);
      k.group([0, 0, 0], f.upright ? [0, 0, 90] : [0, 0, 0], () => {
        const cap = Math.min(4, w * 0.05);
        if (f.make === 'bar') {
          // A square extrusion with a flat lit face.
          k.box('glow', [0, 0, r * 0.35], [w - cap * 2, r * 1.9, r * 1.2], 0.5);
          k.box('shell', [0, 0, -r * 0.4], [w - cap, r * 2, r * 1.2], 0.25);
          for (const s of [-1, 1]) k.box('black', [s * (w / 2 - cap / 2), 0, 0], [cap, r * 2.06, r * 2.06], 0.3);
        } else {
          k.rod('glow', [-w / 2 + cap, 0, 0], [w / 2 - cap, 0, 0], r * 2, r * 2, 24);
          // The spine down its back, with a rail to clip onto and the controls near one end.
          k.box('shell', [0, 0, -r * 0.62], [w - cap, r * 1.45, r * 0.85], 0.3);
          k.box('alu', [0, 0, -r * 1.08], [w * 0.9, r * 0.5, 0.25], 0);
          for (const s of [-1, 1]) {
            k.rod('black', [s * (w / 2 - cap), 0, 0], [s * (w / 2 - 0.3), 0, 0], r * 2.12, r * 2.12, 24);
            k.rod('metal', [s * (w / 2 - 0.3), 0, 0], [(s * w) / 2, 0, 0], r * 1.7, r * 1.6, 24);
          }
        }
        k.box('screen', [w / 2 - cap - 6, 0, -r * 1.08], [4, r * 0.8, 0.35], 0);
        // An eye at the top end for a safety line.
        k.path('steel', [[-w / 2, r * 0.4, 0], [-w / 2 - 1.2, r * 0.25, 0], [-w / 2 - 1.2, -r * 0.25, 0], [-w / 2, -r * 0.4, 0]], 0.4);
        if (f.style === 'air-tube') for (let i = 1; i < Math.round(w / 22); i++) k.rod('linen', [-w / 2 + (i * w) / Math.round(w / 22) - 0.3, 0, 0], [-w / 2 + (i * w) / Math.round(w / 22) + 0.3, 0, 0], r * 2.02, r * 2.02, 24);
      });
      if (!f.upright) {
        k.box('black', [0, -1, -r * 0.4], [3, r * 2 + 3, r * 2 + 1.5], 0.5);
      }
      front = r;
      faceH = r * 2;
      drop = f.upright ? w / 2 : r + 2;
      break;
    }
    case 'lantern':
    case 'balloon': {
      const r = w / 2;
      if (f.make === 'spacelight') {
        // A silk skirt on a round frame, black round the top, the lamps inside showing through.
        const tall = r * 2.1;
        k.group([0, 0, 0], [-90, 0, 0], () => {
          k.turned('glowSoft', [0, 0, 0], [[r * 0.96, tall * 0.44], [r, tall * 0.1]], 40);
          k.turned('glow', [0, 0, 0], [[r, tall * 0.1], [r, -tall * 0.36]].reverse() as [number, number][], 40);
          k.turned('glowSoft', [0, 0, 0], [[r * 0.98, -tall * 0.5], [r, -tall * 0.36]], 40);
          k.turned('glow', [0, 0, 0], [[0, -tall * 0.5], [r * 0.98, -tall * 0.5]], 40);
          k.turned('fabric', [0, 0, 0], [[r * 1.01, tall * 0.4], [r * 1.01, tall * 0.5], [0, tall * 0.5]], 40);
          for (const z of [-0.5, -0.03, 0.4]) k.turned('alu', [0, 0, 0], [[r, tall * z - 0.7], [r + 0.7, tall * z], [r, tall * z + 0.7]], 40);
        });
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          k.path('black', [[Math.cos(a) * r * 0.9, tall * 0.5, Math.sin(a) * r * 0.9], [0, tall * 0.5 + 9, 0]], 0.7);
          k.rod('black', [Math.cos(a) * r * 0.5, tall * 0.5, Math.sin(a) * r * 0.5], [Math.cos(a) * r * 0.5, tall * 0.5 + 4, Math.sin(a) * r * 0.5], 6);
        }
        drop = tall / 2 + 9;
        break;
      }
      const ry = f.style === 'balloon' ? r * 0.9 : r * 0.88;
      k.ball('glow', [0, 0, 0], [r, ry, r], 40);
      // The seams between its panels, from pole to pole.
      const panels = f.style === 'balloon' ? 12 : 8;
      for (let i = 0; i < panels; i++) {
        const a = (i / panels) * Math.PI * 2;
        const arc = Array.from({ length: 13 }, (_, q) => {
          const t = ((q + 0.6) / 13.2) * Math.PI;
          return [Math.sin(t) * Math.cos(a) * (r + 0.05), Math.cos(t) * (ry + 0.05), Math.sin(t) * Math.sin(a) * (r + 0.05)] as P3;
        });
        k.path('glowSoft', arc, Math.max(0.5, r * 0.018));
      }
      if (f.style === 'lantern') {
        // What it hangs from (upside down on a stand): the head with its mount, and the black skirt round it.
        const hw = Math.min(13, r * 0.4);
        y.group([0, -ry + 2, 0], [90, 0, 0], () => {
          y.turned('fabric', [0, 0, 0], [[r * 0.5, -r * 0.13], [r * 0.34, -0.5], [hw * 0.55, 1.6], [0, 1.6]], 32);
          y.turned('alu', [0, 0, 0], [[hw * 0.62, 1], [hw * 0.62, 3.6], [0, 3.6]], 28);
        });
        y.box('shell', [0, -ry - 3 - hw * 0.85, 0], [hw, hw * 1.8, hw], 1.4);
        for (let i = 0; i < 6; i++) y.box('black', [0, -ry - 4 - hw * (0.9 + i * 0.12), 0], [hw + 0.4, hw * 0.05, hw * 0.7], 0.1);
        for (const s of [-1, 1]) y.box('metal', [s * (hw / 2 + 1), -ry - 3 - hw * 1.35, 0], [0.7, hw * 1.5, 3], 0.3);
        y.box('metal', [0, -ry - 3 - hw * 2.1, 0], [hw + 2.7, 0.9, 3], 0.3);
        receiver(y, -ry - 3 - hw * 2.1, 0);
        drop = ry + 3 + hw * 2.1 + 7;
      } else {
        for (const s of [-1, 1]) k.group([0, s * (ry - 0.6), 0], [90, 0, 0], () => k.turned('fabric', [0, 0, 0], [[0, -1.5], [r * 0.24, -1.5], [r * 0.24, 1.5], [0, 1.5]], 24));
        for (let i = 0; i < 3; i++) {
          const a = ((i * 120 + 90) * Math.PI) / 180;
          k.rod('steel', [Math.cos(a) * r * 0.24, -ry, Math.sin(a) * r * 0.24], [0, -ry - r * 0.22, 0], 0.7);
        }
        drop = ry + r * 0.22;
      }
      break;
    }
    case 'bulb':
      k.ball('glow', [0, 1, 0], [3.2, 3.6, 3.2], 16);
      k.rod('silver', [0, -6.5, 0], [0, -2, 0], 2.7, 3.4);
      drop = 6;
      break;
    case 'practical': {
      // A floor or table lamp: a shade that glows; its base comes with the stand.
      const r = Math.min(w / 2, 20);
      k.group([0, 0, 0], [-90, 0, 0], () => {
        k.turned('glow', [0, 0, 0], [[r, -r * 0.7], [r * 0.66, r * 0.7]], 32);
        k.turned('glow', [0, 0, 0], [[r - 0.4, -r * 0.7], [r * 0.66 - 0.4, r * 0.7]], 32, true);
        k.turned('cream', [0, 0, 0], [[r - 0.3, -r * 0.7 - 0.6], [r + 0.3, -r * 0.7 - 0.6], [r + 0.3, -r * 0.7 + 0.6]], 32);
        k.turned('cream', [0, 0, 0], [[r * 0.66 + 0.3, r * 0.7 - 0.6], [r * 0.66 + 0.3, r * 0.7 + 0.6], [r * 0.66 - 0.3, r * 0.7 + 0.6]], 32);
      });
      break;
    }
  }

  // Modifiers, one in front of the other.
  let round = !['panel', 'mat', 'pocket', 'air-panel', 'cob-softbox', 'tube', 'air-tube'].includes(f.style);
  for (const m of f.mods) {
    const depth = Math.max(m.depth, 1);
    const ring = Math.min(faceW, 18);
    switch (m.type) {
      case 'softbox':
        if (m.dome) dome(k, front, front + depth, m.w, ring);
        else {
          const tall = round ? (m.w < 50 ? m.w * 2.6 : m.w) : Math.min(m.w, faceH * 1.35);
          softbox(k, front, front + depth, m.w, tall, Math.min(ring, tall * 0.8));
          faceH = tall;
        }
        round = !!m.dome;
        front += depth;
        faceW = m.w;
        if (m.dome) faceH = m.w;
        break;
      case 'reflector':
      case 'parallel-beam':
        reflector(k, front, front + depth, m.w, ring);
        front += depth;
        faceW = faceH = m.w;
        round = true;
        break;
      case 'lantern':
      case 'dome':
        k.ball('glow', [0, 0, front + m.w * 0.45], [m.w / 2, m.w / 2, m.w / 2], 36);
        if (m.type === 'lantern') {
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            const R = m.w / 2 + 0.05;
            k.path('glowSoft', Array.from({ length: 11 }, (_, q) => {
              const t = ((q + 0.8) / 11.6) * Math.PI;
              return [Math.sin(t) * Math.cos(a) * R, Math.sin(t) * Math.sin(a) * R, front + m.w * 0.45 - Math.cos(t) * R] as P3;
            }), Math.max(0.5, m.w * 0.009));
          }
          // The black skirt round the back.
          const R = m.w / 2 + 0.4;
          k.turned('fabric', [0, 0, 0], [0.12, 0.35, 0.6, 0.8].map((t) => [Math.sin(t) * R, front + m.w * 0.45 - Math.cos(t) * R] as const), 24);
        }
        k.turned('alu', [0, 0, 0], [[ring / 2 + 1, front - 0.5], [ring / 2 + 1, front + 1.5], [0, front + 1.5]], 24);
        front += m.w * 0.95;
        faceW = faceH = m.w;
        break;
      case 'fresnel':
      case 'projection':
      case 'adapter': {
        const r = m.w / 2;
        const lens = r * 0.84;
        k.turned('shell', [0, 0, 0], [[0, front], [r * 0.66, front], [r * 0.9, front + depth * 0.2], [r * 0.92, front + depth * 0.8], [r, front + depth * 0.84], [r, front + depth], [lens, front + depth], [lens, front + depth - 2]], 36);
        // The ribbed zoom ring round it, a smooth band, and the ears for barn doors.
        for (let i = 0; i < 28; i++) k.group([0, 0, 0], [0, 0, (i * 360) / 28], () => k.box('black', [r * 0.93, 0, front + depth * 0.5], [r * 0.05, r * 0.09, depth * 0.36], 0.1));
        k.turned('metal', [0, 0, 0], [[r * 0.91, front + depth * 0.72], [r * 0.95, front + depth * 0.74], [r * 0.95, front + depth * 0.78], [r * 0.91, front + depth * 0.8]], 36);
        if (m.type !== 'adapter') {
          for (const a of [45, 135, 225, 315]) k.group([0, 0, 0], [0, 0, a], () => k.box('black', [r * 1.03, 0, front + depth - 0.4], [r * 0.12, r * 0.22, 2], 0.3));
          if (m.type === 'fresnel') fresnelLens(k, front + depth - 0.8, lens);
          else k.turned('glow', [0, 0, 0], [[lens, front + depth - 2], [lens * 0.6, front + depth - 1], [0, front + depth - 0.4]], 32);
        }
        front += depth;
        faceW = faceH = m.w;
        round = true;
        break;
      }
      case 'barndoors':
        doors = barndoors(k, front, Math.max(m.w, faceW), round ? Math.max(m.w, faceW) : faceH, depth, f.doors);
        break;
      case 'grid':
        eggcrate(k, front, faceW * (round ? 0.72 : 0.98), faceH * (round ? 0.72 : 0.98), Math.min(5, Math.max(depth, 3)));
        front += depth;
        break;
      case 'diffusion':
        k.box('glow', [0, 0, front + depth / 2], [faceW, faceH, depth], depth * 0.4);
        front += depth;
        break;
      default:
        break;
    }
  }
  const face = { z: front, w: faceW, h: faceH };
  let gel: Model | undefined;
  if (f.gel) {
    const g = new Kit();
    const bare = !f.mods.length;
    if (bare && ['lantern', 'balloon', 'bulb', 'practical'].includes(f.style)) {
      const r = f.style === 'bulb' ? 4.2 : f.style === 'practical' ? Math.min(w / 2, 20) * 1.15 : w / 2 + 1;
      g.ball('gel', [0, 0, 0], [r, r, r], 28);
    } else if (bare && (f.style === 'tube' || f.style === 'air-tube')) {
      g.group([0, 0, 0], f.upright ? [0, 0, 90] : [0, 0, 0], () => g.rod('gel', [-w / 2 + 3, 0, 0], [w / 2 - 3, 0, 0], front * 2 + 1.2, front * 2 + 1.2, 20));
    } else {
      // A cut of gel a little bigger than the front, pegged over it.
      const [gw, gh] = [faceW * (doors ? 0.98 : 1.06) + (doors ? 0 : 3), faceH * (doors ? 0.98 : 1.06) + (doors ? 0 : 3)];
      g.sheet('gel', [[-gw / 2, -gh / 2, front + 1.2], [gw / 2, -gh / 2, front + 1.2], [gw / 2, gh / 2, front + 1.2], [-gw / 2, gh / 2, front + 1.2]]);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.box('paleWood', [(sx * gw) / 2 - sx * 0.6, (sy * gh) / 2 - sy * 1.4, front + 1.2], [1, 4, 1.4], 0.2);
    }
    gel = g.done();
  }
  return { head: k.done(), yoke: y.done(), pivot, drop, behind, hung: f.make === 'spacelight', lamp: f.style === 'practical', gel, face, doors };
}

/** How each stand is built: how far its legs reach, how thick it is, where the legs meet, its sections, its wheels' size, and whether it's wound up. */
const BUILD: Record<Exclude<StandKind, 'c' | 'windup' | 'low-windup'>, { R: number; fat: number; collar: number; sections: number; wheel?: number; crank?: boolean }> = {
  light: { R: 48, fat: 1, collar: 56, sections: 3 },
  low: { R: 40, fat: 1, collar: 34, sections: 2 },
  combo: { R: 62, fat: 1.35, collar: 74, sections: 3 },
  combo3: { R: 66, fat: 1.45, collar: 80, sections: 4 },
  'low-combo': { R: 60, fat: 1.35, collar: 50, sections: 3 },
  'long-john': { R: 104, fat: 3, collar: 112, sections: 3, wheel: 27, crank: true },
  jumbo: { R: 105, fat: 2.6, collar: 120, sections: 5, wheel: 16, crank: true },
  'hi-hi': { R: 78, fat: 1.7, collar: 104, sections: 4, wheel: 15 },
};
const RISES: Record<number, number[]> = { 2: [0.62, 1], 3: [0.42, 0.72, 1], 4: [0.34, 0.58, 0.8, 1], 5: [0.3, 0.5, 0.68, 0.85, 1] };

/**
 * A heavy wind-up stand (Kupo 484 and its low-base 485): a chromed column on three legs with level
 * braces along the bottom and big braked castors, the gearbox on top of it with its crank, and two
 * risers that come up together.
 */
function windUp(k: Kit, height: number, low: boolean) {
  const h = Math.max(70, height);
  const R = low ? 65 : 88;
  const column = Math.min(h * 0.74, low ? 112 : 146);
  const hip = column - Math.min(30, column * 0.24);
  const hub = Math.max(12, Math.min(26, column * 0.2));
  const wheel = 16;
  const knee = wheel + 9;
  const mid = column + (h - column) * 0.5;
  // The column and its risers.
  k.rod('silver', [0, hub - 9, 0], [0, column, 0], 7, 7, 24);
  k.rod('silver', [0, column - 4, 0], [0, mid, 0], 5.4, 5.4, 20);
  k.rod('silver', [0, mid - 4, 0], [0, h - 3, 0], 4, 4, 20);
  k.rod('black', [0, hub - 10, 0], [0, hub - 6, 0], 7.8, 7.8, 24);
  for (const [i, a] of [90, 210, 330].entries()) {
    k.group([0, 0, 0], [0, a, 0], () => {
      // Out along x: a lug on each collar, the leg, the level brace, and where they meet over the castor.
      k.box('black', [6, hip, 0], [8, 6, 4.4], 1);
      k.box('black', [6, hub, 0], [8, 5, 4.4], 1);
      k.rod('silver', [8, hip, 0], [R - 1, knee, 0], 3.8, 3.8, 14);
      const at = 0.9;
      k.rod('silver', [8, hub, 0], [8 + (R - 9) * at, hip + (knee - hip) * at - 1, 0], 3, 3, 12);
      k.box('steel', [8 + (R - 9) * at, hip + (knee - hip) * at, 0], [6, 5, 5], 0.8);
      k.rod('steel', [R, knee + 2, 0], [R, wheel + 1.5, 0], 3.6);
      // The castor: its plate, fork, tyre on a light hub, and the brake.
      const x = R + 3;
      k.box('steel', [R + 1, wheel + 1.2, 0], [9, 1, 7], 0.3);
      for (const s of [-1, 1]) k.group([x, wheel * 0.74, s * 3], [0, 0, -14], () => k.box('steel', [0, 0, 0], [5, wheel * 0.62, 0.7], 0.2));
      k.rod('rubber', [x, wheel / 2, -2.2], [x, wheel / 2, 2.2], wheel, wheel, 28);
      k.rod('silver', [x, wheel / 2, -2.4], [x, wheel / 2, 2.4], wheel * 0.62, wheel * 0.62, 20);
      k.rod('black', [x, wheel / 2, -2.6], [x, wheel / 2, 2.6], wheel * 0.24, wheel * 0.24, 12);
      k.group([x + 8.5, wheel * 0.86, 0], [0, 0, -24], () => k.box('black', [0, 0, 0], [7, 1.2, 5], 0.5));
      // One of them has the foot plate at the bottom of the column to stand on while it's loaded.
      if (!i) k.group([9, hub + 24, 0], [0, 0, 16], () => k.box('black', [2, 0, 0], [15, 2, 9], 0.8));
    });
  }
  // Collars: where the legs meet the column, and where the braces do.
  k.rod('black', [0, hip - 4, 0], [0, hip + 4, 0], 11, 11, 24);
  k.rod('black', [0, hub - 3, 0], [0, hub + 3, 0], 10.5, 10.5, 24);
  // The gearbox: a cast housing beside the column with a ribbed cover, and its crank.
  const g = column - 9;
  k.rod('black', [0, column - 17, 0], [0, column + 3, 0], 10, 10, 24);
  k.box('black', [0, g, 8], [12, 19, 11], 2.4);
  k.rod('black', [-6.4, g + 2, 8.5], [6.4, g + 2, 8.5], 12.5, 12.5, 28);
  for (const v of [-6, 0, 6]) k.box('metal', [0, g + v, 13.7], [8, 1.4, 0.8], 0.3);
  k.rod('steel', [6, g + 2, 8.5], [9.6, g + 2, 8.5], 3);
  k.path('silver', [[9.6, g + 2, 8.5], [11, g - 2, 9.5], [12.5, g - 19, 13]], 1.9);
  k.rod('black', [12, g - 19, 13], [24, g - 19, 13], 3.3, 3.7, 16);
  k.rod('red', [-9, g + 2, 8.5], [-6.2, g + 2, 8.5], 3.6);
  // The safety catch between the risers, and the junior receiver on top with its T-handle.
  if (h - column > 14) {
    k.rod('black', [0, mid - 7, 0], [0, mid + 2, 0], 8, 8, 24);
    k.box('black', [0, mid - 2, 4.6], [4, 7, 3.4], 0.8);
  }
  k.rod('black', [0, h - 13, 0], [0, h - 1, 0], 7, 6.4, 24);
  k.rod('silver', [0, h - 2, 0], [0, h, 0], 5, 5, 20);
  k.rod('steel', [0, h - 7, 0], [7.5, h - 7, 0], 1.4);
  k.rod('black', [7.5, h - 10, 0], [7.5, h - 4, 0], 1.9);
}

/** A stand up to `h` cm: its legs with their braces, and its sections with their collars. */
export function standModel(h: number, kind: StandKind | 'lamp' = 'light'): Model {
  const k = new Kit();
  if (kind === 'lamp') {
    k.group([0, 0, 0], [-90, 0, 0], () => k.turned('steel', [0, 0, 0], [[0, 0], [13, 0], [13, 1.2], [3, 2.6], [1, 4], [1, Math.max(5, h)], [0, Math.max(5, h)]], 32));
    return k.done();
  }
  if (kind === 'windup' || kind === 'low-windup') {
    windUp(k, h, kind === 'low-windup');
    return k.done();
  }
  const c = kind === 'c';
  const { R, fat, collar: full, sections, wheel = 0, crank = false } = kind === 'c' ? { R: 45, fat: 1, collar: 24, sections: 3 } : BUILD[kind];
  // Light stands are black aluminium, the rest chromed steel; the Long John's base is painted black.
  const black = kind === 'light' || kind === 'low';
  const stuff: Stuff = black ? 'metal' : 'silver';
  const legs: Stuff = kind === 'long-john' ? 'black' : stuff;
  const collar = Math.min(h * 0.5, full);
  const low = c ? 0 : collar * (black ? 0.34 : 0.46);
  for (const [i, a] of [90, 210, 330].entries()) {
    const x = Math.cos((a * Math.PI) / 180);
    const z = Math.sin((a * Math.PI) / 180);
    if (c) {
      // A turtle base: each leg runs out level at its own height, then bends down to the floor.
      const y = collar - i * 4.6;
      const foot = 45 - i * 1.2;
      const knee = foot - 2.5 - y * 0.42;
      k.path(stuff, [[x * 2, y, z * 2], [x * (knee - 3), y, z * (knee - 3)], [x * knee, y - 1.6, z * knee], [x * foot, 1.6, z * foot]], 2.6);
      k.rod('red', [x * (foot - 0.7), 2.6, z * (foot - 0.7)], [x * (foot + 0.4), 0, z * (foot + 0.4)], 3);
      // Its sleeve on the column.
      k.rod('steel', [0, y - 2.1, 0], [0, y + 2.1, 0], 4.8, 4.8, 20);
      continue;
    }
    // Straight legs from the upper collar, each held by a brace from the lower one.
    const foot = Math.max(1.8, wheel + 2);
    k.rod(legs, [x * 3, collar, z * 3], [x * R, foot, z * R], 2 * fat);
    const t = black ? 0.5 : 0.56;
    k.rod(black ? stuff : 'metal', [x * 3, low, z * 3], [x * (3 + (R - 3) * t), collar + (foot - collar) * t, z * (3 + (R - 3) * t)], 1.5 * fat);
    if (wheel) {
      // A castor: its fork, and the wheel in it with its hub and brake.
      const w = wheel * 0.3;
      k.rod('steel', [x * R, foot + 2, z * R], [x * R, wheel * 0.9, z * R], 1.8 * Math.min(2, fat));
      for (const s of [-1, 1]) k.rod('steel', [x * R - z * w * 0.75 * s, wheel, z * R + x * w * 0.75 * s], [x * R - z * w * 0.75 * s, wheel / 2, z * R + x * w * 0.75 * s], 1.4);
      k.rod('rubber', [x * R - (z * w) / 2, wheel / 2, z * R + (x * w) / 2], [x * R + (z * w) / 2, wheel / 2, z * R - (x * w) / 2], wheel, wheel, 24);
      k.rod('steel', [x * R - z * w * 0.6, wheel / 2, z * R + x * w * 0.6], [x * R + z * w * 0.6, wheel / 2, z * R - x * w * 0.6], wheel * 0.4, wheel * 0.4, 16);
    } else k.rod('rubber', [x * (R - 1), 3, z * (R - 1)], [x * (R + 0.6), 0, z * (R + 0.6)], 2.8 * fat);
  }
  const s = RISES[sections]!.map((t) => Math.max(collar + 4, h * t));
  let y = c ? collar - 12 : low - 6;
  const [d0, d1] = c ? [3.2, 2] : [3.5, 2.3];
  s.forEach((top, i) => {
    const d = d0! + ((d1! - d0!) * i) / (sections - 1);
    k.rod(stuff, [0, y, 0], [0, top, 0], d * fat, d * fat, 16);
    if (i < sections - 1 && top < h - 1) {
      // Where each riser locks: a collar with its T-handle (wound-up ones have none).
      k.rod(black ? 'black' : 'steel', [0, top - 6, 0], [0, top, 0], (d + 1.5) * fat, (d + 1.5) * fat, 16);
      if (!crank) {
        // On a C-stand they're wing knobs, all on one side.
        const turn = c || !(i % 2) ? 1 : -1;
        k.rod('steel', [0, top - 3, 0], [turn * 4.6 * fat, top - 3, 0], 1.1);
        if (c) k.box('silver', [5.4, top - 3, 0], [2.4, 3.4, 1.2], 0.5);
        else k.rod('black', [turn * 4.8 * fat, top - 5.4, 0], [turn * 4.8 * fat, top - 0.6, 0], 1.5);
      }
    }
    y = top - 4;
  });
  if (crank && s[0]! > collar + 8) {
    // The gearbox on the bottom column, with its handle.
    const at = Math.min(s[0]! - 8, collar + 16);
    const out = 2.2 * fat;
    k.box('black', [0, at, out + 3], [9 + fat * 2, 13 + fat * 2, 8 + fat], 1.4);
    k.rod('steel', [0, at, out + 4], [6 + fat * 2.4, at, out + 4], 2);
    k.rod('steel', [6 + fat * 2.4, at, out + 4], [6 + fat * 2.4, at - 15, out + 8], 1.6);
    k.rod('black', [6 + fat * 2.4, at - 15, out + 8], [15 + fat * 2.4, at - 15, out + 8], 3);
  }
  if (c) k.rod('steel', [0, collar - 12, 0], [0, collar + 2, 0], 4.4, 4.4, 16);
  else for (const v of [collar, low]) k.rod(black ? 'black' : 'steel', [0, v - 2, 0], [0, v + 2.5, 0], 6 * fat, 6 * fat, 16);
  return k.done();
}

/** A grip head: the two discs that clamp an arm, with the T-handle. */
export function gripHead(): Model {
  const k = new Kit();
  // Two discs with teeth between them, the grooves arms go in, and a T-handle.
  k.rod('silver', [0, 0, -2.6], [0, 0, -0.3], 6.4, 6.4, 24);
  k.rod('silver', [0, 0, 0.3], [0, 0, 2.6], 6.4, 6.4, 24);
  k.rod('black', [0, 0, -0.4], [0, 0, 0.4], 5.4, 5.4, 24);
  for (const v of [-1, 1]) k.rod('steel', [0, 0, v * 2.6], [0, 0, v * 3.1], 4, 3.6, 24);
  k.rod('steel', [0, 0, 2.6], [0, 0, 5.6], 1.6);
  k.path('silver', [[-3.8, 0.8, 5.8], [0, 0, 5.6], [3.8, -0.8, 5.8]], 1.6);
  k.rod('silver', [0, -6, 0], [0, -2, 0], 3.6);
  k.rod('black', [0, -4.6, 0], [3.4, -4.6, 0], 1.1);
  return k.done();
}

/** The discs of a grip head clamped round `p`, its T-handle out along `d`. */
function gripAt(k: Kit, p: P3, d: P3) {
  const at = (n: number, y = 0): P3 => [p[0] + d[0] * n, p[1] + d[1] * n + y, p[2] + d[2] * n];
  k.rod('silver', at(-2.7), at(-0.3), 6.4, 6.4, 24);
  k.rod('silver', at(0.3), at(2.7), 6.4, 6.4, 24);
  k.rod('black', at(-0.4), at(0.4), 5.4, 5.4, 24);
  for (const v of [-1, 1]) k.rod('steel', at(v * 2.7), at(v * 3.2), 4, 3.6, 24);
  k.rod('steel', at(2.7), at(6), 1.7);
  k.rod('silver', at(6.3, -4), at(6.3, 4), 2.2, 2.2, 14);
}

/**
 * A C-stand holding something at `p` with the head on the end of its arm. The arm runs down beside
 * the column, as it's mostly used, or `out` to the stand standing off to the side. `side`: what's
 * held comes in from the side, else from above.
 */
function cStandAt(k: Kit, p: P3, { out = false, side = false }: { out?: boolean; side?: boolean } = {}) {
  const [x, y, z] = p;
  gripAt(k, p, side ? [0, 0, -1] : [-1, 0, 0]);
  const post = (px: number, pz: number, h: number) => {
    // The lower head's casting on top of the column, with its wing knob.
    k.rod('silver', [px, h - 5, pz], [px, h + 2, pz], 4.6, 4.2, 20);
    k.rod('steel', [px, h - 1, pz], [px + 5, h - 1, pz], 1.1);
    k.box('silver', [px + 5.8, h - 1, pz], [2.4, 3.4, 1.2], 0.5);
    k.group([px, 0, pz], [0, 0, 0], () => {
      for (const part of standModel(h, 'c')) k.add(part.stuff, part.geometry);
    });
  };
  if (out) {
    const px = x + ARM_OUT_CM;
    k.rod('steel', [x + 2, y, z], [px + 16, y, z], 1.6, 1.6, 14);
    gripAt(k, [px, y, z], [0, 0, 1]);
    k.rod('silver', [px, y, z - 2.7], [px, y, z - 7], 3);
    post(px, z - 7, y);
    return;
  }
  const h = Math.max(24, y - 16);
  k.rod('silver', [x, y - 7, z], [x, y - 2.5, z], 3.2, 3.6, 18);
  k.rod('steel', [x, Math.max(6, y - 104), z], [x, y - 5, z], 1.6, 1.6, 14);
  gripAt(k, [x, h, z], [-1, 0, 0]);
  k.rod('silver', [x + 2.7, h, z], [x + ARM_BESIDE_CM, h, z], 2.6);
  post(x + ARM_BESIDE_CM, z, h);
}

/** A C-stand by itself, the head on its arm at `h`. */
export function cStand(h: number, out = false): Model {
  const k = new Kit();
  cStandAt(k, [out ? -ARM_OUT_CM : -ARM_BESIDE_CM, h - 3.4, out ? 7 : 0], { out });
  return k.done();
}

/** A handheld light meter, its middle at the origin: the dome on top looks ahead, the screen under it. */
export function lightMeter(): Model {
  const k = new Kit();
  k.box('black', [0, -1.5, 0], [6.4, 13, 2.2], 0.9);
  k.box('screen', [0, -0.6, 1.15], [5, 5.2, 0.2], 0.1);
  k.rod('metal', [0, -5.4, 1], [0, -5.4, 1.4], 2.4, 2.4, 20);
  k.box('black', [0, 6.6, 0], [4.6, 4, 2.4], 0.9);
  k.rod('metal', [0, 6.9, 1], [0, 6.9, 1.6], 4.3, 4.3, 24);
  k.ball('white', [0, 6.9, 1.6], [1.95, 1.95, 1.95], 24);
  return k.done();
}

/**
 * The far end of a boom arm, the pole's end at the origin and out along +z, `fallDeg` below level:
 * a cap on the pole and, just in from it, the counterweight: a small orange casting under the pole,
 * which lies in a groove along its top, held by a plate over the pole and a lever.
 */
export function boomEnd(fallDeg: number): Model {
  const k = new Kit();
  k.group([0, 0, 0], [fallDeg, 0, 0], () => {
    k.rod('black', [0, 0, -2.2], [0, 0, 0.5], 4.7, 4.7, 28);
    for (const r of [1.9, 1.2, 0.5]) k.rod('black', [0, 0, 0.5], [0, 0, 0.5 + (2.4 - r) * 0.12], r * 2, r * 2 - 0.3, 24);
    k.group([0, 0, -BOOM_WEIGHT_IN_CM], [0, 0, 0], () => {
      const p: number[] = [];
      const n: number[] = [];
      const idx: number[] = [];
      // Flat faces, each given round its first corner, facing away from the middle of the block.
      const face = (...q: P3[]) => {
        const [o, a, b] = q as [P3, P3, P3];
        const u = [a[0] - o[0], a[1] - o[1], a[2] - o[2]] as const;
        const v = [b[0] - o[0], b[1] - o[1], b[2] - o[2]] as const;
        const m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
        const l = Math.hypot(...m);
        const out = m[0] * o[0] + m[1] * (o[1] + 6.5) + m[2] * o[2] > 0 ? 1 : -1;
        const base = p.length / 3;
        for (const c of q) {
          p.push(...c);
          n.push((m[0] / l) * out, (m[1] / l) * out, (m[2] / l) * out);
        }
        for (let i = 1; i < q.length - 1; i++) idx.push(base, ...(out < 0 ? [base + i, base + i + 1] : [base + i + 1, base + i]));
      };
      // Half as wide and as long: at the belt round its middle, along the top, at the bottom.
      const [bx, bz, y1, y0] = [7, 9.5, -5.9, -7.1];
      const [tx, tz, ty] = [4.8, 6, 1];
      const [fx, fz, fy] = [4.2, 5.6, -11.4];
      const [gx, gy] = [3.2, -3.2];
      const gz = tz + ((bz - tz) * (ty - gy)) / (ty - y1);
      for (const s of [-1, 1]) {
        face([s * bx, y1, -bz], [s * bx, y1, bz], [s * tx, ty, tz], [s * tx, ty, -tz]);
        face([s * tx, ty, -tz], [s * tx, ty, tz], [s * gx, ty, tz], [s * gx, ty, -tz]);
        face([s * gx, ty, -tz], [s * gx, ty, tz], [0, gy, gz], [0, gy, -gz]);
        face([s * bx, y0, -bz], [s * bx, y0, bz], [s * bx, y1, bz], [s * bx, y1, -bz]);
        face([s * bx, y0, -bz], [s * bx, y0, bz], [s * fx, fy, fz], [s * fx, fy, -fz]);
        face([0, gy, s * gz], [-gx, ty, s * tz], [-tx, ty, s * tz], [-bx, y1, s * bz], [bx, y1, s * bz], [tx, ty, s * tz], [gx, ty, s * tz]);
        face([-bx, y0, s * bz], [bx, y0, s * bz], [bx, y1, s * bz], [-bx, y1, s * bz]);
        face([-bx, y0, s * bz], [bx, y0, s * bz], [fx, fy, s * fz], [-fx, fy, s * fz]);
      }
      face([-fx, fy, -fz], [fx, fy, -fz], [fx, fy, fz], [-fx, fy, fz]);
      k.raw('orange', p, n, idx);
      // The plate over the pole, bent down on both sides, and the lever that pulls it tight.
      k.box('black', [0.4, 2.5, 0], [5.6, 0.7, 7.4], 0.2);
      k.group([-3, 1.9, 0], [0, 0, 32], () => k.box('black', [0, 0, 0], [2.2, 0.6, 7.4], 0.2));
      k.box('black', [4, 2.1, 0], [2.6, 0.7, 5], 0.2);
      k.rod('steel', [3.9, 0.6, 0], [3.9, 3.2, 0], 1.3, 1.3, 16);
      k.rod('black', [3.9, 2.7, 0], [3.9, 4, 0], 2.4, 2.4, 20);
      k.rod('black', [3.9, 4, 0], [3.9, 7.4, 0], 2.4, 2.8, 20);
      k.rod('black', [3.9, 5.8, -0.6], [3.2, 9, -9], 2, 1.4, 14);
    });
  });
  return k.done();
}

/** A pipe frame with its fabric, `w` × `h`, its bottom edge at `y`, on a stand at each side. */
export function frameModel(w: number, h: number, y: number, fabric: Stuff | null, stands: 1 | 2 = w > 170 ? 2 : 1): Model {
  const k = new Kit();
  const m = y + h / 2;
  for (const s of [-1, 1]) {
    k.box('silver', [0, m + (s * h) / 2, 0], [w, 2.5, 2.5], 0.3);
    k.box('silver', [(s * w) / 2, m, 0], [2.5, h, 2.5], 0.3);
  }
  if (fabric) k.box(fabric, [0, m, 0.4], [w - 2, h - 2, 0.3], 0);
  if (stands === 2)
    for (const s of [-1, 1])
      k.group([s * (w / 2 + 6), 0, 0], [0, 0, 0], () => {
        for (const part of standModel(m, 'combo')) k.add(part.stuff, part.geometry);
        k.rod('silver', [0, m, 0], [-s * 8, m, 0], 3);
      });
  else
    // Held at its bottom edge by a clamp in the head.
    {
      cStandAt(k, [0, y - 7, 0]);
      k.rod('steel', [0, y - 6, 0], [0, y - 1, 0], 1.6);
      k.box('black', [0, y - 0.4, 0], [6, 4, 4.4], 0.6);
    }
  return k.done();
}

const BOUND: Record<NonNullable<FlagCloth['binding']>, Stuff> = { green: 'bindGreen', red: 'bindRed', yellow: 'bindYellow' };

/** The wood of a cucoloris: a board with a blob cut out of every patch of it. */
function cookie(k: Kit, w: number, h: number) {
  const [nx, ny] = [Math.max(2, Math.round(w / 15)), Math.max(2, Math.round(h / 15))];
  const [cw, ch] = [w / nx, h / ny];
  /** The same every time, 0–1. */
  const roll = (n: number) => Math.abs(Math.sin(n * 127.1 + 3.7) * 43758.5) % 1;
  const N = 20;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const id = i * 31 + j * 7;
      const [x, y] = [(i + 0.5) * cw - w / 2, (j + 0.5) * ch - h / 2];
      const [ox, oy] = [(roll(id + 1) - 0.5) * cw * 0.16, (roll(id + 2) - 0.5) * ch * 0.16];
      const [p1, p2] = [roll(id + 3) * 6.3, roll(id + 4) * 6.3];
      const edge = (n: number): [P3, P3] => {
        const a = (n / N) * 2 * Math.PI + Math.PI / 4;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const out = 0.5 / Math.max(Math.abs(c), Math.abs(s));
        const r = 0.31 + 0.055 * Math.sin(2 * a + p1) + 0.04 * Math.sin(3 * a + p2);
        return [[x + c * out * cw, y + s * out * ch, 0], [x + ox + c * r * cw, y + oy + s * r * ch, 0]];
      };
      for (let n = 0; n < N; n++) {
        const [[a, b], [c, d]] = [edge(n), edge(n + 1)];
        k.sheet('paleWood', [a, c, d, b]);
      }
    }
}

/**
 * A floppy open, facing +z: a 4×4 frame leaning out at the top, the flap hanging straight down from
 * its bottom edge, and its C-stand behind the middle, holding it by the pin at the hinge.
 */
function floppyStand(k: Kit, w: number, y0: number, y1: number, out: boolean) {
  const hinge = (y0 + y1) / 2;
  const one = y1 - hinge;
  // The flap: cloth only, a little narrower, with a stiffer hem along the bottom.
  k.box('duvetyne', [0, (y0 + hinge) / 2, 0.4], [w - 3, hinge - y0, 0.5], 0);
  k.box('black', [0, y0 + 1.4, 0.4], [w - 3, 2.8, 1], 0.4);
  k.group([0, hinge, 0], [FLOPPY_TILT_DEG, 0, 0], () => {
    k.box('duvetyne', [0, one / 2, 0.3], [w - 1, one - 1, 0.5], 0);
    for (const s of [-1, 1]) {
      k.rod('black', [s * (w / 2 - 0.8), 1, 0], [s * (w / 2 - 0.8), one - 1, 0], 1.6);
      k.rod('black', [-w / 2 + 0.8, s < 0 ? 0.8 : one - 0.8, 0], [w / 2 - 0.8, s < 0 ? 0.8 : one - 0.8, 0], 1.6);
      // The wire across each corner of the back.
      for (const v of [0, one]) k.rod('metal', [s * (w / 2 - 16), Math.abs(v - 1), -0.7], [s * (w / 2 - 1), Math.abs(v - 16), -0.7], 0.8);
    }
  });
  // The pin under the hinge, and the bar along it that spreads the load.
  k.path('metal', [[-w / 2 + 1, hinge, -0.6], [-w / 2 + 2, hinge - 3, -1.6], [w / 2 - 2, hinge - 3, -1.6], [w / 2 - 1, hinge, -0.6]], 0.9);
  k.box('blue', [0, hinge + 1.4, -1], [7, 3, 0.6], 0.2);
  k.rod('metal', [0, hinge - 2, -1.6], [0, hinge - 13, -8], 1);
  cStandAt(k, [0, hinge - 11.5, -8], { out });
}
/** How far an open floppy's frame leans out over its flap, degrees. */
const FLOPPY_TILT_DEG = 10;

/** A flag on its C-stand: the cloth (a floppy's flap out to the side when it isn't hanging) between `y0` and `y1`. */
export function flagStand(cloth: FlagCloth, y0: number, y1: number): Model {
  const k = new Kit();
  if (cloth.floppy && cloth.deg === 90) {
    floppyStand(k, cloth.h, y0, y1, !!cloth.out);
    return k.done();
  }
  const m = (y0 + y1) / 2;
  const { w, h, deg, floppy, edge, kind, binding, double, round } = cloth;
  const one = floppy ? w / 2 : w;
  const stuff: Stuff = kind === 'net' ? (double ? 'net2' : 'net') : kind === 'diffusion' ? 'diffusion' : kind === 'bounce' ? 'white' : 'duvetyne';
  const rim: Stuff | null = binding ? BOUND[binding] : edge || kind === 'cookie' ? 'black' : null;
  // Nets and silks up to 30×36 are open at one end, the one away from the pin, so they leave no hard edge; a 4×4 is framed all round.
  const open = !!binding && one < 100 && !round;
  /** One piece of cloth, from `x` along to the right. */
  const piece = (x: number) => {
    if (round) {
      k.turned(stuff, [0, 0, 0], [[0, -0.2], [w / 2, -0.2], [w / 2, 0.2], [0, 0.2]], 40);
      const r = w / 2;
      k.turned(rim ?? 'black', [0, 0, 0], [[r - 0.4, -0.4], [r + 0.4, -0.4], [r + 0.4, 0.4], [r - 0.4, 0.4], [r - 0.4, -0.4]], 40);
      return;
    }
    if (kind === 'cookie') k.group([x + one / 2, 0, 0], [0, 0, 0], () => cookie(k, one, h));
    else k.box(stuff, [x + one / 2, 0, 0], [one - 0.4, h - 0.4, kind === 'net' ? 0.1 : 0.5], 0);
    if (!rim) return;
    const b = binding ? 2 : 1.4;
    for (const s of [-1, 1]) {
      k.box(rim, [x + one / 2, (s * (h - b)) / 2, 0], [one, b, 1.4], 0.4);
      if (!(open && s < 0)) k.box(rim, [x + one / 2 + (s * (one - b)) / 2, 0, 0], [b, h, 1.4], 0.4);
    }
  };
  k.group([0, m, 0], [0, 0, -deg], () => {
    piece(floppy ? 0 : -w / 2);
    // The floppy is on the far side from the stand.
    if (floppy) k.group([0, 0, 0], [0, FLOPPY_LEAN_DEG, 0], () => piece(-one));
    // The pin, and the rods that brace it to the frame: both ways on a 4×4, one on the smaller ones.
    k.rod('metal', [w / 2 - 1, 0, 0], [w / 2 + 14, 0, 0], 1);
    if (!round) for (const s of h > 100 ? [-1, 1] : [1]) k.path('metal', [[w / 2 + 5, 0, 0], [w / 2 + 0.6, s * h * 0.34, 0]], 0.8);
  });
  const pin = flagPin(cloth);
  cStandAt(k, [pin.x, m + pin.dy, 0], { out: cloth.out, side: deg !== 90 });
  return k.done();
}

/** The black column in the middle of a dolly's deck or at its front, up to `top`; what's over 75 cm comes out of it. */
function column(k: Kit, x: number, z: number, top: number) {
  const deck = DOLLY_DECK_CM;
  const low = Math.min(top, deck + 75);
  k.rod('black', [x, deck, z], [x, deck + 1.4, z], 17, 17, 32);
  for (let n = 0; n < 6; n++) k.rod('steel', [x + Math.cos(n * 1.047) * 7, deck + 1.4, z + Math.sin(n * 1.047) * 7], [x + Math.cos(n * 1.047) * 7, deck + 2.1, z + Math.sin(n * 1.047) * 7], 1.3, 1.3, 10);
  k.rod('shell', [x, deck + 1, z], [x, low, z], 11, 11, 32);
  if (top > low) {
    k.rod('black', [x, low - 5, z], [x, low, z], 12.6, 12.6, 32);
    k.rod('steel', [x + 6, low - 2.5, z], [x + 9, low - 2.5, z], 1.4);
    k.rod('shell', [x, low, z], [x, top, z], 8.6, 8.6, 28);
  }
}

/** The bowl a camera's head sits in, its foot at `y`: an open yoke with the tie-down between its arms, on a clamp ring. 18 cm tall. */
function bowl(k: Kit, x: number, y: number, z: number) {
  k.rod('silver', [x, y - 20, z], [x, y - 16, z], 13, 13, 32);
  k.rod('steel', [x + 6, y - 18, z], [x + 11, y - 18, z], 1.4);
  k.rod('black', [x, y - 16, z], [x, y - 13, z], 10, 7.5, 28);
  for (const a of [45, 135, 225, 315]) {
    const [c, s] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
    k.path('black', [[x + c * 3.4, y - 13.6, z + s * 3.4], [x + c * 6, y - 10, z + s * 6], [x + c * 6.2, y - 3, z + s * 6.2]], 2);
  }
  k.rod('black', [x, y - 13, z], [x, y - 1, z], 2);
  k.rod('black', [x, y - 9, z], [x, y - 7, z], 6, 6, 18);
  k.rod('black', [x, y - 3.4, z], [x, y + 0.2, z], 14.4, 14.4, 32);
}

/** The operator's seat: a round red cushion on a pole at the back of the deck. */
function dollySeat(k: Kit, z: number) {
  const top = 76;
  k.rod('steel', [0, DOLLY_DECK_CM, z], [0, DOLLY_DECK_CM + 1.2, z], 9, 9, 24);
  k.rod('steel', [0, DOLLY_DECK_CM, z], [0, 52, z], 4, 4, 20);
  k.rod('metal', [0, 50, z], [0, top - 8, z], 3, 3, 18);
  k.rod('steel', [0, 47.5, z], [0, 51.5, z], 5.4, 5.4, 20);
  for (const y of [49.5, 62]) k.rod('steel', [0, y, z], [6.4, y + 1.4, z], 1.3);
  k.rod('steel', [0, 60.4, z], [0, 63.6, z], 4.6, 4.6, 18);
  // Its arm, set back a little, and the cushion.
  k.box('black', [0, top - 8, z - 3], [4, 2.4, 12], 0.5);
  k.rod('black', [0, top - 8, z - 6], [0, top - 3, z - 6], 3.6);
  k.group([0, top, z - 6], [-90, 0, 0], () => k.turned('red', [0, 0, 0], [[0, -3.4], [12.6, -3.4], [14.4, -2.4], [15, 0], [14.2, 2.4], [12, 3.4], [0, 3.8]], 40));
}

/** The jib on the crane dolly's column: its arm out to the camera's head, foot at `m.footCm`, the weights at the other end. */
function crane(k: Kit, m: DollyMount) {
  const reach = Math.hypot(m.x, m.z);
  // The end of the arm carries the bowl, so it hangs under the camera's head.
  const end = m.footCm - 23;
  const pivot = Math.min(168, Math.max(108, end - 16));
  column(k, 0, 0, pivot - 14);
  k.group([0, 0, 0], [0, (Math.atan2(m.x, m.z) * 180) / Math.PI, 0], () => {
    // The head on the column: a block that turns, two cheeks the arm swings between.
    k.box('black', [0, pivot - 15, 0], [15, 8, 13], 0.8);
    for (const s of [-1, 1]) {
      k.side('black', [[-5, pivot - 12], [5, pivot - 12], [4.4, pivot + 16], [1.6, pivot + 19], [-1.6, pivot + 19], [-4.4, pivot + 16]], 1.4, s * 6);
      k.rod('steel', [s * 6.6, pivot, 0], [s * 8.4, pivot, 0], 4.6, 4.2, 20);
      k.rod('steel', [s * 6.6, pivot + 15, 0], [s * 7.8, pivot + 15, 0], 2.6, 2.4, 16);
      for (let n = 0; n < 4; n++) k.rod('steel', [s * 6.6, pivot - 10 + n * 2.4, 2.6], [s * 6.9, pivot - 10 + n * 2.4, 2.6], 1, 1, 10);
    }
    k.rod('black', [8.4, pivot, 0], [12, pivot - 3, 3], 1.6);
    // The arm reaches to just short of the head; a plate there stays level.
    const tip = reach - 15;
    const slope = Math.atan2(end - pivot, tip);
    const long = Math.hypot(tip, end - pivot);
    const tail = 52;
    k.group([0, pivot, 0], [(-slope * 180) / Math.PI, 0, 0], () => {
      k.box('shell', [0, 0, long * 0.36], [8.4, 11, long * 0.72 + 12], 0.7);
      k.box('black', [0, 0, long * 0.72 + 4], [9.2, 11.8, 3], 0.5);
      k.box('shell', [0, 0, long * 0.82], [6.6, 8.6, long * 0.36], 0.6);
      k.box('white', [4.26, 0.4, long * 0.34], [0.1, 2, Math.min(30, long * 0.3)], 0);
      k.box('white', [-4.26, 0.4, long * 0.34], [0.1, 2, Math.min(30, long * 0.3)], 0);
      k.box('shell', [0, 0, -tail * 0.42], [6.6, 8.6, tail * 0.7], 0.6);
      k.rod('steel', [0, 5, -tail * 0.5], [0, 8, -tail * 0.5], 1.4);
      k.rod('black', [0, 7.6, -tail * 0.5], [0, 9, -tail * 0.5], 3.6, 3.6, 14);
      // The weights on their bar.
      k.rod('silver', [0, 0, -tail * 0.7], [0, 0, -tail - 14], 2.6, 2.6, 18);
      for (const z of [-tail + 6, -tail - 1]) {
        k.box('alu', [0, -1, z], [9, 25, 5.4], 0.6);
        k.path('alu', [[-3, 11, z], [-3, 14.6, z], [3, 14.6, z], [3, 11, z]], 1);
      }
      k.rod('steel', [0, 0, -tail - 12.6], [0, 0, -tail - 14.4], 4.6, 4.6, 18);
      k.rod('black', [-4.4, -5, long * 0.6], [-9, -7, long * 0.6], 1.4);
    });
    // The levelling rod over the arm, from the top of the cheeks to the top of the end plate.
    k.rod('steel', [0, pivot + 15, 0], [0, end + 15, tip], 2, 2, 16);
    const at = (t: number): P3 => [0, pivot + 15 + (end - pivot) * t, tip * t];
    k.rod('black', at(0.8), at(0.93), 3.4, 3.4, 16);
    k.rod('steel', [-6, pivot + 15, 0], [6, pivot + 15, 0], 1.8);
    for (const s of [-1, 1]) {
      k.box('black', [s * 5.4, end + 5, tip], [1.4, 27, 9], 0.5);
      k.rod('steel', [s * 6, end, tip], [s * 7.4, end, tip], 3.4, 3.2, 18);
    }
    k.rod('steel', [-6, end + 15, tip], [6, end + 15, tip], 1.8);
    // Out to the bowl.
    k.box('black', [0, end - 5, reach - 7], [12.2, 3, 16], 0.6);
    k.rod('black', [0, end - 6.6, reach], [0, end + 3.4, reach], 14, 14, 28);
    k.rod('black', [6, end - 1, reach], [12, end - 4, reach + 1], 1.5);
  });
  bowl(k, m.x, m.footCm, m.z);
}

/**
 * A doorway dolly to push the camera on, facing +z, as in the Matthews catalogue: orange tube frame,
 * a low carpeted deck with a board on each side, fat tyres, the push bar at the back and in the
 * middle before it the T that steers. `mount`: with a camera, the column it's on and the operator's
 * seat; or a crane on top.
 */
export function dollyModel(mount?: DollyMount): Model {
  const k = new Kit();
  const [w, l] = [72, 130];
  const [tyre, tread] = [27, 9];
  const top = 27.4;
  const thick = 4.4;
  const z = l / 2 - tyre / 2;
  for (const s of [-1, 1]) {
    k.box('orange', [s * 14, 20.5, 0], [4, 4.5, l - 12], 0.8);
    const axle = tyre / 2;
    // Where the wheels hang on the frame.
    k.box('orange', [0, Math.max(axle, 18), s * z], [w - tread * 2 - 8, 4.5, 5], 0.8);
    for (const v of [-1, 1]) {
      const x = v * (w / 2 - tread / 2);
      const r = tyre / 2;
      const f = tread / 2;
      k.group([x, r, s * z], [0, 90, 0], () => {
        k.turned('rubber', [0, 0, 0], [[r * 0.56, -f * 0.86], [r * 0.84, -f], [r * 0.95, -f * 0.8], [r, -f * 0.4], [r, f * 0.4], [r * 0.95, f * 0.8], [r * 0.84, f], [r * 0.56, f * 0.86]], 36);
        // Grooves round the tread.
        for (const q of [-0.42, 0, 0.42]) k.turned('black', [0, 0, 0], [[r + 0.12, f * q - 0.35], [r + 0.12, f * q + 0.35]], 36);
        k.turned('silver', [0, 0, 0], [[0, -f * 0.5], [r * 0.36, -f * 0.5], [r * 0.46, -f * 0.84], [r * 0.6, -f * 0.9], [r * 0.6, f * 0.9], [r * 0.46, f * 0.84], [r * 0.36, f * 0.5], [0, f * 0.5]], 28);
        k.turned('steel', [0, 0, 0], [[0, -f * 0.9], [r * 0.14, -f * 0.9], [r * 0.14, f * 0.9], [0, f * 0.9]], 14);
        for (let n = 0; n < 5; n++) for (const q of [-1, 1]) k.ball('steel', [Math.cos((n * 2 * Math.PI) / 5) * r * 0.27, Math.sin((n * 2 * Math.PI) / 5) * r * 0.27, q * f * 0.54], [0.8, 0.8, 0.6], 8);
      });
      k.rod('steel', [v * (w / 2 - tread - 6), r, s * z], [v * (w / 2 - tread + 1), r, s * z], 3.4);
    }
  }
  // The deck: narrow between the wheels, wide in the middle.
  const y = top - thick / 2;
  const between = w - tread * 2 - 8;
  const middle = l - tyre * 2 - 10;
  k.box('fabric', [0, y, 0], [between, thick, l - 10], 0.7);
  for (const s of [-1, 1]) {
    const side = (w - between) / 2 + 4;
    k.box('fabric', [s * (between / 2 + side / 2 + 0.25), y - 0.4, 0], [side, thick, middle], 0.7);
    k.box('orange', [s * (between / 2 + side * 0.4), top - thick - 1.6, 0], [side * 0.8, 3, 5], 0.6);
    for (const v of [-1, 1]) for (const q of [-1, 1]) k.rod('steel', [s * between * 0.36, top - 0.1, (v * l) / 4 + q * 8], [s * between * 0.36, top + 0.25, (v * l) / 4 + q * 8], 1.6, 1.6, 12);
  }
  // The camera tie-down let into the middle.
  k.rod('steel', [0, top - 0.2, 0], [0, top + 0.1, 0], 9, 9, 28);
  k.rod('black', [0, top, 0], [0, top + 0.45, 0], 3, 3, 16);
  // The push bar, leaning back a little.
  const wide = 13;
  const bar = 102;
  k.group([0, 20, -l / 2 + 5], [-6, 0, 0], () => {
    for (const s of [-1, 1]) {
      k.rod('orange', [s * wide, 0, 0], [s * wide, bar - 20, 0], 3, 3, 14);
      k.box('steel', [s * wide, 2, 0], [5, 7, 5], 0.8);
    }
    k.rod('orange', [-wide, bar - 40, 0], [wide, bar - 40, 0], 2.6, 2.6, 14);
    const out = 30;
    k.rod('orange', [-out + 8, bar - 20, 0], [out - 8, bar - 20, 0], 3, 3, 14);
    for (const s of [-1, 1]) k.rod('rubber', [s * (out - 12), bar - 20, 0], [s * out, bar - 20, 0], 4, 4, 16);
  });
  // The pull bar steers the wheels: a T in the middle, folded up before the push bar.
  const t0: P3 = [0, 20, -l / 2 + 13];
  const t1: P3 = [0, 91, -l / 2 + 7];
  k.rod('orange', t0, t1, 2.8, 2.8, 14);
  k.box('steel', t0, [6, 5, 6], 0.8);
  k.rod('rubber', [t1[0] - 12, t1[1], t1[2]], [t1[0] - 3, t1[1], t1[2]], 3.8, 3.8, 16);
  k.rod('rubber', [t1[0] + 3, t1[1], t1[2]], [t1[0] + 12, t1[1], t1[2]], 3.8, 3.8, 16);
  k.rod('orange', [t1[0] - 4, t1[1], t1[2]], [t1[0] + 4, t1[1], t1[2]], 2.8, 2.8, 14);
  if (mount?.kind === 'crane') crane(k, mount);
  else if (mount) {
    column(k, mount.x, mount.z, mount.footCm - 20);
    bowl(k, mount.x, mount.footCm, mount.z);
    // (No room for it with the camera further back.)
    if (mount.z > 15) dollySeat(k, Math.max(-28, mount.z - 62));
  }
  return k.done();
}

/** What holds a board up: a C-stand behind it, and a clamp across the back. */
export function boardStand(w: number, y0: number, y1: number): Model {
  const k = new Kit();
  const m = (y0 + y1) / 2;
  cStandAt(k, [0, m, -9]);
  k.rod('silver', [-w * 0.3, m, -4.5], [w * 0.3, m, -4.5], 1.7);
  k.rod('silver', [0, m, -9], [0, m, -4], 1.7);
  for (const s of [-1, 1]) k.box('black', [s * w * 0.3, m, -3], [5, 7, 4], 0.6);
  return k.done();
}

/** A Big Ben clamp: the jaws round the pole on top of a stand. */
function bigBen(k: Kit) {
  k.rod('silver', [-4.5, 0, 0], [4.5, 0, 0], 8.4);
  k.box('steel', [0, -5.5, 0], [6, 5, 7], 0.8);
  k.rod('metal', [0, -14, 0], [0, -6, 0], 3.4);
  k.rod('steel', [0, -3, 4], [0, -3, 11], 1.8);
  k.rod('steel', [-4, -3, 11], [4, -3, 11], 1.3);
}

/** Two combo stands with a pole `w` long clamped across them at `h`. */
export function goalPost(w: number, h: number): Model {
  const k = new Kit();
  k.rod('silver', [-w / 2 - 12, h, 0], [w / 2 + 12, h, 0], 4.8);
  for (const s of [-1, 1])
    k.group([(s * w) / 2, 0, 0], [0, 0, 0], () => {
      for (const part of standModel(h - 14, 'combo')) k.add(part.stuff, part.geometry);
      k.group([0, h, 0], [0, 0, 0], () => bigBen(k));
    });
  return k.done();
}

/** How far the feet of a backdrop's stand come forward, cm. */
export function footReach(h: number): number {
  let far = 0;
  for (const part of standModel(h - 9, 'light')) {
    const p = part.geometry.positions;
    for (let k = 2; k < p.length; k += 3) far = Math.max(far, Math.abs(p[k]!) * 100);
  }
  return far;
}

/** A backdrop's light stands and the thin bar across their tops, `w` cm of paper between them; the paper itself is drawn apart. */
export function backdropFrame(w: number, h: number): Model {
  const k = new Kit();
  const at = barStands(w);
  const end = at[at.length - 1]!;
  k.rod('black', [-end - 5, h, 0], [end + 5, h, 0], 3.2, 3.2, 16);
  for (const x of at) {
    const last = Math.abs(x) > end - 1;
    // One in the middle stands well behind the paper, its feet clear of it, and an arm reaches the bar.
    const z = last ? 0 : footReach(h) + 6;
    k.group([x, 0, z], [0, 0, 0], () => {
      for (const part of standModel(h - 9, 'light')) k.add(part.stuff === 'metal' ? 'black' : part.stuff, part.geometry);
      // The bracket on its top: a socket with a knob, and the ring round the bar.
      k.rod('black', [0, h - 13, 0], [0, h - 4, 0], 4.4, 4.4, 20);
      k.rod('steel', [0, h - 8, 0], [last ? Math.sign(x) * 5 : 0, h - 8, last ? 0 : 5], 1.1);
      if (last) k.box('black', [Math.sign(x) * 6, h - 8, 0], [2.4, 4.6, 1.4], 0.5);
      else k.rod('black', [0, h - 5, 0], [0, h, -z], 2);
    });
    if (last) k.box('black', [x, h, 0], [5.4, 5.6, 5.4], 0.9);
  }
  return k.done();
}

/** The clamp a light hangs from a pole with (the pole through its middle). */
export function pipeClamp(): Model {
  const k = new Kit();
  k.rod('black', [-2.4, 0, 0], [2.4, 0, 0], 8);
  k.box('black', [0, -4.5, 0], [4.8, 5, 5], 0.8);
  k.rod('steel', [0, -1, 3], [0, -1, 9], 1.6);
  k.rod('steel', [-3, -1, 9], [3, -1, 9], 1.2);
  return k.done();
}
