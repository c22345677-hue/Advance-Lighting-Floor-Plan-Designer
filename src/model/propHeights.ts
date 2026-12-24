// How tall props are, and products: small things that stand on whatever table is under them.
import { itemLook } from './gear';
import { rotate } from './geometry';
import type { Item } from './types';
import { libraryItem } from '../library/items';

/** How tall things are, cm: shadow length depends on it. */
const PROP_HEIGHT_CM: Record<string, number> = {
  table: 75,
  'round-table': 75,
  'coffee-table': 45,
  desk: 75,
  chair: 90,
  'office-chair': 100,
  armchair: 90,
  sofa: 85,
  stool: 65,
  bench: 45,
  bed: 60,
  'single-bed': 60,
  nightstand: 60,
  wardrobe: 200,
  dresser: 90,
  bookshelf: 200,
  tv: 120,
  counter: 90,
  fridge: 180,
  plant: 120,
  tree: 400,
  car: 150,
  piano: 110,
};

export const PRODUCT_ID = 'generic.prop.product';
export const isProduct = (i: Item): boolean => i.catalogId === PRODUCT_ID;
/** What a product can stand on, by style. */
const TOPS = new Set(['table', 'round-table', 'desk', 'counter', 'cabinet', 'bench', 'stool']);

/** How high a prop starts and ends, cm: a product's own height goes with its size, on top of what it stands on. */
export function propSpan(i: Item, all: readonly Item[]): [h0: number, h1: number] {
  if (!isProduct(i)) return [0, PROP_HEIGHT_CM[libraryItem(i.catalogId)?.id.replace('generic.prop.', '') ?? ''] ?? 90];
  const { w, d } = itemLook(i);
  const h0 = all.reduce((top, t) => {
    if (t === i || t.hidden || t.kind !== 'prop' || !TOPS.has(libraryItem(t.catalogId)?.style ?? '')) return top;
    const at = rotate({ x: i.pos.x - t.pos.x, y: i.pos.y - t.pos.y }, -t.rotationDeg);
    const look = itemLook(t);
    return Math.abs(at.x) <= look.w / 2 && Math.abs(at.y) <= look.d / 2 ? Math.max(top, propSpan(t, all)[1]) : top;
  }, 0);
  return [h0, h0 + Math.min(60, Math.max(8, Math.round(Math.max(w, d) * 2.4)))];
}

/** The product template used to make do with a tiny stool, which stood under the table in most views. */
export const properProduct = (i: Item): Item =>
  i.catalogId === 'generic.prop.stool' && i.sizeCm && Math.max(i.sizeCm.w, i.sizeCm.d) < 20 ? { ...i, catalogId: PRODUCT_ID, sizeCm: { w: 10, d: 10 } } : i;
