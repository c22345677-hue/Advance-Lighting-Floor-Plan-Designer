// Models of the lighting gear for the camera views: each kind of fixture with its modifiers,
// yoke and stand, grip arms and the camera on its tripod. A fixture's origin is where it sits on
// the plan at its rigged height; it faces +z.
import type { LightStyle } from '../../model/emitter';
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
  k.turned('glow', [0, 0, 0], [[w / 2 - 1.3, z1 - 2], [0, z1 - 1.4]], 32);
}

/** The bowl of a hard reflector, bright inside. */
function reflector(k: Kit, z0: number, z1: number, w: number, ring: number) {
  const r0 = ring / 2;
  const r1 = w / 2;
  const curve = [0, 0.15, 0.4, 0.7, 1].map((t) => [r0 + (r1 - r0) * Math.sqrt(t), z0 + (z1 - z0) * t] as const);
  k.turned('shell', [0, 0, 0], [...curve, [r1 + 0.4, z1]], 32);
  k.turned('glowSoft', [0, 0, 0], curve.map(([r, z]) => [Math.max(0.1, r - 0.35), z + 0.05] as const), 32, true);
  k.turned('glow', [0, 0, 0], [[r0 * 0.75, z0 + 0.4], [r0 * 0.4, z0 + 1.6], [0, z0 + 2]], 20);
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
  k.box('black', [0, h / 2, z], [w, 0.8, 1.4]);
  k.box('black', [0, -h / 2, z], [w, 0.8, 1.4]);
  return d;
}

/** The honeycomb of a fabric grid across the front. */
function eggcrate(k: Kit, z: number, w: number, h: number, depth: number) {
  const nx = Math.max(3, Math.round(w / 9));
  const ny = Math.max(2, Math.round(h / 9));
  for (let i = 0; i <= nx; i++) k.box('fabric', [-w / 2 + (w * i) / nx, 0, z + depth / 2], [0.35, h, depth], 0);
  for (let i = 0; i <= ny; i++) k.box('fabric', [0, -h / 2 + (h * i) / ny, z + depth / 2], [w, 0.35, depth], 0);
}

