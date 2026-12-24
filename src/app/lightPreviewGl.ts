// The little picture of a light in its settings: the same models as the camera view, drawn with
// a few lines of WebGL of its own so the 3D engine isn't needed for it. The light points away
// from us (+z) before we look at it from the side; metres, y up, left-handed like the models.
import { clothHeights, clothSpan, type FlagCloth } from '../model/blacks';
import { WALL_HEIGHT_CM, type Light3D } from '../model/scene3d';
import { boomEnd, doorCorners, fixtureModel, flagStand, gripHead, pipeClamp, standModel, type Doors } from './camera3d/gear3d';
import { Kit, type Model, type Stuff } from './camera3d/kit';
import type { P3 } from './camera3d/sculpt';

type M4 = number[];
type Body = NonNullable<Light3D['body']>;

export interface Look {
  /** How high the light is, cm. */
  heightCm: number;
  body: Body;
  /** −90 straight down … 0 level … up. */
  tiltDeg: number;
  rgb: readonly [number, number, number];
  /** Off (dimmed to nothing): no glow and no beam. */
  power: number;
  edges: { up: number; right: number; down: number; left: number } | null;
  /** The view, degrees: round it, and how high from. */
  aroundDeg: number;
  overDeg: number;
}

const rad = (d: number) => (d * Math.PI) / 180;
const PAINT: Partial<Record<Stuff, [number, number, number]>> = {
  shell: [0.155, 0.16, 0.175], metal: [0.27, 0.28, 0.31], steel: [0.4, 0.42, 0.45], silver: [0.46, 0.475, 0.5], black: [0.085, 0.09, 0.1],
  fabric: [0.14, 0.14, 0.15], duvetyne: [0.012, 0.012, 0.014], rubber: [0.1, 0.1, 0.105], glass: [0.14, 0.17, 0.21], screen: [0.08, 0.12, 0.18], paleWood: [0.72, 0.58, 0.4], blue: [0.2, 0.28, 0.42], azure: [0.06, 0.24, 0.42], alu: [0.4, 0.415, 0.44], linen: [0.62, 0.64, 0.67],
  bindGreen: [0.13, 0.62, 0.25], bindRed: [0.8, 0.14, 0.12], bindYellow: [0.95, 0.68, 0.1], diffusion: [0.86, 0.86, 0.84],
  white: [0.85, 0.85, 0.84], cream: [0.82, 0.77, 0.64], red: [0.6, 0.14, 0.12], paint: [0.3, 0.35, 0.4],
  orange: [0.96, 0.42, 0.14],
};

