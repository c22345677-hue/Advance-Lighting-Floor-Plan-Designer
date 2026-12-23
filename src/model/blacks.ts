// Black flags: how they're turned on their stand (lying, standing or at 45°), and the 4×4's
// floppy, a second 4×4 of cloth that folds out to make it a 4×8.
import { fabricById } from '../library/fabrics';
import type { Item } from './types';

export type BlackTurn = 'horizontal' | 'vertical' | 'diagonal';
export const BLACK_TURNS: { id: BlackTurn; label: string }[] = [
  { id: 'horizontal', label: 'Horizontal' },
  { id: 'vertical', label: 'Vertical' },
  { id: 'diagonal', label: '45°' },
];

/** Width and height lying down, cm. */
const SIZE: Record<string, [number, number]> = {
  'generic.grip.flag-18x24': [60, 45],
  'generic.grip.flag': [90, 60],
  'generic.grip.cutter': [180, 60],
  'generic.grip.floppy': [120, 120],
  'generic.grip.frame-4x4': [120, 120],
};

/** How far the floppy leans forward, degrees: enough to see it's two pieces. */
export const FLOPPY_LEAN_DEG = 5;

/** The cloth as it hangs. `w`: along its length, both halves with the floppy out. */
export interface BlackCloth {
  w: number;
  h: number;
  /** Degrees clockwise from lying down. */
  deg: 0 | 45 | 90;
  floppy: boolean;
  /** 4×4s show their frame; anything smaller is just black. */
  edge: boolean;
}

/** A flag of black cloth on a stand (a 4×4 frame counts once it has a black in it). */
export const isBlack = (i: Item): boolean =>
  i.kind === 'grip' && !!SIZE[i.catalogId ?? ''] && (i.catalogId !== 'generic.grip.frame-4x4' || fabricById(i.grip?.fabric)?.kind === 'black');

export const takesFloppy = (i: Item): boolean => isBlack(i) && SIZE[i.catalogId!]![0] === SIZE[i.catalogId!]![1];
export const floppyOut = (i: Item): boolean => takesFloppy(i) && i.grip?.floppy === true;

/** A 4×8 stands up unless it's been laid down; the others start lying. */
export const blackTurn = (i: Item): BlackTurn => BLACK_TURNS.find((t) => t.id === i.grip?.turn)?.id ?? (floppyOut(i) ? 'vertical' : 'horizontal');

export function blackCloth(i: Item): BlackCloth | null {
  if (!isBlack(i)) return null;
  const [w, h] = SIZE[i.catalogId!]!;
  const floppy = floppyOut(i);
  return { w: floppy ? w * 2 : w, h, deg: { horizontal: 0, diagonal: 45, vertical: 90 }[blackTurn(i)] as BlackCloth['deg'], floppy, edge: takesFloppy(i) };
}

/** The room it takes: across (what the plan shows) and up. */
export function clothSpan({ w, h, deg }: BlackCloth): { across: number; up: number } {
  if (deg === 45) return { across: Math.round((w + h) * Math.SQRT1_2), up: Math.round((w + h) * Math.SQRT1_2) };
  return deg === 90 ? { across: h, up: w } : { across: w, up: h };
}

/** Its bottom and top on the stand, cm: around head height, lower when it wouldn't fit under the ceiling. */
export function clothHeights(c: BlackCloth, ceilingCm: number): [number, number] {
  const { up } = clothSpan(c);
  const h0 = Math.max(5, Math.min(110, ceilingCm - 10 - up));
  return [h0, h0 + up];
}
