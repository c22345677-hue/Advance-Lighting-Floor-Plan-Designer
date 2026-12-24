// Light meter: an estimate of the light falling on each person, from every light in the scene.
// Output is what the maker measured where they publish it (photometrics.ts), otherwise the
// fixture's power (or a typical value for stand-ins) spread over its beam,
// then distance (with rigging height), where in the beam the person stands, modifiers, gels,
// diffusion frames and anything blocking the light. These are planning numbers, not a meter.
import { fabricOf, NET_PASS } from '../library/fabrics';
import { libraryItem } from '../library/items';
import { lightColor } from './color';
import { itemFixture, itemLook, itemModifiers } from './gear';
import { doorPass, doorsOf, lightStyle, skirtPass, tiltOf } from './emitter';
import { aimAt } from './geometry';
import { measuredBare, measuredCandela } from './photometrics';
import { lightSource, occluders, overlapsLight, pointInPolygon, shadowDarkness, shadowPolygon } from './shadows';
import { eyesCm, facePos, isLying } from './poses';
import { daylightLux, windowLights, type Sun } from './sun';
import { assemblyOf, isMeter } from './attach';
import type { Item, MeterSettings, Vec2 } from './types';

/** Contribution id for daylight through windows. */
export const DAYLIGHT_ID = 'daylight';

export interface CameraSettings {
  iso: number;
  fps: number;
  shutterDeg: number;
}
export const DEFAULT_CAMERA: CameraSettings = { iso: 800, fps: 24, shutterDeg: 180 };

/** Face height used for distances, cm. */
export const FACE_CM = 160;
const SEATED_FACE_CM = 122;
/** How high their face is for the meter: standing or sitting on the floor's level, or as they lie or are up on a prop. */
const facesOf = (who: Item, all: readonly Item[]): number[] => {
  if (who.onProp || isLying(who)) return [eyesCm(who, who.pose ?? 'standing', all) - 3];
  // Someone whose pose isn't set may be sitting: a beam tilted onto either face counts.
  return who.pose === 'standing' ? [FACE_CM] : who.pose === 'seated' ? [SEATED_FACE_CM] : [FACE_CM, SEATED_FACE_CM];
};
/** Incident-meter calibration constant (lux). */
const METER_C = 250;

/** Typical draw of stand-in lights, W, and how they make light. */
const STAND_IN: Record<string, { w: number; tech: 'led' | 'tungsten' | 'hmi' }> = {
  'generic.light.cob': { w: 300, tech: 'led' },
  'generic.light.led-panel': { w: 100, tech: 'led' },
  'generic.light.led-panel-2x1': { w: 200, tech: 'led' },
  'generic.light.fresnel': { w: 650, tech: 'tungsten' },
  'generic.light.hmi-par': { w: 1200, tech: 'hmi' },
  'generic.light.tube': { w: 30, tech: 'led' },
  'generic.light.mat': { w: 200, tech: 'led' },
  'generic.light.practical': { w: 10, tech: 'led' },
  'generic.light.balloon': { w: 400, tech: 'led' },
  'generic.light.spacelight': { w: 1000, tech: 'tungsten' },
  'generic.light.cob-fresnel': { w: 300, tech: 'led' },
  'generic.light.cob-softbox': { w: 600, tech: 'led' },
  'generic.light.cob-stripbox': { w: 300, tech: 'led' },
  'generic.light.cob-lantern': { w: 300, tech: 'led' },
  'generic.light.led-panel-4x1': { w: 250, tech: 'led' },
  'generic.light.soft-panel-large': { w: 450, tech: 'led' },
  'generic.light.mat-1x1': { w: 50, tech: 'led' },
  'generic.light.tube-60': { w: 15, tech: 'led' },
  'generic.light.fresnel-2k': { w: 2000, tech: 'tungsten' },
  'generic.light.hmi-fresnel': { w: 4000, tech: 'hmi' },
  'generic.light.leko': { w: 750, tech: 'tungsten' },
  'generic.light.ring-light': { w: 60, tech: 'led' },
  'generic.light.pocket': { w: 10, tech: 'led' },
  'generic.light.air-panel': { w: 800, tech: 'led' },
};
/** Lumens per watt out of the fixture. */
const EFFICACY = { led: 75, tungsten: 18, hmi: 85 };

