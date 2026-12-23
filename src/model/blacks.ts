// Flags on a C-stand: black solids, cutters, nets, silks, a white and a cucoloris, in the sizes of
// the Matthews catalogue. How they're turned (lying, standing or at 45°), and the 4×4's floppy, a
// second 4×4 of cloth that folds out to make it a 4×8.
import { fabricOf, type FabricKind } from '../library/fabrics';
import type { Item } from './types';

export type BlackTurn = 'horizontal' | 'vertical' | 'diagonal';
export const BLACK_TURNS: { id: BlackTurn; label: string }[] = [
  { id: 'horizontal', label: 'Horizontal' },
  { id: 'vertical', label: 'Vertical' },
  { id: 'diagonal', label: '45°' },
];

/** Sizes in inches as they're asked for; width and height lying down in cm. `kg`: a black, and a net or silk. */
export interface FlagSize {
  id: string;
  group: 'Flags' | 'Cutters' | 'Dots and fingers';
  w: number;
  h: number;
  kg: number;
  netKg?: number;
  cookieKg?: number;
}
export const FLAG_SIZES: FlagSize[] = [
  { id: '12×18', group: 'Flags', w: 46, h: 30, kg: 0.7, netKg: 0.3 },
  { id: '18×24', group: 'Flags', w: 60, h: 45, kg: 0.9, netKg: 0.4, cookieKg: 1 },
  { id: '24×30', group: 'Flags', w: 76, h: 61, kg: 1.3, netKg: 0.7 },
  { id: '24×36', group: 'Flags', w: 90, h: 60, kg: 1.4, netKg: 0.8, cookieKg: 1.7 },
  { id: '30×36', group: 'Flags', w: 91, h: 76, kg: 1.5, netKg: 0.9 },
  { id: '24×48', group: 'Flags', w: 122, h: 61, kg: 1.8 },
  { id: '40×40', group: 'Flags', w: 102, h: 102, kg: 1.8 },
  { id: '48×48', group: 'Flags', w: 120, h: 120, kg: 2.4, netKg: 1.8, cookieKg: 4.4 },
  { id: '10×42', group: 'Cutters', w: 107, h: 25, kg: 1 },
  { id: '18×48', group: 'Cutters', w: 122, h: 46, kg: 1.4 },
  { id: '24×72', group: 'Cutters', w: 180, h: 60, kg: 2.2 },
  { id: '4×14', group: 'Dots and fingers', w: 36, h: 10, kg: 0.3, netKg: 0.3 },
  { id: '10″', group: 'Dots and fingers', w: 25, h: 25, kg: 0.3, netKg: 0.3 },
];
const SIZE = new Map(FLAG_SIZES.map((s) => [s.id, s]));
/** The size each one from the library comes in. */
const COMES: Record<string, string> = {
  'generic.grip.flag-18x24': '18×24',
  'generic.grip.flag': '24×36',
  'generic.grip.cutter': '24×72',
  'generic.grip.floppy': '48×48',
  'generic.grip.net-single': '24×36',
  'generic.grip.net-double': '24×36',
  'generic.grip.silk': '24×36',
  'generic.grip.cookie': '24×36',
  'generic.grip.frame-4x4': '48×48',
};
const FRAME = 'generic.grip.frame-4x4';

/** What can be on a flag's frame. */
export const FLAG_CLOTHS: { id: string; label: string }[] = [
  { id: 'solid', label: 'Solid (black)' },
  { id: 'net-single', label: 'Single net' },
  { id: 'net-double', label: 'Double net' },
  { id: 'silk', label: 'Silk' },
  { id: '250', label: 'White diffusion' },
  { id: 'ultrabounce', label: 'White bounce' },
  { id: 'cookie', label: 'Cucoloris (wood)' },
];
/** The sizes a cloth is made in. */
export const sizesFor = (cloth: string): FlagSize[] => FLAG_SIZES.filter((s) => cloth === 'solid' || (cloth === 'cookie' ? s.cookieKg : s.netKg));

/** How far the floppy leans forward, degrees: enough to see it's two pieces. */
export const FLOPPY_LEAN_DEG = 5;

/** The cloth as it hangs. `w`: along its length, both halves with the floppy out. */
export interface FlagCloth {
  w: number;
  h: number;
  /** Degrees clockwise from lying down. */
  deg: 0 | 45 | 90;
  floppy: boolean;
  /** 4×4s show their frame; a smaller black is just black. */
  edge: boolean;
  kind: FabricKind;
  /** The webbing round it that says what it is: green a single net, red a double, yellow silk. */
  binding?: 'green' | 'red' | 'yellow';
  /** A double net. */
  double?: boolean;
  /** A dot. */
  round?: boolean;
}

