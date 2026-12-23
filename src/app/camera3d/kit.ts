// A small modelling kit for gear and furniture: rounded boxes, tubes, turned shapes. Pieces are
// collected by material and come out as one piece of geometry per material. Centimetres in,
// metres out; x across, y up, z the way the thing faces.
import type { Geometry, P3 } from './sculpt';

/** What a piece is made of (see `viewer.ts` for how each looks). */
export type Stuff =
  | 'glow' | 'glowSoft' | 'glowDim' | 'gel' | 'shell' | 'metal' | 'steel' | 'silver' | 'black' | 'fabric' | 'duvetyne' | 'rubber' | 'glass' | 'pane' | 'plaster' | 'screen'
  | 'wood' | 'darkWood' | 'paleWood' | 'white' | 'cream' | 'upholstery' | 'linen' | 'leaf' | 'bark' | 'pot' | 'paint' | 'diffusion' | 'green' | 'chroma' | 'blue' | 'red' | 'azure' | 'alu' | 'books1' | 'books2' | 'books3' | 'net' | 'net2' | 'bindGreen' | 'bindRed' | 'bindYellow' | 'orange';

interface Bucket {
  p: number[];
  n: number[];
  i: number[];
  /** Shades, only when some piece has them. */
  c: number[] | null;
}
export type Model = { stuff: Stuff; geometry: Geometry }[];
type Turn = (v: P3) => P3;

export class Kit {
  private buckets = new Map<Stuff, Bucket>();
  private stack: { turn: Turn; at: P3 }[] = [];

  private bucket(s: Stuff): Bucket {
    let b = this.buckets.get(s);
    if (!b) this.buckets.set(s, (b = { p: [], n: [], i: [], c: null }));
    return b;
  }

  /** Everything built inside `make` is moved to `at` and turned (degrees about x, then y, then z). */
  group(at: P3, rot: P3, make: () => void) {
    const [a, b, c] = rot.map((d) => (d * Math.PI) / 180) as [number, number, number];
    const turn: Turn = ([x, y, z]) => {
      const y1 = y * Math.cos(a) - z * Math.sin(a);
      const z1 = y * Math.sin(a) + z * Math.cos(a);
      const x2 = x * Math.cos(b) + z1 * Math.sin(b);
      const z2 = -x * Math.sin(b) + z1 * Math.cos(b);
      return [x2 * Math.cos(c) - y1 * Math.sin(c), x2 * Math.sin(c) + y1 * Math.cos(c), z2];
    };
    this.stack.push({ turn, at });
    make();
    this.stack.pop();
  }

  /** Adds raw triangles (wound clockwise seen from outside, as the engine wants them). */
  raw(s: Stuff, p: ArrayLike<number>, n: ArrayLike<number>, i: ArrayLike<number>, c?: ArrayLike<number>) {
    const b = this.bucket(s);
    if (c && !b.c) b.c = new Array<number>((b.p.length / 3) * 4).fill(1);
    const base = b.p.length / 3;
    for (let k = 0; k < p.length; k += 3) {
      let v: P3 = [p[k]!, p[k + 1]!, p[k + 2]!];
      let m: P3 = [n[k]!, n[k + 1]!, n[k + 2]!];
      for (let g = this.stack.length - 1; g >= 0; g--) {
        const { turn, at } = this.stack[g]!;
        v = turn(v);
        v = [v[0] + at[0], v[1] + at[1], v[2] + at[2]];
        m = turn(m);
      }
      b.p.push(v[0], v[1], v[2]);
      b.n.push(m[0], m[1], m[2]);
    }
    for (let k = 0; b.c && k < (p.length / 3) * 4; k++) b.c.push(c ? c[k]! : 1);
    for (let k = 0; k < i.length; k++) b.i.push(base + i[k]!);
  }

  /** A box by its middle and full size, edges rounded by `r`. */
  box(s: Stuff, c: P3, size: P3, r = 0.4) {
    const h = size.map((v) => v / 2) as unknown as P3;
    const q = Math.min(r, ...h) * 0.999;
    const p: number[] = [];
    const n: number[] = [];
    const idx: number[] = [];
    const steps = (e: number) => (q < 0.05 ? [-e, e] : [-e, -e + q * 0.42, -e + q, e - q, e - q * 0.42, e]);
    for (let axis = 0; axis < 3; axis++)
      for (const side of [-1, 1]) {
        const u = (axis + 1) % 3;
        const w = (axis + 2) % 3;
        const us = steps(h[u]!);
        const ws = steps(h[w]!);
        const base = p.length / 3;
        for (const a of us)
          for (const b of ws) {
            const v = [0, 0, 0];
            v[axis] = side * h[axis]!;
            v[u] = a;
            v[w] = b;
            const m = [0, 0, 0];
            if (q < 0.05) m[axis] = side;
            else {
              const inner = v.map((x, k) => Math.max(-h[k]! + q, Math.min(h[k]! - q, x)));
              const d = v.map((x, k) => x - inner[k]!);
              const l = Math.hypot(d[0]!, d[1]!, d[2]!) || 1;
              for (let k = 0; k < 3; k++) {
                m[k] = d[k]! / l;
                v[k] = inner[k]! + m[k]! * q;
              }
            }
            p.push(c[0] + v[0]!, c[1] + v[1]!, c[2] + v[2]!);
            n.push(m[0]!, m[1]!, m[2]!);
          }
        const W = ws.length;
        for (let i = 0; i + 1 < us.length; i++)
          for (let j = 0; j + 1 < W; j++) {
            const a = base + i * W + j;
            if (side > 0) idx.push(a, a + W + 1, a + W, a, a + 1, a + W + 1);
            else idx.push(a, a + W, a + W + 1, a, a + W + 1, a + 1);
          }
      }
    this.raw(s, p, n, idx);
  }

