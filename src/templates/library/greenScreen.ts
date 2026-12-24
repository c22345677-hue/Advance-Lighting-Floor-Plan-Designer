import { BACKDROP_ID, CHROMA_GREEN } from '../../model/backdrops';
import type { TemplateDefinition } from '../types';
import {
  countOption,
  light,
  lightsOption,
  lockCameras,
  presenterLights,
  subjectsFacingCameras,
} from './shared';

export const greenScreen: TemplateDefinition = {
  id: 'green-screen',
  name: 'Green screen',
  description:
    'Subjects in front of a chroma green backdrop, well away from it, with a hair light right behind them; the backdrop lit evenly by a 2×1 panel each side; cameras on 50 mm, locked on the subjects.',
  kinds: ['doc', 'narrative'],
  placeholder: true,
  options: [
    countOption('subjects', 'Subjects', 1, 4),
    countOption('cameras', 'Cameras', 1, 2),
    {
      type: 'select',
      key: 'screenWidth',
      label: 'Backdrop width',
      default: '600',
      choices: [
        { value: '300', label: '3 m' },
        { value: '600', label: '6 m' },
        { value: '900', label: '9 m' },
      ],
    },
    { ...lightsOption, label: 'Lights on the subjects' },
  ],
  build: (o) => {
    const width = Number(o.select('screenWidth'));
    const subjects = o.number('subjects');
    const cameras = o.number('cameras');
    // Well behind the subjects, so no green spills on them (a 3 m screen a bit closer, to still fill the frame).
    const screen = { x: 0, y: width <= 300 ? -330 : -450 };
    const people = subjectsFacingCameras(
      'Subject',
      subjects,
      Array.from({ length: cameras }, () => 'medium'),
      30,
    );
    // Each camera on 50 mm, locked on a subject ('@k': the template's k-th person).
    const items = lockCameras(people, subjects, 50);
    if (o.boolean('lights')) items.push(...presenterLights(subjects, cameras, 0.3));
    // A 2×1 LED panel each side of the screen, pointed at its centre, lighting it evenly.
    for (const side of [-1, 1]) {
      items.push(
        light(
          'generic.light.led-panel-2x1',
          { x: side * (width / 2 + 60), y: screen.y + 200 },
          screen,
          { aimItemId: '#Green screen', heightCm: 180, throwCm: 400 },
        ),
      );
    }
    return {
      setItems: [
        {
          kind: 'grip',
          catalogId: BACKDROP_ID,
          pos: screen,
          rotationDeg: 0,
          sizeCm: { w: width, d: 12 },
          backdrop: { color: CHROMA_GREEN, sweepCm: 120 },
          label: 'Green screen',
        },
      ],
      shots: [{ name: 'Green screen', items }],
    };
  },
};
