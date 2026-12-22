// A camera's exposure: iris, ISO, shutter and ND, the slider that moves all three the way an
// operator would, and the meter behind auto exposure.
import type { CameraExposure } from './types';

/** Incident-meter calibration (lux), the same as the light meter's. */
const C = 250;
const third = (from: number, n: number) => Array.from({ length: n }, (_, k) => from * 2 ** (k / 3));
/** The marks on the controls, a third of a stop apart: what's printed and what it really is. */
const marks = (labels: number[], real: number[]) => labels.map((label, k) => ({ label, value: real[k]! }));
export const IRIS = marks([1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22], Array.from({ length: 25 }, (_, k) => Math.SQRT2 * 2 ** (k / 6)));
export const ISO = marks([50, 64, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12800], third(50, 25));
/** Shutter as 1/x of a second. */
export const SHUTTER = marks([25, 30, 40, 50, 60, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000], third(25, 20));
/** ND filters by the stops they take: .3 is one stop. */
export const ND = Array.from({ length: 8 }, (_, k) => ({ label: k ? `ND${(k * 0.3).toFixed(1).replace(/^0/, '')}` : 'None', stops: k }));
const ND_MAX = ND.length - 1;

type Marks = typeof IRIS;
const limit = (v: number, m: Marks) => Math.min(m[m.length - 1]!.value, Math.max(m[0]!.value, v));
/** The mark nearest a setting. */
export const nearest = (v: number, m: Marks) => m.reduce((a, b) => (Math.abs(Math.log2(b.value / v)) < Math.abs(Math.log2(a.value / v)) ? b : a));

export interface Settings {
  iris: number;
  iso: number;
  shutter: number;
  /** ND in front of the lens, stops. */
  nd: number;
}

/** Where everything rests: T5.6, ISO 800, 1/50 (180° at 25 fps), no ND. */
export const BASE: Settings = { iris: 2 ** 2.5, iso: 800, shutter: 50, nd: 0 };
/** The light these settings expose for, lux. */
export const luxOf = (s: Settings) => (s.iris * s.iris * C * s.shutter * 2 ** s.nd) / s.iso;
/** How far the settings are open, in stops from the base (more is brighter). */
export const stopsOf = (s: Settings) => Math.log2(luxOf(BASE) / luxOf(s));

/** Follows `u` through the middle of its range, then eases off over the last `knee` stops to its end. */
function ease(u: number, lo: number, hi: number, knee: number): number {
  const over = (v: number, end: number) => {
    const start = end - knee;
    if (v <= start) return v;
    const d = Math.min(v - start, 2 * knee);
    return start + d - (d * d) / (4 * knee);
  };
  return u >= 0 ? over(u, hi) : -over(-u, -lo);
}

const IRIS_STOPS = 4;
const ISO_DOWN = Math.log2(ISO[0]!.value / BASE.iso);
const ISO_UP = Math.log2(ISO[ISO.length - 1]!.value / BASE.iso);
const SHUTTER_UP = Math.log2(BASE.shutter / 25);
/** The ends of the exposure slider, stops from the base. */
export const STOPS_MIN = -IRIS_STOPS + ISO_DOWN - ND_MAX;
export const STOPS_MAX = IRIS_STOPS + ISO_UP + SHUTTER_UP;

/**
 * The settings for an exposure: the iris does the work, and as it nears an end ISO blends in
 * before it gets there. Too bright even at T22 and ISO 50: ND goes on, a stop at a time. Too dark
 * with ISO running out as well: only then the shutter slows down.
 */
export function settingsFor(stops: number): Settings {
  const asked = Math.min(STOPS_MAX, Math.max(STOPS_MIN, stops));
  const nd = Math.max(0, Math.ceil(-IRIS_STOPS + ISO_DOWN - asked - 1e-6));
  const s = asked + nd;
  const iris = ease(s, -IRIS_STOPS, IRIS_STOPS, 1.5);
  const iso = s < 0 ? s - iris : ease(s - iris, ISO_DOWN, ISO_UP, 0.75);
  const shutter = Math.min(SHUTTER_UP, s - iris - iso);
  return { iris: BASE.iris * 2 ** (-iris / 2), iso: BASE.iso * 2 ** iso, shutter: BASE.shutter * 2 ** -shutter, nd };
}
export const settingsForLux = (lux: number): Settings => settingsFor(Math.log2(luxOf(BASE) / Math.max(1e-3, lux)));

/** A camera's settings now: its own, or (auto, the default) what the meter asks for. */
export function resolveExposure(e: CameraExposure | undefined, meteredLux: number): Settings & { auto: boolean } {
  const own = e && !e.auto && [e.iris, e.iso, e.shutter].every((v) => Number.isFinite(v) && v! > 0);
  if (!own) return { ...settingsForLux(meteredLux), auto: true };
  return { iris: limit(e.iris!, IRIS), iso: limit(e.iso!, ISO), shutter: limit(e.shutter!, SHUTTER), nd: Math.min(ND_MAX, Math.max(0, Math.round(e.nd ?? 0) || 0)), auto: false };
}

export const irisLabel = (v: number) => `T${nearest(v, IRIS).label}`;
export const shutterLabel = (v: number) => `1/${nearest(v, SHUTTER).label}`;
export const settingsLabel = (s: Settings) => `${irisLabel(s.iris)} · ISO ${nearest(s.iso, ISO).label} · ${shutterLabel(s.shutter)}${s.nd ? ` · ${ND[s.nd]!.label}` : ''}`;