  /**
   * A shape turned about its own z axis: `profile` is [radius, z] from back to front, smooth or
   * faceted; `at` is where z = 0 is. `sides` 4 with `flat` makes square things.
   */
  turned(s: Stuff, at: P3, profile: readonly (readonly [number, number])[], sides = 24, inside = false) {
    const p: number[] = [];
    const n: number[] = [];
    const idx: number[] = [];
    const flip = inside ? -1 : 1;
    // Each stretch has its own normals, so corners stay crisp; gentle bends are smoothed.
    const slope = profile.slice(1).map(([r, z], k) => {
      const [r0, z0] = profile[k]!;
      const l = Math.hypot(r - r0, z - z0) || 1;
      return [(z - z0) / l, -(r - r0) / l] as const;
    });
    const blend = (k: number, m: number) => {
      const a = slope[k]!;
      const b = slope[m];
      if (!b || a[0] * b[0] + a[1] * b[1] < 0.75) return a;
      const l = Math.hypot(a[0] + b[0], a[1] + b[1]);
      return [(a[0] + b[0]) / l, (a[1] + b[1]) / l] as const;
    };
    for (let k = 0; k + 1 < profile.length; k++) {
      const base = p.length / 3;
      for (const [row, nr] of [
        [profile[k]!, blend(k, k - 1)],
        [profile[k + 1]!, blend(k, k + 1)],
      ] as const)
        for (let q = 0; q <= sides; q++) {
          const a = (q / sides) * Math.PI * 2;
          p.push(at[0] + Math.cos(a) * row[0], at[1] + Math.sin(a) * row[0], at[2] + row[1]);
          n.push(Math.cos(a) * nr[0] * flip, Math.sin(a) * nr[0] * flip, nr[1] * flip);
        }
      for (let q = 0; q < sides; q++) {
        const a = base + q;
        const b = a + sides + 1;
        if (inside) idx.push(a, b + 1, b, a, a + 1, b + 1);
        else idx.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
    this.raw(s, p, n, idx);
  }

  /**
   * A shape cut along z from `z0` to `z1`: its outline is [x, y] in order round (0, `cy`), which
   * every corner must be in sight of. Shallow bends are smoothed. `end`: the size of the far
   * end; `open`: no lids.
   */
  extrude(s: Stuff, outline: readonly (readonly [number, number])[], z0: number, z1: number, end = 1, cy = 0, open = false) {
    const p: number[] = [];
    const n: number[] = [];
    const idx: number[] = [];
    const tri = (a: number, b: number, c: number) => {
      const at = (k: number, j: number) => p[k * 3 + j]!;
      const u = [0, 1, 2].map((j) => at(b, j) - at(a, j)) as [number, number, number];
      const v = [0, 1, 2].map((j) => at(c, j) - at(a, j)) as [number, number, number];
      const out = (u[1] * v[2] - u[2] * v[1]) * n[a * 3]! + (u[2] * v[0] - u[0] * v[2]) * n[a * 3 + 1]! + (u[0] * v[1] - u[1] * v[0]) * n[a * 3 + 2]!;
      if (out < 0) idx.push(a, b, c);
      else idx.push(a, c, b);
    };
    const N = outline.length;
    const far = outline.map(([x, y]) => [x * end, cy + (y - cy) * end] as const);
    // Which way each side faces.
    const faces = outline.map(([x, y], k) => {
      const [x2, y2] = outline[(k + 1) % N]!;
      const [fx, fy] = far[k]!;
      const [u, v] = [[x2 - x, y2 - y, 0], [fx - x, fy - y, z1 - z0]] as const;
      let m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(m[0]!, m[1]!, m[2]!) || 1;
      const sign = m[0]! * ((x + x2) / 2) + m[1]! * ((y + y2) / 2 - cy) < 0 ? -1 : 1;
      m = m.map((q) => (q / l) * sign);
      return m as unknown as P3;
    });
    const soft = (a: P3, b: P3): P3 => {
      if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < 0.8) return a;
      const m = [a[0] + b[0], a[1] + b[1], a[2] + b[2]] as const;
      const l = Math.hypot(...m);
      return [m[0] / l, m[1] / l, m[2] / l];
    };
    for (let k = 0; k < N; k++) {
      const j = (k + 1) % N;
      const [na, nb] = [soft(faces[k]!, faces[(k + N - 1) % N]!), soft(faces[k]!, faces[j]!)];
      const base = p.length / 3;
      p.push(...outline[k]!, z0, ...outline[j]!, z0, ...far[k]!, z1, ...far[j]!, z1);
      n.push(...na, ...nb, ...na, ...nb);
      tri(base, base + 1, base + 3);
      tri(base, base + 3, base + 2);
    }
    for (const [pts, z, nz] of open ? [] : [[outline, z0, z1 > z0 ? -1 : 1], [far, z1, z1 > z0 ? 1 : -1]] as const) {
      const base = p.length / 3;
      p.push(0, cy, z, ...pts.flatMap(([x, y]) => [x, y, z]));
      for (let k = 0; k <= N; k++) n.push(0, 0, nz);
      for (let k = 0; k < N; k++) tri(base, base + 1 + k, base + 1 + ((k + 1) % N));
    }
    this.raw(s, p, n, idx);
  }

  /** A shape by its outline from the side, as [z, y] round (`cz`, 0), `w` wide about x = `x`. */
  side(s: Stuff, zy: readonly (readonly [number, number])[], w: number, x = 0) {
    const cz = zy.reduce((v, q) => v + q[0], 0) / zy.length;
    const cy = zy.reduce((v, q) => v + q[1], 0) / zy.length;
    this.group([x - w / 2, 0, cz], [0, 90, 0], () => this.extrude(s, zy.map(([z, y]) => [cz - z, y] as const), 0, w, 1, cy));
  }

  /** A round bar between two points. */
  rod(s: Stuff, a: P3, b: P3, d: number, d2 = d, sides = 12) {
    const v: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...v);
    if (l < 1e-3) return;
    const pitch = (-Math.asin(v[1] / l) * 180) / Math.PI;
    const yaw = (Math.atan2(v[0], v[2]) * 180) / Math.PI;
    this.group(a, [pitch, yaw, 0], () => this.turned(s, [0, 0, 0], [[0, 0], [d / 2, 0], [d2 / 2, l], [0, l]], sides));
  }

