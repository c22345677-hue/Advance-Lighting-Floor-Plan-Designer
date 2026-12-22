// Sculpting smooth, organic shapes (people, cushions, car bodies) from formulas instead of model
// files: a shape is a signed distance function (negative inside), its surface is found on a fine
// grid (surface nets) and every vertex is then pulled onto the exact surface. No downloads, and
// it works offline. Plain numbers in and out, so it doesn't need the 3D engine.

export type Sdf = (x: number, y: number, z: number) => number;

export interface Geometry {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  /** RGBA per vertex, linear; missing: the material's own colour. */
  colors?: Float32Array;
  /** Where each vertex is in a picture laid over the shape. */
  uvs?: Float32Array;
  /** Each vertex's level on the grid it was found on (the middle of its cell, in the formula's units). */
  levels?: Float32Array;
}

export type Bounds = [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];

// ---- Building blocks ------------------------------------------------------------------------

/** Union of two shapes, blended over `k`. */
export const smin = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
/** Intersection, blended (also `smax(a, -b)`: b cut out of a). */
export const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);

/** Ellipsoid around the origin (close to the true distance near its surface). */
export const ell = (x: number, y: number, z: number, rx: number, ry: number, rz: number): number => {
  const a = x / rx;
  const b = y / ry;
  const c = z / rz;
  const k0 = Math.sqrt(a * a + b * b + c * c);
  const k1 = Math.sqrt((a * a) / (rx * rx) + (b * b) / (ry * ry) + (c * c) / (rz * rz));
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
export const ball = (x: number, y: number, z: number, r: number): number => Math.sqrt(x * x + y * y + z * z) - r;

export type P3 = readonly [number, number, number];
/** A limb from `a` (radius ra) to `b` (radius rb). */
export const limb = (x: number, y: number, z: number, a: P3, b: P3, ra: number, rb: number): number => {
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const px = x - a[0];
  const py = y - a[1];
  const pz = z - a[2];
  const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1)));
  const dx = px - bx * t;
  const dy = py - by * t;
  const dz = pz - bz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t);
};
/** Box with half sizes hx, hy, hz and edges rounded by r. */
export const rbox = (x: number, y: number, z: number, hx: number, hy: number, hz: number, r: number): number => {
  const a = Math.abs(x) - hx + r;
  const b = Math.abs(y) - hy + r;
  const c = Math.abs(z) - hz + r;
  const ax = Math.max(a, 0);
  const by = Math.max(b, 0);
  const cz = Math.max(c, 0);
  return Math.sqrt(ax * ax + by * by + cz * cz) + Math.min(Math.max(a, b, c), 0) - r;
};

const hash = (x: number, y: number, z: number): number => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
/** Smooth random field, −1 to 1, features about one unit across. */
export const noise = (x: number, y: number, z: number): number => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const s = (t: number) => t * t * (3 - 2 * t);
  const u = s(x - xi);
  const v = s(y - yi);
  const w = s(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const at = (i: number, j: number, k: number) => hash(xi + i, yi + j, zi + k);
  return (
    l(l(l(at(0, 0, 0), at(1, 0, 0), u), l(at(0, 1, 0), at(1, 1, 0), u), v), l(l(at(0, 0, 1), at(1, 0, 1), u), l(at(0, 1, 1), at(1, 1, 1), u), v), w) * 2 - 1
  );
};

// ---- From formula to mesh -------------------------------------------------------------------

const BLOCK = 16;

/**
 * The surface of `f` within `bounds`, on a grid of `cell`. Coordinates come out multiplied by
 * `scale`. `paint` gives each vertex its colour (from its position in the formula's units).
 */
