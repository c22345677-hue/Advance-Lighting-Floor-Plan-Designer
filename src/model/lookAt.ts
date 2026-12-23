// Turning a camera to put something in the middle of its frame.
import { aimAt } from './geometry';
import type { Scene3D } from './scene3d';
import { lightHeightCm } from './shadows';
import type { Item, Vec2 } from './types';
import { wallSegments } from './walls';

const FACE_CM = 165;
/** A face over a seat. */
const SEATED_CM = 78;

/** The middle of an item: on the plan, and how high. */
export function middleOf(i: Item, scene: Scene3D): { pos: Vec2; heightCm: number } {
  const ends = i.wall ? wallSegments(i).flat() : [];
  const pos = ends.length ? { x: ends.reduce((n, p) => n + p.x, 0) / ends.length, y: ends.reduce((n, p) => n + p.y, 0) / ends.length } : i.pos;
  if (i.kind === 'light') return { pos, heightCm: scene.lights.find((l) => l.id === i.id)?.heightCm ?? lightHeightCm(i) };
  const who = scene.people.find((p) => p.id === i.id);
  if (who) return { pos, heightCm: who.seated ? who.seated.seatCm + SEATED_CM : FACE_CM };
  const mine = [...scene.solids, ...scene.props].filter((s) => s.id === i.id || s.id.startsWith(`${i.id}#`));
  if (!mine.length) return { pos, heightCm: 100 };
  return { pos, heightCm: (Math.min(...mine.map((s) => s.h0)) + Math.max(...mine.map((s) => s.h1))) / 2 };
}

/** Which way the camera has to look for that, degrees (null: the thing is right where the camera is). */
export function lookAt(cam: Item, i: Item, scene: Scene3D): { rotationDeg: number; pitchDeg: number } | null {
  const at = middleOf(i, scene);
  const far = Math.hypot(at.pos.x - cam.pos.x, at.pos.y - cam.pos.y);
  if (far < 5) return null;
  const pitch = (Math.atan((at.heightCm - scene.camera.heightCm) / far) * 180) / Math.PI;
  return { rotationDeg: aimAt(cam.pos, at.pos), pitchDeg: Math.max(-85, Math.min(85, pitch)) };
}
