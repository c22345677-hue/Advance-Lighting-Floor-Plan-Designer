// How hair lies: every cut has a flow (strands radiating from the crown, falling from a parting,
// or drawn back to a bun). The shape's locks follow it, and so does a picture of fine strands laid
// over it, which gives the detail without a single extra triangle. Centimetres, as in human.ts.
import { ell, noise, type Geometry, type P3 } from './sculpt';

export type HairStyle = 'short' | 'side' | 'curly' | 'bob' | 'long' | 'bun' | 'buzz';

const step = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const TAU = Math.PI * 2;
/** How much of the head one picture of strands covers: across them and along them. */
const TILE = [5, 14] as const;

interface Flow {
  /** Across the strands and along them, for a point on the side of the parting that `c` is on. */
  uv(p: P3, c: P3): [number, number];
  /** Locks: about −1 to 1, long along the strands. */
  locks(x: number, y: number, z: number): number;
}

const CENTRE: P3 = [0, 3.3, -0.9];

/** Strands that spread from a point on the head, turning a little as they go. */
function whorl(pole: P3, twist: number, centre: P3 = CENTRE, tiles = 8, fine = 1): Flow {
  const l = Math.hypot(...pole);
  const [a, b, c] = pole.map((v) => v / l) as unknown as P3;
  // Two directions square to the pole, one of them level.
  const f = Math.hypot(a, c) || 1;
  const e: P3 = [c / f, 0, -a / f];
  const g: P3 = [b * e[2], c * e[0] - a * e[2], -b * e[0]];
  const at = (x: number, y: number, z: number): [number, number] => {
    const [dx, dy, dz] = [x - centre[0], y - centre[1], z - centre[2]];
    const down = Math.acos(Math.max(-1, Math.min(1, (dx * a + dy * b + dz * c) / (Math.hypot(dx, dy, dz) || 1))));
    return [Math.atan2(dx * e[0] + dy * e[1] + dz * e[2], dx * g[0] + dy * g[1] + dz * g[2]) + twist * down, down];
  };
  return {
    uv(p, q) {
      const [az, down] = at(...p);
      const near = at(...q)[0];
      // The same turn of the circle as the triangle it belongs to.
      const turn = az - Math.round((az - near) / TAU) * TAU;
      return [(turn / TAU) * tiles, (down * 9 * fine) / TILE[1]];
    },
    locks(x, y, z) {
      const [az, down] = at(x, y, z);
      const r = 3.1 * Math.min(1, down * 1.6);
      const [s, t] = [Math.sin(az) * r, Math.cos(az) * r];
      return (0.65 * noise(s, t, down * 1.1) + 0.35 * noise(s * 2.1, t * 2.1, down * 1.6 + 7)) * step(0.1, 0.8, down);
    },
  };
}

/** Long hair: from the front of a parting outwards all round, and then straight down. */
function falling(partX: number, partZ: number, wave: number): Flow {
  const R = 7;
  const at = (x: number, y: number, z: number, near?: number): [u: number, v: number, az: number] => {
    const [dx, dz] = [x - partX, z - partZ];
    let az = Math.atan2(dx, -dz);
    if (near !== undefined) az -= Math.round((az - near) / TAU) * TAU;
    const along = Math.hypot(dx, dz) - y + 10;
    // Round the front edge of the hair the strands go on side by side, inwards.
    const inward = Math.max(0, 8.5 - Math.hypot(x, ((z + 2.4) * 8.5) / 8.6)) * step(4, -1, y) * step(-3, 1.5, z);
    const u = az * R + Math.sign(az) * inward * 1.5;
    return [u + wave * (Math.sin(along * 0.33 + u * 0.3) + 0.5 * Math.sin(along * 0.61 - u * 0.5)), along, az];
  };
  return {
    uv(p, c) {
      const [u, v] = at(...p, at(...c)[2]);
      return [u / TILE[0], v / TILE[1]];
    },
    locks(x, y, z) {
      const [u, v, az] = at(x, y, z);
      return (0.65 * noise(u * 0.42, v * 0.08, 3) + 0.35 * noise(u * 0.95, v * 0.12, 9)) * Math.min(1, (Math.PI - Math.abs(az)) * 2) * step(0.5, 4, Math.hypot(x - partX, z - partZ));
    },
  };
}

export const KNOT: P3 = [0, 7.6, -10.4];

const crown = whorl([0.1, 0.8, -0.6], 0.45);
const swept = whorl([0.42, 0.84, -0.36], -0.75);
const drawn = whorl([0, 0.42, -0.91], 0);
const coil = whorl([0, 0.42, -0.91], 0, KNOT, 1);
const FLOWS: Record<HairStyle, Flow> = {
  short: crown,
  side: swept,
  curly: crown,
  buzz: crown,
  bob: falling(1.2, 4.5, 0.08),
  long: falling(1.2, 4.5, 0.2),
  bun: {
    uv(p, c) {
      if (ell(c[0] - KNOT[0], c[1] - KNOT[1], c[2] - KNOT[2], 3.3, 3.1, 2.9) > 0.5) return drawn.uv(p, c);
      // Wound round itself.
      const [u, v] = coil.uv(p, c);
      return [v * 3 + u, u * 2];
    },
    locks: drawn.locks,
  },
};
export const flowOf = (s: HairStyle): Flow => FLOWS[s];

