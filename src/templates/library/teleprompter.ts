import { GENERIC } from '../../catalog/generic';
import type { TemplateDefinition } from '../types';
import { countOption, lightsOption, lockCameras, presenterLights, subjectsFacingCameras } from './shared';

export const teleprompter: TemplateDefinition = {
  id: 'teleprompter',
  name: 'Teleprompter',
  description: 'Presenter reading a teleprompter, talking straight into the lens.',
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
    return { shots: [{ name: 'Teleprompter', items: o.boolean('lights') ? [...items, ...presenterLights(n)] : items }] };
  },
};