/** The U a fixture tilts in, down to the spigot of its stand. */
function yoke(k: Kit, half: number, drop: number, z = 0, stuff: Stuff = 'metal') {
  const x = half + 1.6;
  k.box(stuff, [-x, -drop / 2, z], [0.7, drop + 3, 3.2], 0.3);
  k.box(stuff, [x, -drop / 2, z], [0.7, drop + 3, 3.2], 0.3);
  k.box(stuff, [0, -drop - 1.5, z], [x * 2 + 0.7, 0.8, 3.2], 0.3);
  k.rod('metal', [0, -drop - 7, z], [0, -drop - 1, z], 3.4);
  for (const s of [-1, 1]) k.rod('rubber', [s * (x + 0.3), 0, z], [s * (x + 2.6), 0, z], 4.6, 4);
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
  let behind = false;
  let doors: Doors | undefined;
  const hang = (half: number, down: number, z: number) => {
    yoke(y, half, down);
    pivot = z;
    drop = down + 7;
  };
  const { w, d } = f;
  let front = d / 2;
  let faceW = w;
  let faceH = f.h;
  const main = f.mods.some((m) => ['softbox', 'lantern', 'dome', 'reflector', 'fresnel', 'projection', 'parallel-beam'].includes(m.type));

  /** The head of a COB light: housing, cooling fins, handle, control panel and mount. */
  const cobHead = (hw: number, len: number, back: number) => {
    const hh = hw * 1.02;
    const r = Math.min(3, hw * 0.12);
    k.box('shell', [0, 0, back + len / 2], [hw, hh, len], r);
    for (let i = 0; i < 7; i++) k.box('black', [0, 0, back + len * (0.1 + i * 0.055)], [hw + 0.5, hh * 0.72, len * 0.022], 0.1);
    k.box('black', [0, 0, back - 0.1], [hw * 0.76, hh * 0.5, 0.6], 0.2);
    k.box('screen', [0, hh * 0.08, back - 0.35], [hw * 0.34, hh * 0.2, 0.3], 0.1);
    if (hw > 12) {
      k.path('black', [[0, hh / 2, back + len * 0.18], [0, hh / 2 + 4, back + len * 0.24], [0, hh / 2 + 4, back + len * 0.66], [0, hh / 2, back + len * 0.72]], 1.9);
      k.box('red', [hw * 0.36, hh / 2 + 0.05, back + len * 0.84], [hw * 0.12, 0.3, len * 0.08], 0.1);
    }
    hang(hw / 2, hh / 2 + 6, back + len * 0.52);
  };

  switch (f.style) {
    case 'monolight':
    case 'compact':
    case 'cob-reflector': {
      const refl = f.style === 'cob-reflector' ? d * 0.34 : 0;
      cobHead(w, d - refl - 2.5, -d / 2);
      const ring = Math.min(w * 0.92, 16);
      const z = d / 2 - refl - 2.5;
      k.turned('metal', [0, 0, 0], [[0, z], [ring / 2 + 0.6, z], [ring / 2 + 0.6, z + 2.5], [ring / 2 - 0.4, z + 2.5], [ring / 2 - 0.8, z + 1.4], [0, z + 1.4]], 28);
      if (refl) {
        reflector(k, z + 2, d / 2, w * 1.5, ring * 0.86);
        faceW = faceH = w * 1.5;
      } else {
        if (!main) k.ball('glow', [0, 0, z + 1.4], [ring * 0.3, ring * 0.3, ring * 0.2], 16);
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
      const r = w / 2;
      const z1 = d / 2 - (f.style === 'fresnel' ? d * 0.12 : 0);
      k.turned('shell', [0, 0, 0], [[0, -d / 2], [r * 0.72, -d / 2], [r * 0.9, -d / 2 + d * 0.08], [r * 0.94, z1 - d * 0.2], [r, z1 - d * 0.18], [r, z1], [r * 0.86, z1], [r * 0.86, z1 - 2.5]], 32);
      // Vents along the top, the lens in its ring.
      for (let i = 0; i < 6; i++) k.box('black', [0, r * 0.9, -d * 0.3 + i * d * 0.075], [r * 0.9, 1.6, d * 0.03], 0.2);
      k.turned('glow', [0, 0, 0], [[r * 0.86, z1 - 2.4], [r * 0.6, z1 - 1.2], [0, z1 - 0.3]], 32);
      if (f.style === 'fresnel') for (const q of [0.78, 0.62, 0.46, 0.3]) k.turned('glowSoft', [0, 0, 0], [[r * q, z1 - 1.4], [r * q + 0.25, z1 - 0.35 - q], [r * q - 0.25, z1 - 0.25 - q]], 32);
      hang(r, r + 6, -d * 0.02);
      k.rod('rubber', [0, -r * 0.4, -d / 2 - 2.5], [0, -r * 0.4, -d / 2], 4);
      faceW = faceH = w * 0.92;
      if (f.style === 'fresnel' && !f.mods.some((m) => m.type === 'barndoors')) doors = barndoors(k, z1, w * 0.94, w * 0.94, w * 0.5, f.doors);
      front = z1;
      break;
    }
    case 'spot': {
      const r = w * 0.36;
      k.box('shell', [0, r * 0.15, -d * 0.34], [r * 2.1, r * 2.3, d * 0.3], 2);
      for (let i = 0; i < 5; i++) k.box('black', [0, r * 0.15, -d * 0.45 + i * d * 0.05], [r * 2.2, r * 1.6, d * 0.014], 0.1);
      k.turned('shell', [0, 0, 0], [[r * 0.95, -d * 0.2], [r * 0.95, -d * 0.02], [r * 0.7, 0], [r * 0.7, d * 0.42], [r * 0.86, d * 0.43], [r * 0.86, d / 2], [r * 0.62, d / 2], [r * 0.62, d / 2 - 3]], 28);
      k.turned('glow', [0, 0, 0], [[r * 0.62, d / 2 - 3], [0, d / 2 - 1.5]], 28);
      for (const a of [0, 90, 180, 270]) k.group([0, 0, -d * 0.1], [0, 0, a], () => k.box('steel', [0, r * 1.15, 0], [r * 0.7, r * 0.6, 0.2], 0));
      hang(r * 1.05, w / 2 + 6, -d * 0.05);
      faceW = faceH = r * 1.5;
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
        k.box('shell', [0, 0, 0], [w, h, t], Math.min(1.2, t * 0.4));
        front = t / 2;
        if (!f.mods.some((m) => m.type === 'softbox')) k.box('glow', [0, 0, t / 2], [w - lip * 2, h - lip * 2, 0.7], 0.2);
        if (f.style === 'mat') {
          // The spring frame behind it.
          for (const s of [-1, 1]) k.rod('steel', [-w / 2 + 1, (-s * h) / 2 + s, -1.6], [w / 2 - 1, (s * h) / 2 - s, -1.6], 1.4);
          k.box('black', [0, 0, -2.4], [12, 12, 2.4], 0.6);
        } else if (f.style === 'panel') {
          for (let i = 0; i < Math.floor(w / 6); i++) k.box('black', [-w / 2 + 4 + i * 6, h * 0.12, -t / 2 - 0.4], [1, h * 0.52, 1.6], 0.1);
          k.box('shell', [0, -h * 0.28, -t / 2 - 2], [Math.min(w * 0.6, 26), h * 0.26, 4], 0.8);
          k.box('screen', [0, -h * 0.28, -t / 2 - 4.1], [Math.min(w * 0.2, 9), h * 0.13, 0.2], 0);
        }
      }
      if (f.style === 'panel') hang(w / 2, h / 2 + 3, 0);
      else {
        behind = true;
        pivot = f.style === 'mat' ? -4 : -front - 1;
      }
      break;
    }
    case 'ring': {
      const r = w / 2;
      const t = r * 0.16;
      const pts = (rr: number) => Array.from({ length: 13 }, (_, i) => [r - t + Math.cos((i / 12) * Math.PI * 2) * rr, Math.sin((i / 12) * Math.PI * 2) * rr] as const);
      k.turned('glow', [0, 0, 1.2], pts(t * 0.86).reverse(), 48);
      k.turned('shell', [0, 0, -0.6], pts(t).reverse(), 48);
      k.box('black', [0, 0, -t - 0.6], [3, r * 2 - t, 1.4], 0.4);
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
        k.rod('glow', [-w / 2 + cap, 0, 0], [w / 2 - cap, 0, 0], r * 2, r * 2, 20);
        k.box('shell', [0, 0, -r * 0.55], [w - cap, r * 1.5, r * 0.95], 0.3);
        for (const s of [-1, 1]) k.rod('black', [s * (w / 2 - cap), 0, 0], [(s * w) / 2, 0, 0], r * 2.15, r * 2.15, 20);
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
      drop = r * 0.92;
      const ry = f.style === 'balloon' ? r * 0.86 : r * 0.92;
      k.ball('glow', [0, 0, 0], [r, ry, r], 36);
      if (f.style === 'lantern') {
        // Bamboo hoops, and the rings top and bottom.
        for (let i = 1; i < 12; i++) {
          const a = (i / 12) * Math.PI;
          const rr = Math.sin(a) * r + 0.12;
          const y = Math.cos(a) * ry;
          k.group([0, y, 0], [90, 0, 0], () => k.turned('glowSoft', [0, 0, 0], [[rr, -0.22], [rr + 0.18, 0], [rr, 0.22]], 36));
        }
        for (const s of [-1, 1]) k.group([0, s * (ry - 0.6), 0], [90, 0, 0], () => k.turned('black', [0, 0, 0], [[r * 0.2, -0.8], [r * 0.24, 0], [r * 0.2, 0.8]], 24));
      } else {
        for (const s of [-1, 1]) k.group([0, s * (ry - 0.6), 0], [90, 0, 0], () => k.turned('fabric', [0, 0, 0], [[0, -1.5], [r * 0.3, -1.5], [r * 0.3, 1.5], [0, 1.5]], 24));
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
        k.ball('glow', [0, 0, front + m.w * 0.45], [m.w / 2, m.w / 2, m.w / 2], 32);
        k.turned('black', [0, 0, 0], [[ring / 2 + 1, front - 0.5], [ring / 2 + 1, front + 1.5], [0, front + 1.5]], 24);
        front += m.w * 0.95;
        faceW = faceH = m.w;
        break;
      case 'fresnel':
      case 'projection':
      case 'adapter': {
        const r = m.w / 2;
        k.turned('shell', [0, 0, 0], [[r * 0.7, front], [r * 0.95, front + depth * 0.2], [r * 0.95, front + depth * 0.8], [r, front + depth * 0.82], [r, front + depth], [r * 0.84, front + depth], [r * 0.84, front + depth - 2]], 32);
        k.turned('black', [0, 0, 0], [[r * 0.97, front + depth * 0.4], [r * 1.02, front + depth * 0.42], [r * 1.02, front + depth * 0.58], [r * 0.97, front + depth * 0.6]], 32);
        if (m.type !== 'adapter') k.turned('glow', [0, 0, 0], [[r * 0.84, front + depth - 2], [r * 0.5, front + depth - 1], [0, front + depth - 0.4]], 32);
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
  return { head: k.done(), yoke: y.done(), pivot, drop, behind, lamp: f.style === 'practical', gel, face, doors };
}

/** A light stand up to `h` cm: tripod legs with braces, three sections with their collars. */
export function standModel(h: number, kind: 'light' | 'c' | 'combo' | 'lamp' = 'light'): Model {
  const k = new Kit();
  if (kind === 'lamp') {
    k.group([0, 0, 0], [-90, 0, 0], () => k.turned('steel', [0, 0, 0], [[0, 0], [13, 0], [13, 1.2], [3, 2.6], [1, 4], [1, Math.max(5, h)], [0, Math.max(5, h)]], 32));
    return k.done();
  }
  const c = kind === 'c';
  const fat = kind === 'combo' ? 1.35 : 1;
  const stuff: Stuff = c ? 'silver' : 'metal';
  const collar = Math.min(h * 0.5, c ? 28 : 52 * fat);
  for (const [i, a] of [90, 210, 330].entries()) {
    const x = Math.cos((a * Math.PI) / 180);
    const z = Math.sin((a * Math.PI) / 180);
    if (c) {
      // A turtle base: each leg bends out, at its own height.
      const y = collar - i * 5;
      k.path(stuff, [[x * 2, y, z * 2], [x * 12, y + 1, z * 12], [x * 34, 4, z * 34], [x * 42, 1.6, z * 42]], 2.5);
    } else {
      const R = 48 * fat;
      k.rod(stuff, [x * 3, collar, z * 3], [x * R, 1.5, z * R], 2.1 * fat);
      k.rod(stuff, [x * 3, collar * 0.3, z * 3], [x * R * 0.52, collar * 0.5, z * R * 0.52], 1.4 * fat);
      k.ball('rubber', [x * R, 1.6, z * R], [1.8, 1.6, 1.8], 10);
    }
  }
  const s = [0.42, 0.72, 1].map((t) => Math.max(collar + 4, h * t));
  let y = c ? collar - 14 : collar * 0.25;
  [3.6, 2.9, 2.2].forEach((d, i) => {
    k.rod(stuff, [0, y, 0], [0, s[i]!, 0], d * fat);
    if (i < 2 && s[i]! < h - 1) {
      k.rod('black', [0, s[i]! - 5, 0], [0, s[i]!, 0], (d + 1.6) * fat);
      k.rod('black', [0, s[i]! - 2.5, 0], [4.4 * fat, s[i]! - 2.5, 0], 1.3);
      k.box('black', [5 * fat, s[i]! - 2.5, 0], [1.4, 4, 1.4], 0.5);
    }
    y = s[i]! - 4;
  });
  k.rod('black', [0, collar - 2, 0], [0, collar + 2.5, 0], 6 * fat);
  return k.done();
}

/** A grip head: the two discs that clamp an arm, with the T-handle. */
export function gripHead(): Model {
  const k = new Kit();
  k.rod('silver', [0, 0, -2.6], [0, 0, 2.6], 6.4);
  k.rod('steel', [0, 0, 2.6], [0, 0, 5], 2);
  k.rod('steel', [-4, 0, 5], [4, 0, 5], 1.3);
  k.rod('silver', [0, -6, 0], [0, 0, 0], 3.6);
  return k.done();
}

/** A sandbag or shot bag draped over its strap. */
export function sandbag(): Model {
  const k = new Kit();
  for (const s of [-1, 1]) k.ball('blue', [s * 7.5, -9, 0], [6.5, 10, 5], 16);
  k.box('black', [0, 1, 0], [9, 0.8, 4], 0.3);
  return k.done();
}

/** A cinema camera on its tripod, the lens at `h` cm. */
export function cameraModel(h: number): Model {
  const k = new Kit();
  k.group([0, h, 0], [0, 0, 0], () => {
    k.box('shell', [0, 0, -4], [13, 15, 24], 1.2);
    k.box('black', [7, 1, -5], [1.4, 10, 16], 0.4);
    k.box('screen', [7.8, 2.5, -7], [0.2, 4, 7], 0);
    k.box('black', [0, 0, -20], [11, 13, 8], 1); // battery
    // Lens with its focus and iris rings, then the matte box and its top flag.
    k.turned('black', [0, 0, 0], [[4.6, 7], [5.2, 8], [5.2, 12], [5.6, 12.2], [5.6, 14], [5.2, 14.2], [5.2, 17], [5.6, 17.2], [5.6, 19], [5.8, 19.2], [5.8, 23], [4.9, 23], [4.9, 21]], 28);
    k.turned('glass', [0, 0, 0], [[4.9, 21], [3, 21.9], [0, 22.3]], 24);
    for (const s of [-1, 1]) {
      k.box('black', [0, s * 6.8, 25], [18, 0.5, 9], 0.1);
      k.box('black', [s * 8.8, 0, 25], [0.5, 13.6, 9], 0.1);
      k.rod('steel', [s * 3, -9.6, -14], [s * 3, -9.6, 24], 1.5);
    }
    k.group([0, 7, 29], [-28, 0, 0], () => k.box('black', [0, 0, 5], [18, 0.3, 11], 0));
    // Handle, viewfinder and monitor on top.
    k.path('black', [[0, 7, -12], [0, 13, -11], [0, 13, 5], [0, 7, 6]], 2.4);
    k.group([-9, 15, 3], [0, 0, 0], () => {
      k.box('shell', [0, 0, 0], [15, 9.5, 2], 0.6);
      k.box('screen', [0, 0, -1.05], [13.4, 7.8, 0.2], 0);
    });
    k.rod('black', [-4, 13, 2], [-8, 14, 3], 1.4);
    // Fluid head and pan bar.
    k.box('black', [0, -12, -2], [9, 2, 20], 0.5);
    k.rod('shell', [-6.5, -17, -2], [6.5, -17, -2], 9);
    k.rod('shell', [0, -26, -2], [0, -18, -2], 11, 9);
    k.rod('metal', [5, -17, -6], [13, -28, -48], 1.8);
    k.rod('rubber', [11.4, -26, -40], [13.2, -28.4, -50], 3.2);
  });
  const top = h - 26;
  for (const a of [90, 210, 330]) {
    const x = Math.cos((a * Math.PI) / 180);
    const z = Math.sin((a * Math.PI) / 180);
    const p = (t: number, side: number): P3 => [x * (5 + 45 * t) - z * side, top * (1 - t) + 2 * t, -2 + z * (5 + 45 * t) + x * side];
    for (const s of [-2.6, 2.6]) k.rod('metal', p(0, s), p(0.55, s), 2.4);
    k.rod('black', p(0.45, 0), p(1, 0), 2.8);
    k.box('black', p(0.52, 0), [7, 5, 7], 1);
    k.rod('metal', p(0.72, 0), [0, top * 0.24, -2], 1.4);
    k.ball('rubber', p(1, 0), [2.4, 2, 2.4], 10);
  }
  k.rod('shell', [0, top - 4, -2], [0, top + 1, -2], 15);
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
    k.group([0, 0, -6], [0, 0, 0], () => {
      for (const part of standModel(m, 'c')) k.add(part.stuff, part.geometry);
      k.rod('silver', [0, m, 0], [0, m, 6], 3);
    });
  return k.done();
}

/** What holds a flag up: a C-stand behind it with a short arm. */
export function flagStand(w: number, y0: number, y1: number): Model {
  const k = new Kit();
  const m = (y0 + y1) / 2;
  const x = w / 2 + 22;
  k.group([x, 0, -4], [0, 0, 0], () => {
    for (const part of standModel(m + 8, 'c')) k.add(part.stuff, part.geometry);
  });
  k.rod('silver', [x + 8, m + 2, -1], [w / 2 - 2, m, 0], 1.7);
  k.rod('silver', [x, m + 1, -4], [x, m + 1, 1], 6);
  // The wire edge of the flag itself.
  for (const [a, b] of [
    [[-w / 2, y0], [w / 2, y0]], [[-w / 2, y1], [w / 2, y1]], [[-w / 2, y0], [-w / 2, y1]], [[w / 2, y0], [w / 2, y1]],
  ] as const) k.rod('steel', [a[0]!, a[1]!, 0], [b[0]!, b[1]!, 0], 1.1, 1.1, 6);
  return k.done();
}

/** What holds a board up: a C-stand behind it, its arm along the back. */
export function boardStand(w: number, y0: number, y1: number): Model {
  const k = new Kit();
  const m = (y0 + y1) / 2;
  k.group([0, 0, -9], [0, 0, 0], () => {
    for (const part of standModel(m + 6, 'c')) k.add(part.stuff, part.geometry);
  });
  k.rod('silver', [-w * 0.3, m, -4.5], [w * 0.3, m, -4.5], 1.7);
  k.rod('silver', [0, m, -11], [0, m, -3], 6);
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

/** The clamp a light hangs from a pole with (the pole through its middle). */
export function pipeClamp(): Model {
  const k = new Kit();
  k.rod('black', [-2.4, 0, 0], [2.4, 0, 0], 8);
  k.box('black', [0, -4.5, 0], [4.8, 5, 5], 0.8);
  k.rod('steel', [0, -1, 3], [0, -1, 9], 1.6);
  k.rod('steel', [-3, -1, 9], [3, -1, 9], 1.2);
  return k.done();
}