  /** A bar through several points, with rounded joints. */
  path(s: Stuff, pts: P3[], d: number) {
    for (let k = 0; k + 1 < pts.length; k++) this.rod(s, pts[k]!, pts[k + 1]!, d);
    for (const q of pts.slice(1, -1)) this.ball(s, q, [d / 2, d / 2, d / 2], 8);
  }

  ball(s: Stuff, c: P3, r: P3, sides = 20) {
    const p: number[] = [];
    const n: number[] = [];
    const idx: number[] = [];
    const rows = Math.max(4, Math.round(sides / 2));
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= sides; j++) {
        const a = (i / rows) * Math.PI;
        const b = (j / sides) * Math.PI * 2;
        const v: P3 = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
        p.push(c[0] + v[0] * r[0], c[1] + v[1] * r[1], c[2] + v[2] * r[2]);
        const m: P3 = [v[0] / r[0], v[1] / r[1], v[2] / r[2]];
        const l = Math.hypot(...m);
        n.push(m[0] / l, m[1] / l, m[2] / l);
      }
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < sides; j++) {
        const a = i * (sides + 1) + j;
        const b = a + sides + 1;
        idx.push(a, b + 1, b, a, a + 1, b + 1);
      }
    this.raw(s, p, n, idx.map((_, k) => idx[k - (k % 3) + [0, 2, 1][k % 3]!]!));
  }

  /** A flat piece with both faces, by its corners (in order). */
  sheet(s: Stuff, pts: P3[]) {
    const [a, b, c] = pts as [P3, P3, P3];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(m[0]!, m[1]!, m[2]!) || 1;
    const flat = pts.flatMap((q) => [...q]);
    const fan: number[] = [];
    for (let k = 1; k + 1 < pts.length; k++) fan.push(0, k, k + 1);
    const nn = pts.flatMap(() => m.map((x) => x / l));
    this.raw(s, flat, nn, fan.map((_, k) => fan[k - (k % 3) + [0, 2, 1][k % 3]!]!));
    this.raw(s, flat, nn.map((x) => -x), fan);
  }

  /** A ready shape in metres (see sculpt.ts), taken as it is. */
  add(s: Stuff, g: Geometry) {
    this.raw(s, g.positions.map((v) => v * 100), g.normals, g.indices, g.colors);
  }

  done(): Model {
    return [...this.buckets].map(([stuff, b]) => ({ stuff, geometry: { positions: Float32Array.from(b.p, (v) => v / 100), normals: Float32Array.from(b.n), indices: Uint32Array.from(b.i), ...(b.c ? { colors: Float32Array.from(b.c) } : {}) } }));
  }
}
