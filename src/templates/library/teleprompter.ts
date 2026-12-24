import { GENERIC } from '../../catalog/generic';
import { BACKDROP_ID } from '../../model/backdrops';
import type { TemplateDefinition } from '../types';
import { countOption, lightsOption, lockCameras, presenterLights, subjectsFacingCameras } from './shared';

export const teleprompter: TemplateDefinition = {
  id: 'teleprompter',
  name: 'Teleprompter',
  description: 'Presenter reading a teleprompter, talking straight into the lens, in front of a painted canvas backdrop with a hair light right behind them.',
  kinds: ['doc'],
  placeholder: true,
  options: [
    countOption('presenters', 'Presenters', 1, 3),
    countOption('cameras', 'Cameras', 1, 3),
    lightsOption,
  ],
  build: (o) => {
    const n = o.number('presenters');
    const cams = Array.from({ length: o.number('cameras') }, () => 'medium');
    const plain = lockCameras(subjectsFacingCameras('Presenter', n, cams, 30), n, 50);
    const items = plain.map((i) => (i.kind === 'camera' ? { ...i, catalogId: GENERIC.prompterCamera } : i));
    return {
      setItems: [
        {
          kind: 'grip',
          catalogId: BACKDROP_ID,
          pos: { x: 0, y: -330 },
          rotationDeg: 0,
          sizeCm: { w: 600, d: 12 },
          backdrop: { pattern: 'canvas', color: '#2c3e5c', sweepCm: 220 },
        },
      ],
      shots: [{ name: 'Teleprompter', items: o.boolean('lights') ? [...items, ...presenterLights(n, cams.length)] : items }],
    };
  },
};
