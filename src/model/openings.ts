// Doors and windows in the camera views: how high each kind reaches, so the wall goes on over
// (and under) it. Their models are in app/camera3d/openings3d.ts.
import { isOpening, libraryItem } from '../library/items';
import { itemLook } from './gear';
import type { Item } from './types';
import { DEFAULT_WALL_CM, wallSegments } from './walls';

export interface Opening {
  kind: 'door' | 'window';
  style: string;
  /** Its width, and the thickness of the wall it's in, cm. */
  w: number;
  d: number;
}

/** From the floor to the bottom and to the top of the hole in the wall, cm. */
const DOOR_TOP: Record<string, number> = { sliding: 215, garage: 225 };
const WINDOW: Record<string, [number, number]> = { picture: [55, 215], bay: [50, 215], 'floor-to-ceiling': [0, 268] };

export function openingOf(i: Item, all: readonly Item[]): { opening: Opening; h0: number; h1: number } | null {
  if (!isOpening(i.catalogId)) return null;
  const kind = itemLook(i).shape === 'window' ? 'window' : 'door';
  const style = libraryItem(i.catalogId)?.style ?? (kind === 'door' ? 'single' : 'standard');
  const wall = i.inWall && all.find((o) => o.id === i.inWall!.wallId && o.wall);
  const seg = wall && wallSegments(wall)[i.inWall!.seg];
  const [h0, h1] = kind === 'door' ? [0, DOOR_TOP[style] ?? 208] : (WINDOW[style] ?? [90, 210]);
  // (No wider than the stretch of wall it's in.)
  const w = Math.min(itemLook(i).w, seg ? Math.hypot(seg[1].x - seg[0].x, seg[1].y - seg[0].y) : Infinity);
  return { opening: { kind, style, w, d: wall ? (wall.wall!.thicknessCm ?? DEFAULT_WALL_CM) : Math.max(8, itemLook(i).d) }, h0, h1 };
}
