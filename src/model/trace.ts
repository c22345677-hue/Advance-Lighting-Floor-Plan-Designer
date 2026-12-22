// A photo or drawing of the real place under the plan, to trace over: where it lies, how big it
// is on the plan and how strongly it shows. The picture itself is kept apart (see app/images.ts).
import type { Vec2 } from './types';

export interface Trace {
  imageId: string;
  /** The picture's middle on the plan. */
  pos: Vec2;
  /** Its width on the plan, cm, and its shape (height ÷ width). */
  widthCm: number;
  ratio: number;
  rotationDeg: number;
  /** 0–1. */
  opacity: number;
  hidden?: boolean;
  /** The scale was set from a real measurement. */
  scaled?: boolean;
}

export const TRACE_WIDTH_CM: [number, number] = [20, 100_000];

/** Resized so that `a` and `b` (plan points on the picture) are `cm` apart; what's under `a` stays put. */
export function scaleTrace(t: Trace, a: Vec2, b: Vec2, cm: number): Trace {
  const now = Math.hypot(b.x - a.x, b.y - a.y);
  if (now < 1e-6 || !(cm > 0)) return t;
  const k = Math.min(TRACE_WIDTH_CM[1] / t.widthCm, Math.max(TRACE_WIDTH_CM[0] / t.widthCm, cm / now));
  return { ...t, widthCm: t.widthCm * k, pos: { x: a.x + (t.pos.x - a.x) * k, y: a.y + (t.pos.y - a.y) * k }, scaled: true };
}