/** How much light a fabric lets through (approximate). */
const FABRIC_PASS: Record<string, number> = {
  'full-grid': 0.35,
  'half-grid': 0.5,
  'quarter-grid': 0.65,
  'light-grid': 0.75,
  silk: 0.6,
  'magic-cloth': 0.5,
  '216': 0.35,
  '250': 0.5,
};

const MODIFIER_PASS: Record<string, number> = { softbox: 0.55, lantern: 0.5, dome: 0.6, diffusion: 0.7, grid: 0.85 };

/** Estimated output of a light, lumens (before modifiers and gels). */
export function lightLumens(light: Item): { lumens: number; estimated: boolean } {
  if (light.light?.bounce) return { lumens: light.light.bounce.lumens, estimated: true };
  const bare = measuredBare(light);
  if (bare) return { lumens: bare.candela * solidAngle(Math.min(360, bare.deg)), estimated: false };
  const f = itemFixture(light);
  if (f?.powerW) return { lumens: f.powerW * EFFICACY.led, estimated: false };
  const s = STAND_IN[light.catalogId ?? ''] ?? { w: 100, tech: 'led' as const };
  return { lumens: (light.light?.lampW ?? s.w) * EFFICACY[s.tech], estimated: true };
}

const solidAngle = (beamDeg: number) => (beamDeg >= 360 ? 4 * Math.PI : 2 * Math.PI * (1 - Math.cos(((beamDeg / 2) * Math.PI) / 180)));

