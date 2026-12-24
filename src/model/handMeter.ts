// Light meters in a walk around the set: the ones placed on the plan, hovering where they read, and
// one pulled out to read the light on whatever it's held up to.
import { assemblyOf, isMeter } from './attach';
import { DEFAULT_CAMERA, FACE_CM, measure, meterReadings, type CameraSettings, type Reading } from './exposure';
import { eyesCm } from './poses';
import { poseOf } from './project';
import { autoTiltDeg } from './scene3d';
import type { Sun } from './sun';
import type { Actor, Item, Vec2 } from './types';

export const HAND_METER = 'hand-meter';

/** Where the meter is held up. */
export interface HeldMeter {
  pos: Vec2;
  heightCm: number;
  /** The item it's held up to, and where from: its dome faces there. */
  on?: string;
  from: Vec2;
}

export interface HangingMeter {
  id: string;
  pos: Vec2;
  rotationDeg: number;
  heightCm: number;
  /** How far over it its readout hovers, cm: over the head of whoever it hangs in front of. */
  overCm: number;
  reading: Reading;
}

/** The meters placed in the scene, hovering at the height they read at. */
export function placedMeters(items: readonly Item[], actors: readonly Actor[], cam: CameraSettings = DEFAULT_CAMERA, sun?: Sun): HangingMeter[] {
  return meterReadings(items, cam, sun).map((reading) => {
    const m = items.find((i) => i.id === reading.meterId)!;
    const on = items.find((i) => i.id === m.attachedTo?.to);
    const who = on?.kind === 'person' ? on : undefined;
    return { id: m.id, pos: m.pos, rotationDeg: m.rotationDeg, heightCm: who ? eyesCm(who, poseOf(who, actors), items) - 3 : FACE_CM, overCm: who ? 26 : 12, reading };
  });
}

const DEG = 180 / Math.PI;

/** The light where the meter is held up. */
export function readHere(h: HeldMeter, items: readonly Item[], cam: CameraSettings = DEFAULT_CAMERA, sun?: Sun): HangingMeter {
  // The plan's own meters read at a face, where lights that aim by themselves point. This one may be
  // anywhere above or below that, so how far those are tilted counts.
  const aimed = items.map((i) => (i.kind === 'light' && !i.light?.bounce && i.light?.tiltDeg == null ? { ...i, light: { ...i.light, tiltDeg: autoTiltDeg(i, items) } } : i));
  const on = items.find((i) => i.id === h.on);
  const who = on?.kind === 'person' ? on : undefined;
  // Held against someone, their body keeps off what comes from behind them.
  const face = Math.atan2(h.from.y - h.pos.y, h.from.x - h.pos.x);
  const pass = (from: Vec2) => {
    if (!who) return 1;
    const off = Math.abs((((Math.atan2(from.y - h.pos.y, from.x - h.pos.x) - face) * DEG + 540) % 360) - 180);
    return Math.min(1, Math.max(0, (140 - off) / 40));
  };
  const reading = measure(HAND_METER, {}, h.pos, aimed, { own: new Set(who && assemblyOf(who, items).filter((i) => !isMeter(i)).map((i) => i.id)), faces: [h.heightCm], heightCm: h.heightCm, pass }, cam, sun);
  return { id: HAND_METER, pos: h.pos, rotationDeg: 90 + face * DEG, heightCm: h.heightCm, overCm: 12, reading };
}
