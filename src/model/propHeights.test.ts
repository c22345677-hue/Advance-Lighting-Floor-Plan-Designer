import { describe, expect, it } from 'vitest';
import { applyTemplate } from '../templates/apply';
import { getTemplate } from '../templates/registry';
import { backdropOf, isBackdrop, isChroma } from './backdrops';
import { isProduct, PRODUCT_ID, properProduct, propSpan } from './propHeights';
import { buildScene3D } from './scene3d';
import type { Item } from './types';

const prop = (id: string, x: number, more: Partial<Item> = {}): Item => ({ id, kind: 'prop', catalogId: `generic.prop.${id}`, pos: { x, y: 0 }, rotationDeg: 0, ...more });

describe('products', () => {
  it('stand on what is under them, else on the floor', () => {
    const [desk, counter] = [prop('desk', 0), prop('counter', 500)];
    const at = (x: number) => propSpan(prop('product', x), [desk, counter])[0];
    expect([at(0), at(500), at(250)]).toEqual([75, 90, 0]);
    expect(propSpan(desk, [desk])).toEqual([0, 75]);
  });

  it('the product template shows its product on the table in every view, in front of a textured backdrop', () => {
    const { shots, setItems } = applyTemplate(getTemplate('tabletop')!, {}, { origin: { x: 300, y: 100 }, rotationDeg: 90 });
    const items = [...setItems, ...shots[0]!.items];
    expect(items.some((i) => i.catalogId === 'generic.prop.stool')).toBe(false);
    const product = items.find(isProduct)!;
    const cam = items.find((i) => i.kind === 'camera')!;
    // The camera that's on it, and one that isn't (as in the walk).
    for (const c of [cam, { ...cam, id: 'walk', camera: { focalMm: 27 } }]) {
      const s = buildScene3D(c, items, []).solids.find((q) => q.id === product.id)!;
      expect(s.h0).toBe(75);
      expect(s.model?.id).toBe('product');
    }
    const drop = items.find(isBackdrop)!;
    expect(isChroma(drop)).toBe(false);
    expect(backdropOf(drop).pattern).not.toBe('plain');
  });

  it('the tiny stool in older plans becomes a product, a real stool stays', () => {
    expect(properProduct(prop('stool', 0, { sizeCm: { w: 14, d: 14 } })).catalogId).toBe(PRODUCT_ID);
    expect(properProduct(prop('stool', 0)).catalogId).toBe('generic.prop.stool');
    expect(properProduct(prop('stool', 0, { sizeCm: { w: 30, d: 30 } })).catalogId).toBe('generic.prop.stool');
  });
});