/** Lays the picture of strands along the flow. Triangles across a parting get corners of their own. */
export function combed(g: Geometry, style: HairStyle): Geometry {
  const flow = FLOWS[style];
  const { positions: p, normals: n, colors: c } = g;
  const at = (i: number): P3 => [p[i * 3]! * 100, p[i * 3 + 1]! * 100, p[i * 3 + 2]! * 100];
  const made = new Map<string, number>();
  const from: number[] = [];
  const uvs: number[] = [];
  const indices = new Uint32Array(g.indices.length);
  for (let k = 0; k < indices.length; k += 3) {
    const tri = [at(g.indices[k]!), at(g.indices[k + 1]!), at(g.indices[k + 2]!)] as const;
    const mid = [0, 1, 2].map((a) => (tri[0][a]! + tri[1][a]! + tri[2][a]!) / 3) as unknown as P3;
    for (let a = 0; a < 3; a++) {
      const i = g.indices[k + a]!;
      const [u, v] = flow.uv(tri[a]!, mid);
      const key = `${i} ${Math.round(u * 200)}`;
      let to = made.get(key);
      if (to === undefined) {
        made.set(key, (to = from.length));
        from.push(i);
        uvs.push(u, v);
      }
      indices[k + a] = to;
    }
  }
  const pull = (data: Float32Array, size: number) => {
    const out = new Float32Array(from.length * size);
    from.forEach((i, to) => out.set(data.subarray(i * size, i * size + size), to * size));
    return out;
  };
  return { positions: pull(p, 3), normals: pull(n, 3), indices, uvs: Float32Array.from(uvs), ...(c && { colors: pull(c, 4) }) };
}

// ---- The picture of strands -----------------------------------------------------------------

export interface HairPicture {
  size: number;
  /** Shade (sRGB grey) and, as alpha, how far each strand reaches where the hair thins out. */
  shade: Uint8Array;
  /** Which way the surface faces, as a normal map. */
  relief: Uint8Array;
}

/** Strands (or, for curly and cropped hair, small coils), seamless on every side. */
export function hairPicture(curls: boolean, size = 512): HairPicture {
  let seed = 7;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const height = new Float32Array(size * size).fill(-1);
  const tone = new Float32Array(size * size).fill(0.55);
  const reach = new Float32Array(size * size).fill(0.1);
  const wrap = (v: number) => ((Math.round(v) % size) + size) % size;
  const dab = (x: number, y: number, r: number, top: number, t: number, a: number) => {
    for (let q = -Math.ceil(r); q <= r; q++) {
      const round = 1 - (q / (r + 0.5)) ** 2;
      const i = wrap(y) * size + wrap(x + q);
      const h = top + round * r * 0.32;
      if (h > height[i]!) {
        height[i] = h;
        tone[i] = t * (0.8 + 0.2 * round);
        reach[i] = a;
      }
    }
  };
  if (curls) {
    for (let s = 0; s < 1500; s++) {
      const [cx, cy, r, w, start] = [rnd() * size, rnd() * size, 9 + rnd() * 17, 1.6 + rnd() * 2, rnd() * TAU];
      const [top, t, a, span] = [rnd() * 2.4, 0.62 + rnd() * 0.5, 0.15 + rnd() * 0.85, 2.5 + rnd() * 3];
      for (let q = 0; q < span; q += 0.7 / r) dab(cx + Math.cos(start + q) * r, cy + Math.sin(start + q) * r * 0.8, w, top + Math.sin((q / span) * Math.PI), t, a);
    }
  } else {
    for (let s = 0; s < 560; s++) {
      const [x, w, b1, b2, p1, p2] = [rnd() * size, 0.9 + rnd() * 1.7, 2 + rnd() * 6, rnd() * 3, rnd() * TAU, rnd() * TAU];
      const [top, t, a, dip] = [rnd() * 2.2, 0.8 + rnd() * 0.28, 0.12 + rnd() * 0.88, rnd() * TAU];
      for (let y = 0; y < size; y++) {
        const q = (y / size) * TAU;
        // Each one surfaces for part of its length and then goes under the others.
        dab(x + b1 * Math.sin(q + p1) + b2 * Math.sin(2 * q + p2), y, w, top + 1.3 * Math.sin(q + dip), t, a);
      }
    }
  }
  const shade = new Uint8Array(size * size * 4);
  const relief = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const at = (dx: number, dy: number) => height[wrap(y + dy) * size + wrap(x + dx)]!;
      const nx = (at(-1, 0) - at(1, 0)) * 0.45;
      const ny = (at(0, -1) - at(0, 1)) * 0.45;
      const l = Math.hypot(nx, ny, 1);
      relief.set([127.5 + (127.5 * nx) / l, 127.5 + (127.5 * ny) / l, 127.5 + 127.5 / l, 255], i * 4);
      const g = Math.min(255, Math.max(0, tone[i]! * (0.86 + 0.06 * Math.min(3, height[i]!)) * 228));
      shade.set([g, g, g, reach[i]! * 255], i * 4);
    }
  return { size, shade, relief };
}