const mul = (a: M4, b: M4): M4 => {
  // Column-major, `a` after `b`.
  const o = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r]! += a[k * 4 + r]! * b[c * 4 + k]!;
  return o;
};
const move = (x: number, y: number, z: number): M4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
/** Tips the front (+z) up by `deg`. */
const tip = (deg: number): M4 => {
  const [c, s] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
  return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1];
};
const spin = (deg: number): M4 => {
  const [c, s] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
};
const FLIP: M4 = [-1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const at = (m: M4, p: readonly number[]): [number, number, number, number] =>
  [0, 1, 2, 3].map((r) => m[r]! * p[0]! + m[4 + r]! * p[1]! + m[8 + r]! * p[2]! + m[12 + r]!) as [number, number, number, number];

const VERTEX = `attribute vec3 p; attribute vec3 n; attribute float a;
uniform mat4 model; uniform mat4 view;
varying vec3 vN; varying vec3 vP; varying float vA;
void main() { vec4 w = model * vec4(p, 1.0); vP = w.xyz; vN = mat3(model) * n; vA = a; gl_Position = view * w; }`;
const FRAGMENT = `precision mediump float;
uniform vec4 color; uniform vec3 eye; uniform float flatness;
varying vec3 vN; varying vec3 vP; varying float vA;
void main() {
  vec3 toEye = normalize(eye - vP);
  vec3 n = normalize(vN);
  if (dot(n, toEye) < 0.0) n = -n;
  float key = max(0.0, dot(n, normalize(vec3(-0.5, 0.9, -0.5))));
  float rim = pow(1.0 - max(0.0, dot(n, toEye)), 3.0);
  vec3 lit = color.rgb * (0.8 + 1.1 * key + 0.35 * n.y) + 0.03 + rim * 0.2;
  gl_FragColor = vec4(mix(lit, color.rgb, flatness), color.a * vA);
}`;

interface Piece {
  buffers: WebGLBuffer[];
  count: number;
  stuff: Stuff;
}

/** A stretch of pipe, metres. */
const pipe = (a: P3, b: P3, thick: number, stuff: Stuff = 'silver'): Model => {
  const k = new Kit();
  k.rod(stuff, a.map((v) => v * 100) as unknown as P3, b.map((v) => v * 100) as unknown as P3, thick);
  return k.done();
};

/** How much of the picture's width the whole light on its stand gets. */
export const WHOLE = 0.3;

export class LightPreviewGl {
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private cache = new Map<string, Piece[]>();
  private used = new Set<string>();
  private view: M4 = move(0, 0, 0);
  private headAt: M4 = move(0, 0, 0);
  /** The part of the picture's width the light is in. */
  private part: [number, number] = [0, 1];
  /** Its barn doors, for the handles on them. */
  doors: Doors | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
    if (!gl) throw new Error('no WebGL');
    this.gl = gl;
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('preview shader');
    this.program = p;
  }

  dispose() {
    for (const pieces of this.cache.values()) this.free(pieces);
    this.cache.clear();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private free(pieces: Piece[]) {
    for (const p of pieces) for (const b of p.buffers) this.gl.deleteBuffer(b);
  }

  private buffer(data: Float32Array | Uint16Array, target: number) {
    const b = this.gl.createBuffer()!;
    this.gl.bindBuffer(target, b);
    this.gl.bufferData(target, data, this.gl.STATIC_DRAW);
    return b;
  }

  private piece(stuff: Stuff, p: ArrayLike<number>, n: ArrayLike<number>, i: ArrayLike<number>, a?: number[]): Piece[] {
    const { ARRAY_BUFFER, ELEMENT_ARRAY_BUFFER } = this.gl;
    // Plain WebGL counts corners in 16 bits: big pieces are unrolled in parts.
    const out: Piece[] = [];
    const MAX = 65532;
    const small = p.length / 3 <= 65535;
    for (let from = 0; from < i.length; from += small ? i.length : MAX) {
      const idx = small ? Array.from(i) : Array.from({ length: Math.min(MAX, i.length - from) }, (_, k) => i[from + k]!);
      const pick = (v: ArrayLike<number>) => (small ? Float32Array.from(v) : Float32Array.from(idx.flatMap((k) => [v[k * 3]!, v[k * 3 + 1]!, v[k * 3 + 2]!])));
      const count = small ? p.length / 3 : idx.length;
      out.push({
        buffers: [
          this.buffer(pick(p), ARRAY_BUFFER),
          this.buffer(pick(n), ARRAY_BUFFER),
          this.buffer(Float32Array.from(a ?? new Array<number>(count).fill(1)), ARRAY_BUFFER),
          this.buffer(Uint16Array.from(small ? idx : idx.map((_, k) => k)), ELEMENT_ARRAY_BUFFER),
        ],
        count: idx.length,
        stuff,
      });
    }
    return out;
  }

  private keep(key: string, make: () => Piece[]): Piece[] {
    this.used.add(key);
    let have = this.cache.get(key);
    if (!have) this.cache.set(key, (have = make()));
    return have;
  }
  private model(key: string, make: () => Model): Piece[] {
    return this.keep(key, () => make().flatMap(({ stuff, geometry: g }) => this.piece(stuff, g.positions, g.normals, g.indices)));
  }

  /**
   * The light it throws: a see-through shape from its front out to `far` metres, fading away.
   * Each barn door holds it in: along the door up to its edge, and on from there.
   */
  private beam(key: string, face: { z: number; w: number; h: number }, e: NonNullable<Look['edges']>, far: number, doors?: Doors, closed: readonly number[] = [0, 0, 0, 0]): Piece[] {
    return this.keep(key, () => {
      const [w, h, z0] = [(face.w / 200) * 0.92, (face.h / 200) * 0.92, face.z / 100 + 0.01];
      const slope = (deg: number) => Math.tan(rad(Math.min(75, Math.max(0, deg))));
      const sides = [e.up, e.right, e.down, e.left].map((deg, n) => {
        const half = n % 2 ? w : h;
        const door = doors && doorCorners(doors, n, closed[n] ?? 0);
        const edge = door?.[2];
        /** Metres out from the middle, and ahead of where the beam starts. */
        const place = (q: P3) => ({ out: (q[n % 2 ? 0 : 1] / 100) * (n < 2 ? 1 : -1), z: q[2] / 100 - z0 });
        // The door's edge: how far out from the middle (less than nothing when it's folded past it), and how far ahead.
        const tip = edge && place(edge);
        const hinge = door && place(door[1]);
        const at = (d: number) => {
          const free = half + d * slope(deg);
          if (!tip || !hinge) return free;
          return Math.min(free, d < tip.z ? hinge.out + ((tip.out - hinge.out) * (d - hinge.z)) / Math.max(1e-4, tip.z - hinge.z) : tip.out + (d - tip.z) * slope(deg));
        };
        return { at, stop: tip && tip.z > 0 ? tip.z : undefined };
      });
      const steps = [...new Set([0, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 1].map((t) => t * far).concat(sides.flatMap((q) => q.stop ?? [])))].filter((d) => d <= far).sort((a, b) => a - b);
      const p: number[] = [];
      const a: number[] = [];
      const idx: number[] = [];
      const N = 40;
      for (const d of steps) {
        const [up, right, down, left] = sides.map((q) => q.at(d)) as [number, number, number, number];
        const [hw, hh] = [Math.max(0, (right + left) / 2), Math.max(0, (up + down) / 2)];
        for (let k = 0; k <= N; k++) {
          const t = (k / N) * 2 * Math.PI;
          p.push((right - left) / 2 + Math.cos(t) * hw, (up - down) / 2 + Math.sin(t) * hh, z0 + d);
          // Doors that meet let nothing out.
          a.push(hw && hh ? (1 - d / far) ** 1.6 : 0);
        }
      }
      for (let s = 0; s + 1 < steps.length; s++)
        for (let k = 0; k < N; k++) {
          const b = s * (N + 1) + k;
          idx.push(b, b + 1, b + N + 1, b + 1, b + N + 2, b + N + 1);
        }
      return this.piece('glow', p, new Array<number>(p.length).fill(0.5), idx, a);
    });
  }

  private draw(pieces: Piece[], model: M4, look: Pick<Look, 'rgb' | 'power'>, own?: [number, number, number, number]) {
    const { gl, program } = this;
    gl.uniformMatrix4fv(gl.getUniformLocation(program, 'model'), false, model);
    const [r, g, b] = look.rgb.map((v) => v / 255) as [number, number, number];
    for (const p of pieces) {
      const glow = p.stuff === 'glow' || p.stuff === 'glowSoft' || p.stuff === 'glowDim';
      const k = glow ? (0.25 + 0.75 * look.power) * (p.stuff === 'glow' ? 1 : p.stuff === 'glowSoft' ? 0.84 : 0.62) : 1;
      // The face burns nearly white in the middle of its colour.
      const face = [r, g, b].map((v) => (v * 0.75 + 0.25) * k) as [number, number, number];
      const c = own ?? (glow ? [...face, 1] : [...(PAINT[p.stuff] ?? [0.4, 0.42, 0.45]), 1]);
      gl.uniform4fv(gl.getUniformLocation(program, 'color'), c as number[]);
      gl.uniform1f(gl.getUniformLocation(program, 'flatness'), glow || own ? 1 : 0);
      (['p', 'n', 'a'] as const).forEach((name, n) => {
        const loc = gl.getAttribLocation(program, name);
        gl.bindBuffer(gl.ARRAY_BUFFER, p.buffers[n]!);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, name === 'a' ? 1 : 3, gl.FLOAT, false, 0, 0);
      });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.buffers[3]!);
      gl.drawElements(gl.TRIANGLES, p.count, gl.UNSIGNED_SHORT, 0);
    }
  }

  /** Clears the picture and looks at `aim` from `back` metres away. `from`, `to`: the part of its width that shows it. */
  private stage(look: Pick<Look, 'aroundDeg' | 'overDeg'>, back: number, aim: number[], from = 0, to = 1, clear = true) {
    const { gl, canvas } = this;
    const eyeDir = [0, 0, -1];
    const [around, over] = [rad(look.aroundDeg), rad(look.overDeg)];
    eyeDir[0] = Math.sin(around) * Math.cos(over);
    eyeDir[1] = Math.sin(over);
    eyeDir[2] = Math.cos(around) * Math.cos(over);
    const eye = aim.map((v, k) => v + eyeDir[k]! * back);
    const fwd = eyeDir.map((v) => -v);
    const right = [fwd[2]!, 0, -fwd[0]!];
    const rl = Math.hypot(right[0]!, right[2]!) || 1;
    right[0]! /= rl;
    right[2]! /= rl;
    const up = [fwd[1]! * right[2]!, fwd[2]! * right[0]! - fwd[0]! * right[2]!, -fwd[1]! * right[0]!];
    const dot = (a: number[], b: number[]) => a.reduce((s, v, k) => s + v * b[k]!, 0);
    this.part = [from, to];
    const aspect = (canvas.width * (to - from)) / Math.max(1, canvas.height);
    const s = 1 / Math.tan(rad(34) / 2) / Math.max(1, (clear ? 1.15 : 0) / aspect);
    const [near, far] = [back * 0.1, back * 6];
    const camera: M4 = [right[0]!, up[0]!, fwd[0]!, 0, right[1]!, up[1]!, fwd[1]!, 0, right[2]!, up[2]!, fwd[2]!, 0, -dot(right, eye), -dot(up, eye), -dot(fwd, eye), 1];
    this.view = mul([s / aspect, 0, 0, 0, 0, s, 0, 0, 0, 0, (far + near) / (far - near), 1, 0, 0, (-2 * far * near) / (far - near), 0], camera);

    gl.viewport(Math.round(canvas.width * from), 0, Math.round(canvas.width * (to - from)), canvas.height);
    gl.clearColor(0, 0, 0, 0);
    // Clearing the depth only works while it can be written.
    gl.depthMask(true);
    if (clear) gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.program, 'view'), false, this.view);
    gl.uniform3fv(gl.getUniformLocation(this.program, 'eye'), eye);
  }

  private sweep() {
    for (const [k, pieces] of this.cache)
      if (!this.used.has(k)) {
        this.free(pieces);
        this.cache.delete(k);
      }
  }

  /** A flag on its stand, whole. */
  renderBlack(cloth: FlagCloth, view: Pick<Look, 'aroundDeg' | 'overDeg'>) {
    this.used.clear();
    this.doors = null;
    const [y0, y1] = clothHeights(cloth, WALL_HEIGHT_CM);
    const across = clothSpan(cloth).across + (cloth.out ? 200 : 60);
    const size = Math.max(y1, across * 0.8) / 100;
    this.stage(view, size * 1.85, [cloth.out ? 0.45 : 0.1, y1 / 200, 0]);
    const whole = this.model(`black ${JSON.stringify(cloth)}`, () => flagStand(cloth, y0, y1));
    const sheer = { net: [0.02, 0.02, 0.022, 0.42], net2: [0.012, 0.012, 0.014, 0.68], diffusion: [0.93, 0.93, 0.9, 0.72] } as Partial<Record<Stuff, [number, number, number, number]>>;
    const plain = { rgb: [255, 255, 255] as [number, number, number], power: 0 };
    this.draw(whole.filter((p) => !sheer[p.stuff]), move(0, 0, 0), plain);
    // What shows through a net or a silk is drawn first.
    const { gl } = this;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    for (const p of whole) if (sheer[p.stuff]) this.draw([p], move(0, 0, 0), plain, sheer[p.stuff]);
    gl.disable(gl.BLEND);
    this.sweep();
  }

  render(look: Look) {
    const { gl } = this;
    const { body, tiltDeg } = look;
    const { style, w, d, h, upright, mods, doors, gel, rig, poleCm, tone, make } = body;
    this.used.clear();
    const spec = { style, w, d, h, upright, mods, doors, gel: !!gel, tone, make };
    const key = JSON.stringify(spec);
    const f = fixtureModel(spec);
    this.doors = f.doors ?? null;
    const round = ['lantern', 'balloon', 'bulb', 'practical'].includes(style) || (style === 'tube' && !!upright);
    const tilt = round ? 0 : tiltDeg;

    // Far enough back for the whole light with a bit of what holds it.
    const size = Math.max(0.16, Math.hypot(Math.max(w, f.face.w), h, d + (f.face.z - d / 2)) / 100);
    const up = look.heightCm / 100;
    // Beside it, the whole thing on its stand from the floor up, when it has one.
    const whole = !poleCm && !f.hung && (!!rig || !!body.stand);
    this.stage(look, size * 2.75, [0, size * (rig || poleCm ? 0.12 : -0.1), 0], whole ? WHOLE : 0);
    this.headAt = tip(tilt);
    this.light(look, f, key, tilt);
    if (whole) {
      const reach = rig ? Math.hypot(rig.stand.x - body.pos.x, rig.stand.y - body.pos.y) / 100 : 0;
      const [dx, dy] = rig ? [rig.stand.x - body.pos.x, rig.stand.y - body.pos.y] : [0, 0];
      const mid = mul(spin((Math.atan2(dx, -dy) * 180) / Math.PI - body.rotationDeg), move(0, 0, reach / 2));
      const tall = up + size * 0.6;
      const aspect = (this.canvas.width * WHOLE) / Math.max(1, this.canvas.height);
      const half = Math.max((tall / 2) * 1.14, (reach / 2 + (rig ? 0.9 : Math.max(0.75, size * 0.6))) / aspect) * 1.08;
      const [view, part] = [this.view, this.part];
      this.stage({ aroundDeg: look.aroundDeg, overDeg: Math.min(12, Math.max(4, look.overDeg)) }, half / Math.tan(rad(34) / 2) + reach / 2, [mid[12]!, tall / 2 - up + half * 0.1, mid[14]!], 0, WHOLE, false);
      this.light(look, f, key, tilt);
      [this.view, this.part] = [view, part];
      const { gl, canvas } = this;
      gl.viewport(Math.round(canvas.width * WHOLE), 0, Math.round(canvas.width * (1 - WHOLE)), canvas.height);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.program, 'view'), false, view);
    }

    gl.enable(gl.BLEND);
    gl.depthMask(false);
    if (f.gel && gel) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      // A deeper shade than the light through it, so even a pale gel shows.
      const c = [1, 3, 5].map((k) => (parseInt(gel.slice(k, k + 2), 16) / 255) ** 1.7) as [number, number, number];
      this.draw(this.model(`${key} gel`, () => f.gel!), this.headAt, look, [...c, 0.86]);
    }
    if (look.edges && look.power > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      const c = look.rgb.map((v) => v / 255) as [number, number, number];
      this.draw(this.beam(`beam ${JSON.stringify([f.face, look.edges, f.doors, doors])}`, f.face, look.edges, size * 2.4, f.doors, doors), this.headAt, look, [...c, 0.2 + 0.2 * look.power]);
    }
    this.sweep();
  }

  /** The light and what holds it, its middle at the origin. */
  private light(look: Look, f: ReturnType<typeof fixtureModel>, key: string, tilt: number) {
    const { body } = look;
    const { h, rig, poleCm } = body;
    const up = look.heightCm / 100;
    this.draw(this.model(key, () => f.head), this.headAt, look);
    // What holds it: the yoke at its tilting axis, then a stand under it, or an arm or pole above.
    const p = f.pivot / 100;
    const axis: P3 = [0, Math.sin(rad(tilt)) * p, Math.cos(rad(tilt)) * p];
    const above = !!rig || !!poleCm;
    if (f.yoke.length) this.draw(this.model(`${key} yoke`, () => f.yoke), above ? mul(move(...axis), FLIP) : move(...axis), look);
    let hold: P3 = axis;
    if (f.behind) {
      hold = [0, axis[1], axis[2] - 0.05 - (Math.abs(Math.sin(rad(tilt))) * h) / 200];
      this.draw(this.model(`pin ${hold} ${axis}`, () => pipe(axis, hold, 2.2)), move(0, 0, 0), look);
    }
    const drop = f.behind ? 0 : f.drop / 100;
    if (above) {
      const rise = f.behind ? (h / 200) * Math.abs(Math.cos(rad(tilt))) + 0.06 : 0.05;
      const top: P3 = [0, hold[1] + drop + (poleCm ? Math.max(rise, 0.1) : rise), hold[2]];
      this.draw(this.model(`drop ${hold} ${top}`, () => pipe([0, hold[1] + drop, hold[2]], [0, top[1] + (poleCm ? -0.05 : 0.03), top[2]], 2.4)), move(0, 0, 0), look);
      if (poleCm) {
        const turn = (body.poleDeg ?? 0) - body.rotationDeg;
        this.draw(this.model('pole', () => pipe([-4, 0, 0], [4, 0, 0], 4.8)), mul(move(...top), spin(turn)), look);
        this.draw(this.model('clamp', pipeClamp), mul(move(...top), spin(turn)), look);
      } else if (rig) {
        // The arm runs to where the stand is, seen from the light.
        const [dx, dy] = [rig.stand.x - body.pos.x, rig.stand.y - body.pos.y];
        const reach = Math.max(0.3, Math.hypot(dx, dy) / 100);
        const turn = (Math.atan2(dx, -dy) * 180) / Math.PI - body.rotationDeg;
        const arm = mul(move(...top), spin(turn));
        // As in the camera view: the stand never gets shorter than a metre.
        const fall = -Math.max(0, Math.min(reach * rig.slope, up + top[1] - 1));
        const post = Math.round((up + top[1] + fall) * 100 - 4);
        this.draw(this.model(`arm ${reach} ${fall} ${rig.tailCm}`, () => pipe([0, 0, 0], [0, fall * (1 + rig.tailCm / 100 / reach), reach + rig.tailCm / 100], rig.weight ? 4.2 : 1.8, rig.weight ? 'black' : 'silver')), arm, look);
        this.draw(this.model('grip', gripHead), mul(arm, spin(90)), look);
        this.draw(this.model('grip', gripHead), mul(mul(arm, move(0, fall, reach)), spin(90)), look);
        this.draw(this.model(`stand ${body.stand} ${post}`, () => standModel(post, body.stand ?? 'combo')), mul(arm, move(0, fall - 0.04 - post / 100, reach)), look);
        const low = Math.round((Math.atan2(-fall, reach) * 180) / Math.PI);
        if (rig.weight) this.draw(this.model(`boom end ${low}`, () => boomEnd(low)), mul(arm, move(0, fall * (1 + rig.tailCm / 100 / reach), reach + rig.tailCm / 100)), look);
      }
    } else {
      if (f.hung) {
        this.draw(this.model('lines', () => pipe([0, 0, 0], [0, 3, 0], 0.8)), move(0, hold[1] + drop, hold[2]), look);
      }
      const kind = f.hung ? null : f.lamp ? 'lamp' : (body.stand ?? 'light');
      const post = Math.max(5, Math.round((up + hold[1] - drop) * 100));
      if (kind && (kind !== 'light' || body.stand)) this.draw(this.model(`stand ${kind} ${post}`, () => standModel(post, kind)), move(0, hold[1] - drop - post / 100, hold[2]), look);
    }
  }

  /** Where the outer edge of door `n` shows, closed this far (0–1), in shares of the picture from its top left. */
  handle(n: number, closed: number): { x: number; y: number } | null {
    if (!this.doors) return null;
    const [, , b, c] = doorCorners(this.doors, n, closed);
    const q = at(mul(this.view, this.headAt), b.map((v, k) => (v + c[k]!) / 200));
    const [from, to] = this.part;
    return { x: from + ((q[0] / q[3]) * 0.5 + 0.5) * (to - from), y: 0.5 - (q[1] / q[3]) * 0.5 };
  }
}