export function sculpt(f: Sdf, bounds: Bounds, cell: number, scale = 1, paint?: (x: number, y: number, z: number, out: [number, number, number]) => void): Geometry {
  const [x0, y0, z0] = bounds;
  const nx = Math.ceil((bounds[3] - x0) / cell) + 1;
  const ny = Math.ceil((bounds[4] - y0) / cell) + 1;
  const nz = Math.ceil((bounds[5] - z0) / cell) + 1;
  const v = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // Blocks far from the surface are filled with one value, halved down to pairs of cells, so the
  // work follows the surface instead of the volume.
  const fill = (bi: number, bj: number, bk: number, size: number) => {
    if (bi >= nx || bj >= ny || bk >= nz) return;
    const half = ((size - 1) / 2) * cell;
    const c = f(x0 + bi * cell + half, y0 + bj * cell + half, z0 + bk * cell + half);
    if (Math.abs(c) > (half * 1.7321 + cell) * 1.3) {
      const i1 = Math.min(nx, bi + size);
      const j1 = Math.min(ny, bj + size);
      const k1 = Math.min(nz, bk + size);
      for (let k = bk; k < k1; k++) for (let j = bj; j < j1; j++) v.fill(c, at(bi, j, k), at(i1 - 1, j, k) + 1);
      return;
    }
    const h = size / 2;
    for (let q = 0; q < 8; q++) {
      const i = bi + (q & 1) * h;
      const j = bj + ((q >> 1) & 1) * h;
      const k = bk + (q >> 2) * h;
      if (h > 1) fill(i, j, k, h);
      else if (i < nx && j < ny && k < nz) v[at(i, j, k)] = f(x0 + i * cell, y0 + j * cell, z0 + k * cell);
    }
  };
  for (let bk = 0; bk < nz; bk += BLOCK) for (let bj = 0; bj < ny; bj += BLOCK) for (let bi = 0; bi < nx; bi += BLOCK) fill(bi, bj, bk, BLOCK);
  // One vertex in every cell the surface passes through.
  const pos: number[] = [];
  const levels: number[] = [];
  const cellVertex = new Int32Array(nx * ny * nz).fill(-1);
  const corner = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const o = at(i, j, k);
        let mask = 0;
        for (let c = 0; c < 8; c++) if (v[o + corner[c]!]! < 0) mask |= 1 << c;
        if (mask === 0 || mask === 255) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let n = 0;
        for (let e = 0; e < 24; e += 2) {
          const a = EDGES[e]!;
          const b = EDGES[e + 1]!;
          if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
          const va = v[o + corner[a]!]!;
          const t = va / (va - v[o + corner[b]!]!);
          sx += (a & 1) + ((b & 1) - (a & 1)) * t;
          sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          n++;
        }
        cellVertex[o] = pos.length / 3;
        levels.push(y0 + (j + 0.5) * cell);
        pos.push(x0 + (i + sx / n) * cell, y0 + (j + sy / n) * cell, z0 + (k + sz / n) * cell);
      }
  const idx: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (!flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  const [dx, dy, dz] = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const o = at(i, j, k);
        const s = v[o]! < 0;
        if (s !== v[o + dx]! < 0) quad(cellVertex[o]!, cellVertex[o - dy]!, cellVertex[o - dy - dz]!, cellVertex[o - dz]!, !s);
        if (s !== v[o + dy]! < 0) quad(cellVertex[o]!, cellVertex[o - dz]!, cellVertex[o - dz - dx]!, cellVertex[o - dx]!, !s);
        if (s !== v[o + dz]! < 0) quad(cellVertex[o]!, cellVertex[o - dx]!, cellVertex[o - dx - dy]!, cellVertex[o - dy]!, !s);
      }
  const count = pos.length / 3;
  const positions = new Float32Array(pos.length);
  const normals = new Float32Array(pos.length);
  const colors = paint ? new Float32Array(count * 4) : undefined;
  const rgb: [number, number, number] = [1, 1, 1];
  const e = cell * 0.4;
  for (let q = 0; q < count; q++) {
    let x = pos[q * 3]!;
    let y = pos[q * 3 + 1]!;
    let z = pos[q * 3 + 2]!;
    // The direction out of the surface, from four samples; the first look also moves the vertex
    // onto the surface itself (never further than half a cell, so nothing folds over).
    const d0 = f(x + e, y - e, z - e);
    const d1 = f(x - e, y - e, z + e);
    const d2 = f(x - e, y + e, z - e);
    const d3 = f(x + e, y + e, z + e);
    let gx = d0 - d1 - d2 + d3;
    let gy = -d0 - d1 + d2 + d3;
    let gz = -d0 + d1 - d2 + d3;
    const g = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
    const off = ((d0 + d1 + d2 + d3) / 4 / Math.max(g / (4 * e), 0.3));
    const move = Math.max(-0.5 * cell, Math.min(0.5 * cell, off));
    gx /= g;
    gy /= g;
    gz /= g;
    x -= gx * move;
    y -= gy * move;
    z -= gz * move;
    positions[q * 3] = x * scale;
    positions[q * 3 + 1] = y * scale;
    positions[q * 3 + 2] = z * scale;
    normals[q * 3] = gx;
    normals[q * 3 + 1] = gy;
    normals[q * 3 + 2] = gz;
    if (colors) {
      rgb[0] = rgb[1] = rgb[2] = 1;
      paint!(x, y, z, rgb);
      colors.set([rgb[0], rgb[1], rgb[2], 1], q * 4);
    }
  }
  return { positions, normals, indices: Uint32Array.from(idx), colors, levels: Float32Array.from(levels) };
}

/**
 * Evens out a mesh where `where` says so (0–1, from a vertex's place in the formula's units): each
 * vertex moves towards the middle of its neighbours, and its normal and colour with it. Takes the
 * grid's steps out of fine edges without adding a triangle.
 */
export function relax(g: Geometry, scale: number, where: (x: number, y: number, z: number) => number, passes = 3): void {
  const { positions: p, normals: n, colors: c, indices: t } = g;
  const weight = new Map<number, number>();
  for (let i = 0; i < p.length / 3; i++) {
    const w = where(p[i * 3]! / scale, p[i * 3 + 1]! / scale, p[i * 3 + 2]! / scale);
    if (w > 0) weight.set(i, w);
  }
  const near = new Map<number, Set<number>>();
  for (const i of weight.keys()) near.set(i, new Set());
  for (let k = 0; k < t.length; k += 3)
    for (let a = 0; a < 3; a++) {
      const s = near.get(t[k + a]!);
      if (s) s.add(t[k + ((a + 1) % 3)]!).add(t[k + ((a + 2) % 3)]!);
    }
  const layers: [Float32Array, number][] = [[p, 3], [n, 3], ...(c ? [[c, 4] as [Float32Array, number]] : [])];
  for (let pass = 0; pass < passes; pass++)
    for (const [data, size] of layers) {
      const next: [number, number][] = [];
      for (const [i, w] of weight) {
        const s = near.get(i)!;
        for (let k = 0; k < 3; k++) {
          let sum = 0;
          for (const j of s) sum += data[j * size + k]!;
          const at = i * size + k;
          next.push([at, data[at]! + (sum / s.size - data[at]!) * 0.6 * w]);
        }
      }
      for (const [at, v] of next) data[at] = v;
    }
  for (const i of weight.keys()) {
    const l = Math.hypot(n[i * 3]!, n[i * 3 + 1]!, n[i * 3 + 2]!) || 1;
    for (let k = 0; k < 3; k++) n[i * 3 + k]! /= l;
  }
}