/** A flag on a C-stand (a 4×4 frame counts once it has a black, a net or a silk in it). */
export const isFlag = (i: Item): boolean => {
  if (i.kind !== 'grip' || !COMES[i.catalogId ?? '']) return false;
  const fabric = fabricOf(i);
  return i.catalogId !== FRAME || fabric?.kind === 'black' || fabric?.kind === 'net' || fabric?.id === 'silk';
};
export const flagSize = (i: Item): FlagSize => (i.catalogId !== FRAME && SIZE.get(i.grip?.size ?? '')) || SIZE.get(COMES[i.catalogId!]!)!;
export const flagClothId = (i: Item): string => fabricOf(i)?.id ?? 'solid';
const isBlack = (i: Item): boolean => isFlag(i) && (fabricOf(i)?.kind ?? 'black') === 'black';

export const takesFloppy = (i: Item): boolean => isBlack(i) && flagSize(i).id === '48×48';
export const floppyOut = (i: Item): boolean => takesFloppy(i) && i.grip?.floppy === true;

/** A 4×8 stands up unless it's been laid down; the others start lying. */
export const blackTurn = (i: Item): BlackTurn => BLACK_TURNS.find((t) => t.id === i.grip?.turn)?.id ?? (floppyOut(i) ? 'vertical' : 'horizontal');

export function flagCloth(i: Item): FlagCloth | null {
  if (!isFlag(i)) return null;
  const { w, h, id } = flagSize(i);
  const floppy = floppyOut(i);
  const cloth = flagClothId(i);
  const round = id === '10″';
  const binding = cloth === 'net-single' ? 'green' : cloth === 'net-double' ? 'red' : cloth === 'silk' ? 'yellow' : undefined;
  return {
    w: floppy ? w * 2 : w,
    h,
    deg: round ? 0 : ({ horizontal: 0, diagonal: 45, vertical: 90 }[blackTurn(i)] as FlagCloth['deg']),
    floppy,
    edge: takesFloppy(i),
    kind: fabricOf(i)?.kind ?? 'black',
    ...(binding ? { binding } : {}),
    ...(cloth === 'net-double' ? { double: true } : {}),
    ...(round ? { round } : {}),
  };
}

/** What a flag is called: "Flag 24×36", "Double net 18×24", "Cutter 24×72", "Floppy 4×8". Null: not one, or a 4×4 frame. */
export function flagName(i: Item): string | null {
  if (!isFlag(i)) return null;
  if (floppyOut(i)) return 'Floppy 4×8';
  if (i.catalogId === FRAME) return null;
  const { id, group } = flagSize(i);
  const cloth = flagClothId(i);
  const size = id === '48×48' ? '4×4' : id;
  const small = id === '10″' ? 'dot' : id === '4×14' ? 'finger' : '';
  if (cloth !== 'solid') return `${cloth === 'cookie' ? 'Cucoloris' : (FLAG_CLOTHS.find((c) => c.id === cloth)?.label ?? 'Flag')} ${small ? `${small} ` : ''}${size}`;
  return small ? `${small === 'dot' ? 'Dot' : 'Finger'} ${size}` : `${group === 'Cutters' ? 'Cutter' : id === '48×48' ? 'Floppy' : 'Flag'} ${size}`;
}
export function flagKg(i: Item): number | null {
  const s = flagSize(i);
  const cloth = flagClothId(i);
  return (cloth === 'solid' ? s.kg : cloth === 'cookie' ? s.cookieKg : s.netKg) ?? null;
}

/** The room it takes: across (what the plan shows) and up. */
export function clothSpan({ w, h, deg }: FlagCloth): { across: number; up: number } {
  if (deg === 45) return { across: Math.round((w + h) * Math.SQRT1_2), up: Math.round((w + h) * Math.SQRT1_2) };
  return deg === 90 ? { across: h, up: w } : { across: w, up: h };
}

/** Its bottom and top on the stand, cm: around head height, lower when it wouldn't fit under the ceiling. */
export function clothHeights(c: FlagCloth, ceilingCm: number): [number, number] {
  const { up } = clothSpan(c);
  const h0 = Math.max(5, Math.min(110, ceilingCm - 10 - up));
  return [h0, h0 + up];
}