const inside = (p: Vec2, poly: Vec2[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};

export interface Contribution {
  lightId: string;
  lux: number;
  blocked: boolean;
}

export interface Reading {
  /** The light meter it was read on, and its settings. */
  meterId: string;
  config: MeterConfig;
  lux: number;
  footCandles: number;
  contributions: Contribution[];
  /** Strongest light's id and the key:fill ratio ("3:1"), when two or more lights reach them. */
  keyId?: string;
  ratio?: string;
  tStop: number;
  /** "T2.8", "T4 +⅓"… */
  tStopLabel: string;
}

/** What's left of the light from `a` to `b` after the nets and cucolorises it goes through on the way. */
export function netPass(a: Vec2, b: Vec2, all: readonly Item[]): number {
  let pass = 1;
  for (const i of all) {
    const net = i.kind === 'grip' && !i.hidden && NET_PASS[fabricOf(i)?.id ?? ''];
    if (!net) continue;
    // Seen from the net: across it, and in front of it or behind.
    const r = (i.rotationDeg * Math.PI) / 180;
    const seen = (p: Vec2) => ({ x: (p.x - i.pos.x) * Math.cos(r) + (p.y - i.pos.y) * Math.sin(r), y: (p.y - i.pos.y) * Math.cos(r) - (p.x - i.pos.x) * Math.sin(r) });
    const [p, q] = [seen(a), seen(b)];
    // Both on one side of it, or right along its edge.
    if (p.y > 0 === q.y > 0 || Math.abs(p.y - q.y) < 1) continue;
    if (Math.abs(p.x + ((q.x - p.x) * p.y) / (p.y - q.y)) <= itemLook(i).w / 2) pass *= net;
  }
  return pass;
}

/** Light falling on a point at face height, from one light (`exclude`: things that can't block it, e.g. the person holding the meter). */
export function luxFrom(light: Item, at: Vec2, all: readonly Item[], exclude: ReadonlySet<string> | string = new Set(), faces: readonly number[] = [FACE_CM], heightCm = FACE_CM): Contribution | null {
  const skip = typeof exclude === 'string' ? new Set([exclude]) : exclude;
  const src = lightSource(light, all);
  if (!src) return null;
  const horiz = Math.hypot(at.x - light.pos.x, at.y - light.pos.y);
  const tilt = tiltOf(light);
  // Right under a light only one tilted down, or shining all round, reaches them.
  const under = horiz < 5;
  if (under && tilt == null && (src.coneDeg ?? src.beamDeg) < 300) return null;
  const d = Math.max(0.3, Math.hypot(horiz, src.heightCm - heightCm) / 100); // m
  const coneDeg = src.coneDeg ?? src.beamDeg;
  const { lumens } = lightLumens(light);
  let pass = Math.min(1, Math.max(0, (light.light?.intensityPct ?? 100) / 100));
  // Measured as it's set up: the reflector or lens is already in the number.
  const measured = measuredCandela(light);
  if (measured == null) for (const m of itemModifiers(light)) pass *= MODIFIER_PASS[m.type] ?? 1;
  if (lightStyle(light) === 'cob-softbox') pass *= MODIFIER_PASS.softbox!;
  // Behind a lowered skirt only the pool straight below is lit.
  pass *= skirtPass(light, at);
  pass *= lightColor(light).transmission;
  // Off the centre of the beam the light falls away (half at the edge), spill beyond it.
  const side = under ? 0 : ((aimAt(light.pos, at) - light.rotationDeg + 540) % 360) - 180;
  const half = coneDeg / 2;
  const share = (off: number) => (off <= half ? 1 - 0.5 * (off / half) ** 2 : 0.06);
  let inBeam = share(coneDeg >= 360 ? 0 : Math.abs(side));
  if (coneDeg < 360 && (tilt != null || doorsOf(light))) {
    // Tilted by hand, how far off the beam a face is goes by its height too; the doors cut its sides.
    const t = ((tilt ?? 0) * Math.PI) / 180;
    const s = (side * Math.PI) / 180;
    const deg = (r: number) => (r * 180) / Math.PI;
    inBeam = Math.max(
      ...faces.map((face) => {
        const [ahead, right, up] = [horiz * Math.cos(s), horiz * Math.sin(s), tilt == null ? 0 : face - src.heightCm];
        const along = ahead * Math.cos(t) + up * Math.sin(t);
        const above = up * Math.cos(t) - ahead * Math.sin(t);
        return share(deg(Math.atan2(Math.hypot(right, above), along))) * doorPass(light, deg(Math.atan2(right, along)), deg(Math.atan2(above, along)));
      }),
    );
  }
  const intensityCd = (measured ?? lumens / solidAngle(Math.min(360, coneDeg))) * pass; // on the beam's axis
  let lux = (intensityCd * inBeam) / (d * d);
  // Through a diffusion frame (only for what's past it): the fabric glows like a lit panel the
  // size of the patch the beam covers. A uniformly lit diffuse disc of radius R gives
  // E = M·R² / (R² + D²) at distance D: flatter than inverse square close to it, the same far
  // away. What the fabric doesn't scatter carries on as the lamp's own (dimmed) beam.
  if (src.frameId && horiz > src.minDistCm) {
    const frame = all.find((i) => i.id === src.frameId);
    const fabricPass = FABRIC_PASS[(frame && fabricOf(frame)?.id) ?? ''] ?? 0.5;
    const scatter = src.scatter ?? 0.7;
    const onFabric = intensityCd / Math.max(0.01, ((src.frameDistCm ?? src.minDistCm) / 100) ** 2); // lux on the fabric
    const r = (src.litCm ?? src.sizeCm) / 200; // m
    const fromFrame = Math.hypot(Math.hypot(at.x - src.pos.x, at.y - src.pos.y), src.heightCm - heightCm) / 100;
    const glow = (onFabric * fabricPass * r * r) / (r * r + fromFrame * fromFrame);
    lux = scatter * glow + (1 - scatter) * lux * fabricPass;
  }
  if (!under) lux *= netPass(light.pos, at, all);
  // Blocked by someone or something between: hard light is cut, soft light wraps around a bit.
  let blocked = false;
  let blockAt = 0;
  const fromSrc = Math.hypot(at.x - src.pos.x, at.y - src.pos.y);
  for (const o of under ? [] : occluders(all)) {
    if (skip.has(o.id) || o.heightCm < FACE_CM * 0.9) continue; // lower than a face: doesn't block it
    if (pointInPolygon(src.pos, o.points) || overlapsLight(o, src.pos)) continue; // standing on the light's spot
    const nearest = Math.min(...o.points.map((q) => Math.hypot(q.x - src.pos.x, q.y - src.pos.y)));
    if (nearest >= fromSrc) continue; // behind the person
    const poly = shadowPolygon(src.pos, src.heightCm, o, fromSrc * 2);
    if (poly && inside(at, poly)) {
      blocked = true;
      blockAt = nearest;
      break;
    }
  }
  if (blocked) lux *= Math.max(0.05, 1 - shadowDarkness(src, blockAt) / 0.62);
  return { lightId: light.id, lux, blocked };
}

/** T-stop for an incident reading: N² = E·ISO·t / C. */
export function tStopFor(lux: number, cam: CameraSettings): number {
  const t = cam.shutterDeg / 360 / cam.fps;
  return Math.sqrt(Math.max(0, (lux * cam.iso * t) / METER_C));
}

export const STOPS = [1, 1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22, 32];

export type StopStep = NonNullable<MeterSettings['step']>;
const DIVISIONS: Record<StopStep, number> = { half: 2, third: 3, quarter: 4 };
const FRACTION: Record<StopStep, string[]> = { half: ['', '½'], third: ['', '⅓', '⅔'], quarter: ['', '¼', '½', '¾'] };

/** A stop split like a meter shows it: the full stop below and the fraction above it ("5.6" + "⅓"). */
export function stopParts(n: number, step: StopStep = 'third'): { base: string; frac: string; under?: boolean; over?: boolean } {
  if (n < 0.7) return { base: '1', frac: '', under: true };
  if (n > 36) return { base: '32', frac: '', over: true };
  const div = DIVISIONS[step];
  const steps = Math.round(Math.log2(n * n) * div);
  const full = Math.floor(steps / div);
  const rest = steps - full * div;
  const base = STOPS[Math.min(STOPS.length - 1, Math.max(0, full))] ?? 32;
  return { base: String(base), frac: FRACTION[step][rest] ?? '' };
}

/** Nearest full stop below, plus the fraction: "T2.8 +⅔" (thirds unless told otherwise). */
export function tStopLabel(n: number, step: StopStep = 'third'): string {
  const p = stopParts(n, step);
  if (p.under) return 'under T1';
  if (p.over) return 'over T32';
  return `T${p.base}${p.frac ? ` +${p.frac}` : ''}`;
}

/** Shutter speed for a frame rate and shutter angle: "1/48". */
export function shutterSpeed(fps: number, deg: number): string {
  return `1/${Math.round((fps * 360) / Math.max(1, deg))}`;
}

export interface MeterConfig extends CameraSettings {
  step: StopStep;
  unit: NonNullable<MeterSettings['unit']>;
}

/** A meter's settings, falling back to `cam` (the app's defaults). */
export function meterConfig(meter: Pick<Item, 'meter'>, cam: CameraSettings = DEFAULT_CAMERA): MeterConfig {
  const m = meter.meter ?? {};
  return { iso: m.iso ?? cam.iso, fps: m.fps ?? cam.fps, shutterDeg: m.shutterDeg ?? cam.shutterDeg, step: m.step ?? 'third', unit: m.unit ?? 'lux' };
}

/** How a meter is held: what can't shade it, the heights a face may be at, its own height when that's known, and what part of the light from somewhere reaches it. */
interface Holding {
  own: ReadonlySet<string>;
  faces: readonly number[];
  heightCm?: number;
  pass?: (from: Vec2) => number;
}
interface Lit {
  items: Item[];
  lights: Item[];
  windows: ReturnType<typeof windowLights>;
  occ: ReturnType<typeof occluders>;
}
function litScene(scene: readonly Item[], sun?: Sun): Lit {
  // Boards bounce the light that hits them: they light the meters too.
  const items = withBounces(scene);
  const windows = windowLights(items, sun);
  return { items, lights: items.filter((i) => i.kind === 'light' && !i.hidden), windows, occ: windows.length ? occluders(items) : [] };
}

/** The reading of a meter at a point. */
export function measure(meterId: string, meter: Pick<Item, 'meter'>, at: Vec2, scene: readonly Item[], hold: Holding, cam: CameraSettings = DEFAULT_CAMERA, sun?: Sun): Reading {
  return measureIn(litScene(scene, sun), meterId, meter, at, hold, cam);
}
function measureIn({ items, lights, windows, occ }: Lit, meterId: string, meter: Pick<Item, 'meter'>, at: Vec2, { own, faces, heightCm, pass }: Holding, cam: CameraSettings): Reading {
  const contributions = lights
    .map((l) => {
      const c = luxFrom(l, at, items, own, faces, heightCm);
      return c && pass ? { ...c, lux: c.lux * pass(l.pos) } : c;
    })
    .filter((c): c is Contribution => !!c && c.lux > 0.5);
  // Daylight from the windows; direct sun is cut by anything standing in its way.
  const shaded = (wl: (typeof windows)[number]) =>
    occ.some((o) => {
      if (own.has(o.id) || o.heightCm < FACE_CM * 0.9 || wl.source.ignore?.includes(o.id)) return false;
      const poly = shadowPolygon(wl.source.pos, wl.source.heightCm, o, 2e5);
      return !!poly && pointInPolygon(at, poly);
    });
  const day = daylightLux(at, windows, shaded);
  if (day > 0.5) contributions.push({ lightId: DAYLIGHT_ID, lux: day, blocked: false });
  contributions.sort((a, b) => b.lux - a.lux);
  const lux = contributions.reduce((n, c) => n + c.lux, 0);
  const key = contributions[0];
  const fill = lux - (key?.lux ?? 0);
  const ratio = key && fill > 0.5 ? `${Math.max(1, Math.round((lux / fill) * 2) / 2)}:1` : undefined;
  const config = meterConfig(meter, cam);
  const n = tStopFor(lux, config);
  return {
    meterId,
    config,
    lux: Math.round(lux),
    footCandles: Math.round(lux / 10.764),
    contributions,
    keyId: key?.lightId,
    ratio,
    tStop: n,
    tStopLabel: tStopLabel(n, config.step),
  };
}

/** Readings on every light meter in the scene, at face height: where the meter stands, or on what it is attached to. */
export function meterReadings(scene: readonly Item[], cam: CameraSettings = DEFAULT_CAMERA, sun?: Sun): Reading[] {
  if (!scene.some((i) => isMeter(i) && !i.hidden)) return [];
  const lit = litScene(scene, sun);
  const { items } = lit;
  return items
    .filter((i) => isMeter(i) && !i.hidden)
    .map((p) => {
      // A meter attached to something reads the light on that thing (where the meter sits is
      // just where its reading is shown); what it hangs on doesn't shade it.
      const on = p.attachedTo ? items.find((i) => i.id === p.attachedTo!.to) : undefined;
      const faces = on?.kind === 'person' ? facesOf(on, items) : [FACE_CM];
      return measureIn(lit, p.id, p, on ? facePos(on) : p.pos, { own: new Set(assemblyOf(p, items).map((i) => i.id)), faces, heightCm: on && isLying(on) ? faces[0] : undefined }, cam);
    });
}

/** Name for the lights behind a reading. */
export const lightName = (i: Item) => i.light?.unitId ?? libraryItem(i.catalogId)?.name ?? 'Light';

// ---- Bounce ---------------------------------------------------------------------------

/** How much light a white bounce board (poly, beadboard, card) sends back. */
const BOUNCE_REFLECT = 0.8;
/** A board gives off nothing worth showing below this, lumens. */
const BOUNCE_MIN_LM = 20;

/** Is it a bounce board (polyboard, beadboard, bounce card)? */
export const isBounceBoard = (i: Item) => i.kind === 'grip' && libraryItem(i.catalogId)?.shape === 'polyboard';

/** Is it a mirror board? */
export const isMirror = (i: Item) => i.kind === 'grip' && libraryItem(i.catalogId)?.shape === 'mirror';

/** How much a mirror board sends back. */
const MIRROR_REFLECT = 0.9;

/**
 * A mirror sends each light that hits its silvered front straight back out at the mirrored angle,
 * still hard (as small a source as the lamp), narrowed to the patch of mirror the beam covers:
 * as if the lamp stood behind the mirror. One reflected beam per light.
 */
function mirrorLights(mirror: Item, lights: readonly Item[], items: readonly Item[]): Item[] {
  const { w, d } = itemLook(mirror);
  const h = Math.min(244, w);
  const r = (mirror.rotationDeg * Math.PI) / 180;
  const n = { x: Math.sin(r), y: -Math.cos(r) }; // silvered side
  const out: Item[] = [];
  for (const light of lights) {
    const v = { x: light.pos.x - mirror.pos.x, y: light.pos.y - mirror.pos.y };
    const dist = Math.hypot(v.x, v.y) || 1;
    const facing = (v.x * n.x + v.y * n.y) / dist;
    if (facing < 0.05) continue; // only the silvered front reflects
    const src = lightSource(light, items);
    const deg = Math.min(360, src?.beamDeg ?? 360);
    if (deg < 360 && Math.abs(((aimAt(light.pos, mirror.pos) - (src?.rotationDeg ?? light.rotationDeg) + 540) % 360) - 180) > deg / 2 + 5) continue;
    const c = luxFrom(light, mirror.pos, items, mirror.id);
    if (!c || c.lux < 1) continue;
    const litCm = deg >= 300 ? Infinity : 2 * dist * Math.tan((Math.min(deg, 170) / 2) * (Math.PI / 180));
    const litW = Math.min(w, litCm);
    const lm = c.lux * facing * (litW / 100) * (Math.min(h, litCm) / 100) * MIRROR_REFLECT;
    if (lm < BOUNCE_MIN_LM) continue;
    // Incoming direction (lamp to mirror) reflected about the mirror's face.
    const i = { x: -v.x / dist, y: -v.y / dist };
    const dot = i.x * n.x + i.y * n.y;
    const refl = { x: i.x - 2 * dot * n.x, y: i.y - 2 * dot * n.y };
    // The beam leaves the lit patch as if from the lamp's mirror image: as wide as that patch seen from it.
    const spread = Math.min(deg, (2 * Math.atan(litW / 2 / dist) * 180) / Math.PI);
    out.push({
      id: `${mirror.id}~mirror~${light.id}`,
      kind: 'light',
      catalogId: 'virtual.bounce',
      pos: { x: mirror.pos.x + n.x * (d / 2 + 1), y: mirror.pos.y + n.y * (d / 2 + 1) },
      rotationDeg: aimAt(mirror.pos, { x: mirror.pos.x + refl.x, y: mirror.pos.y + refl.y }),
      sizeCm: { w: litW, d: 2 },
      light: {
        beamDeg: Math.max(2, spread),
        heightCm: Math.max(100, h / 2 + 40),
        bounce: { lumens: lm, sizeCm: src?.sizeCm ?? 15, boardId: mirror.id, from: light },
      },
    });
  }
  return out;
}

/** Id of the light a board gives off. */
export const bounceId = (boardId: string) => `${boardId}~bounce`;

/**
 * Light bounced off boards: every light that hits a white board (hard or soft) makes the board
 * glow, and the board gives that light back as a soft source as big as the board, from the side
 * that's lit. How much: the light falling on it, times the part of the board the beam covers,
 * times how square on it's hit, times what white poly reflects. Coloured like the light that
 * mostly lights it. These are made fresh from the scene and never saved.
 */
export function bounceLights(items: readonly Item[]): Item[] {
  const lights = items.filter((i) => i.kind === 'light' && !i.hidden && !i.light?.bounce);
  if (!lights.length) return [];
  const out: Item[] = [];
  for (const board of items) {
    if (board.hidden) continue;
    if (isMirror(board)) {
      out.push(...mirrorLights(board, lights, items));
      continue;
    }
    if (!isBounceBoard(board)) continue;
    const { w, d } = itemLook(board);
    const h = Math.min(244, w); // boards stand about as tall as they're wide
    const r = (board.rotationDeg * Math.PI) / 180;
    const n = { x: Math.sin(r), y: -Math.cos(r) }; // the board's face, front side
    const along = { x: Math.cos(r), y: Math.sin(r) }; // across the board's width
    // The face is sampled across its width, so a beam that lands on part of it (a narrow
    // leko hitting one end, say) still counts for the part it covers.
    const N = 15;
    const slice = w / N;
    let total = 0;
    let side = 0;
    let lo = Infinity; // the lit stretch of the board
    let hi = -Infinity;
    let best: { light: Item; lm: number } | null = null;
    for (const light of lights) {
      const src = lightSource(light, items);
      const deg = Math.min(360, src?.beamDeg ?? 360);
      let lm = 0;
      for (let k = 0; k < N; k++) {
        const s = -w / 2 + slice * (k + 0.5);
        const p = { x: board.pos.x + along.x * s, y: board.pos.y + along.y * s };
        const v = { x: light.pos.x - p.x, y: light.pos.y - p.y };
        const dist = Math.hypot(v.x, v.y) || 1;
        const facing = (v.x * n.x + v.y * n.y) / dist;
        if (Math.abs(facing) < 0.05) continue; // edge on: nothing lands on the face
        // Only what the beam itself puts on the board (not the spill round its edge).
        if (deg < 360 && Math.abs(((aimAt(light.pos, p) - (src?.rotationDeg ?? light.rotationDeg) + 540) % 360) - 180) > deg / 2) continue;
        const c = luxFrom(light, p, items, board.id);
        if (!c || c.lux < 1) continue;
        const litCm = deg >= 300 ? Infinity : 2 * dist * Math.tan((Math.min(deg, 170) / 2) * (Math.PI / 180));
        const part = c.lux * Math.abs(facing) * (slice / 100) * (Math.min(h, litCm) / 100) * BOUNCE_REFLECT;
        lm += part;
        side += Math.sign(facing) * part;
        if (part > 0) {
          lo = Math.min(lo, s - slice / 2);
          hi = Math.max(hi, s + slice / 2);
        }
      }
      total += lm;
      if (lm > 0 && (!best || lm > best.lm)) best = { light, lm };
    }
    if (total < BOUNCE_MIN_LM || !best) continue;
    // It shines back from the side the light lands on, centred on the lit part.
    const out1 = side >= 0 ? n : { x: -n.x, y: -n.y };
    // Only the lit stretch gives light back: from its middle, as wide as it is.
    const mid = (lo + hi) / 2;
    const litW = Math.max(slice, hi - lo);
    const pos = { x: board.pos.x + along.x * mid + out1.x * (d / 2 + 2), y: board.pos.y + along.y * mid + out1.y * (d / 2 + 2) };
    out.push({
      id: bounceId(board.id),
      kind: 'light',
      catalogId: 'virtual.bounce',
      pos,
      rotationDeg: aimAt(board.pos, { x: board.pos.x + out1.x, y: board.pos.y + out1.y }),
      sizeCm: { w: litW, d: 2 },
      light: { beamDeg: 150, throwCm: 600, heightCm: Math.max(100, h / 2 + 40), bounce: { lumens: total, sizeCm: Math.max(litW, Math.min(h, litW * 2)), boardId: board.id, from: best.light } },
    });
  }
  return out;
}

/** The scene with the light its boards bounce added. */
export const withBounces = (items: readonly Item[]): Item[] => {
  const b = bounceLights(items);
  return b.length ? [...items, ...b] : (items as Item[]);
};
