// Product tabletop: a product on a table, camera, soft key, rim light and bounce.
import { BACKDROP_ID } from '../../model/backdrops';
import { PRODUCT_ID } from '../../model/propHeights';
import type { TemplateDefinition } from '../types';
import { camera, grip, light, prop } from './shared';

export const tabletop: TemplateDefinition = {
  id: 'tabletop',
  name: 'Product tabletop',
  description: 'A product on a table in front of a concrete-look backdrop, with a soft key, a rim light and a bounce card.',
  kinds: ['narrative', 'doc'],
  options: [],
  build: () => {
    const product = { x: 0, y: 0 };
    return {
      setItems: [
        {
          kind: 'grip',
          catalogId: BACKDROP_ID,
          pos: { x: 0, y: -230 },
          rotationDeg: 0,
          sizeCm: { w: 272, d: 12 },
          backdrop: { pattern: 'concrete', color: '#5b5f64', sweepCm: 60 },
          grip: { heightCm: 250 },
        },
      ],
      shots: [
        {
          name: 'Tabletop',
          items: [
            prop('desk', { x: 0, y: -10 }),
            { kind: 'prop', catalogId: PRODUCT_ID, pos: product, rotationDeg: 0, label: 'Product' },
            // 100 mm, held on the product.
            { ...camera({ x: 0, y: 220 }, product, 'Cam A'), camera: { focalMm: 100, focusItemId: '#Product' } },
            light('generic.light.cob-softbox', { x: -130, y: 110 }, product, { heightCm: 150, aimItemId: '#Product' }),
            light('generic.light.led-panel', { x: 110, y: -150 }, product, { heightCm: 150, aimItemId: '#Product', rig: { type: 'c-arm', side: 'left' } }),
            grip('polyboard', { x: 120, y: 60 }, product),
          ],
        },
      ],
    };
  },
};
