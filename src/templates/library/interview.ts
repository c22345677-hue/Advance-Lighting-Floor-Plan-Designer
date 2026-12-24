import type { TemplateDefinition } from '../types';
import { armLight, camera, countOption, interviewLayout, interviewLights, light, lightsOption, person } from './shared';

export const interview: TemplateDefinition = {
  id: 'interview',
  name: 'Interviewer + interviewee',
  description:
    'Seated interview: interviewees facing the interviewers, a single on each and a two shot of both, every camera on one side of their eyeline so looks always match. A softbox and a back light for each side, stands out of frame.',
  kinds: ['doc'],
  placeholder: true,
  options: [
    countOption('interviewees', 'Interviewees', 1, 4),
    countOption('interviewers', 'Interviewers', 1, 3),
    countOption('cameras', 'Cameras', 3, 4),
    lightsOption,
  ],
  build: (o) => {
    const items = interviewLayout(o.number('interviewees'), o.number('interviewers'), o.number('cameras'));
    return { shots: [{ name: 'Interview', items: o.boolean('lights') ? [...items, ...interviewLights(items)] : items }] };
  },
};

export const intervieweeOnly: TemplateDefinition = {
  id: 'interviewee-only',
  name: 'Interviewee only',
  description: 'Only the interviewee is filmed: a medium shot and a close-up from beside the interviewer, one softbox and a fresnel behind the interviewee.',
  kinds: ['doc'],
  placeholder: true,
  options: [lightsOption],
  build: (o) => {
    const at = { x: -110, y: 0 };
    const asker = { x: 110, y: 0 };
    const single = (label: string, pos: { x: number; y: number }, focalMm: number) => ({ ...camera(pos, at, label), camera: { focalMm, focusActorId: '@0' } });
    const on = { aimActorId: '@0' };
    return {
      shots: [
        {
          name: 'Interview',
          items: [
            person(at, 90, 'Interviewee', 'interviewee'),
            { ...person(asker, 270, 'Interviewer', 'interviewer'), pose: 'seated' as const },
            single('Cam A', { x: 83, y: 134 }, 50),
            single('Cam B', { x: 112, y: 82 }, 100),
            ...(o.boolean('lights')
              ? [
                  light('generic.light.cob-softbox', { x: 103, y: -122 }, at, { ...on, heightCm: 190 }),
                  armLight('generic.light.fresnel', { x: -225, y: -38 }, at, 'boom', { x: -228, y: 174 }, { ...on, heightCm: 250, intensityPct: 40 }),
                ]
              : []),
          ],
        },
      ],
    };
  },
};
