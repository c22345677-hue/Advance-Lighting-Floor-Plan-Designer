// Narrative layouts: dialogue, dinner table, car interior, walk-and-talk.
import { COLUMN_AHEAD_CM, DOLLY_ID } from '../../model/dolly';
import { aimAt, arc, rotate } from '../../model/geometry';
import type { Vec2 } from '../../model/types';
import type { DraftItem, TemplateDefinition } from '../types';
import { armLight, camera, countOption, light, lightsOption, person, prop } from './shared';

const C = { x: 0, y: 0 };

export const dialogue: TemplateDefinition = {
  id: 'dialogue',
  name: 'Two-person dialogue',
  description: 'Two actors facing each other; over-the-shoulder singles and a wide two shot.',
  kinds: ['narrative'],
  options: [{ type: 'number', key: 'gap', label: 'Distance between them', default: 150, min: 60, max: 400, step: 10, unit: 'cm' }, lightsOption],
  build: (o) => {
    const g = o.number('gap') / 2;
    const a = { x: -g, y: 0 };
    const b = { x: g, y: 0 };
    const items: DraftItem[] = [
      // They look at each other ("@0", "@1": the template's people, linked once cast).
      { ...person(a, aimAt(a, b), 'Actor 1'), lookAtActorId: '@1' },
      { ...person(b, aimAt(b, a), 'Actor 2'), lookAtActorId: '@0' },
      // Over-the-shoulder singles on 85 mm, each locked on the actor facing it; Cam C a 35 mm two shot.
      { ...camera({ x: -g - 120, y: 45 }, b, 'Cam A'), camera: { focalMm: 85, focusActorId: '@1' } },
      { ...camera({ x: g + 120, y: 45 }, a, 'Cam B'), camera: { focalMm: 85, focusActorId: '@0' } },
      { ...camera({ x: 0, y: 380 }, C, 'Cam C'), camera: { focalMm: 35, twoShot: ['@0', '@1'] } },
    ];
    if (o.boolean('lights'))
      items.push(
        // The back light covers both actors, so it's on neither of them; it hangs from a menace arm,
        // its stand out of every camera's frame.
        light('generic.light.mat', { x: 0, y: -220 }, C, { heightCm: 220, rig: { type: 'menace', angleDeg: 90 } }),
        light('generic.light.fresnel', { x: -g - 150, y: -150 }, b, { heightCm: 230, aimActorId: '@1' }),
        light('generic.light.fresnel', { x: g + 150, y: -150 }, a, { heightCm: 230, aimActorId: '@0' }),
      );
    return { shots: [{ name: 'Dialogue', items }] };
  },
};

/** The clearest view of someone still without a single, from the camera side of the table: they face
 *  the camera, nobody sits in the way, and it isn't on top of another camera. */
function bestSingle(seats: Vec2[], used: Set<number>, taken: Vec2[]): { seat: number; pos: Vec2 } {
  let best = { seat: 0, pos: { x: 0, y: 320 } };
  let top = -Infinity;
  for (let deg = -75; deg <= 75; deg += 5) {
    const pos = { x: 330 * Math.sin((deg * Math.PI) / 180), y: 330 * Math.cos((deg * Math.PI) / 180) };
    if (taken.some((t) => Math.hypot(t.x - pos.x, t.y - pos.y) < 90)) continue;
    seats.forEach((s, seat) => {
      if (used.has(seat)) return;
      const [vx, vy] = [s.x - pos.x, s.y - pos.y];
      const len = Math.hypot(vx, vy);
      const facing = (s.x * vx + s.y * vy) / (Math.hypot(s.x, s.y) * len);
      // How far the nearest other person is from the line of sight (45 cm is clear).
      const clear = Math.min(45, ...seats.filter((q) => q !== s && ((q.x - pos.x) * vx + (q.y - pos.y) * vy) / len < len).map((q) => Math.abs((q.x - pos.x) * vy - (q.y - pos.y) * vx) / len));
      const score = facing + clear / 20;
      if (score > top) {
        top = score;
        best = { seat, pos };
      }
    });
  }
  return best;
}

export const dinnerTable: TemplateDefinition = {
  id: 'dinner-table',
  name: 'Dinner table',
  description: 'Actors around a dining table, a wide master and singles.',
  kinds: ['narrative'],
  options: [countOption('actors', 'Actors', 4, 6), countOption('cameras', 'Cameras', 2, 4), lightsOption],
  build: (o) => {
    const n = o.number('actors');
    const seats = arc(C, n, 95, n > 1 ? 360 - 360 / n : 0, 0);
    const items: DraftItem[] = [{ ...prop('round-table', C), label: 'Table' }];
    seats.forEach((p, i) => {
      // Each actor sits on their chair (the 3D view seats them on it).
      items.push({ ...person(p, aimAt(p, C), `Actor ${i + 1}`), pose: 'seated' }, prop('chair', p, aimAt(p, C)));
    });
    // Cam A is the wide master; the others are 50 mm singles, each on whoever it sees best past
    // the backs of the people nearer to it.
    items.push({ ...camera({ x: 0, y: 420 }, C, 'Cam A'), camera: { focalMm: 28, focusItemId: '#Table' } });
    const taken = [{ x: 0, y: 420 }];
    const used = new Set<number>();
    for (let k = 1; k < o.number('cameras'); k++) {
      const best = bestSingle(seats, used, taken);
      used.add(best.seat);
      taken.push(best.pos);
      items.push({ ...camera(best.pos, seats[best.seat]!, `Cam ${String.fromCharCode(65 + k)}`), camera: { focalMm: 50, focusActorId: `@${best.seat}` } });
    }
    // The lantern hangs over the table from a menace arm, its stand out of the master.
    if (o.boolean('lights'))
      items.push({ ...light('generic.light.spacelight', C, { x: 0, y: 1 }, { heightCm: 230, aimItemId: '#Table', rig: { type: 'menace', side: 'left', reachCm: 380 } }), rotationDeg: 180 });
    return { shots: [{ name: 'Dinner', items }] };
  },
};

export const carInterior: TemplateDefinition = {
  id: 'car-interior',
  name: 'Car interior',
  description: 'Driver and passenger in a car; windshield two shot and side singles.',
  kinds: ['narrative'],
  options: [lightsOption],
  build: (o) => {
    // The car points up the plan; seats 45 cm either side of centre.
    const driver = { x: -40, y: -20 };
    const passenger = { x: 40, y: -20 };
    const ahead = { x: 0, y: -600 };
    const items: DraftItem[] = [
      prop('car', C),
      { ...person(driver, 0, 'Driver'), pose: 'seated' },
      { ...person(passenger, 0, 'Passenger'), pose: 'seated' },
      // Windshield two shot of both; a single of each from the opposite front corner, so nobody
      // sits in the way ("@0" driver, "@1" passenger).
      { ...camera({ x: 0, y: -260 }, { x: 0, y: -20 }, 'Cam A'), camera: { focalMm: 24, twoShot: ['@0', '@1'] } },
      { ...camera({ x: -150, y: -210 }, passenger, 'Cam B'), camera: { focalMm: 50, focusActorId: '@1' } },
      { ...camera({ x: 150, y: -210 }, driver, 'Cam C'), camera: { focalMm: 50, focusActorId: '@0' } },
    ];
    if (o.boolean('lights'))
      items.push(
        // In front of the car, each on the far side of who it lights, and following them.
        light('generic.light.led-panel', { x: 75, y: -310 }, driver, { heightCm: 165, aimActorId: '@0' }),
        light('generic.light.led-panel', { x: -75, y: -310 }, passenger, { heightCm: 165, aimActorId: '@1' }),
      );
    void ahead;
    return { shots: [{ name: 'Car', items }] };
  },
};

/** A camera riding a dolly from the start, on its column, the dolly facing the same way; or side by side with another dolly, linked to it, so they move as one. */
function dollyCam(pos: Vec2, target: Vec2, name: string, cam: NonNullable<DraftItem['camera']>, beside?: { dolly: string; pos: Vec2 }): DraftItem[] {
  const rotationDeg = aimAt(beside?.pos ?? pos, target);
  const back = rotate({ x: 0, y: COLUMN_AHEAD_CM }, rotationDeg);
  const under = { x: pos.x + back.x, y: pos.y + back.y };
  return [
    { kind: 'set', catalogId: DOLLY_ID, pos: under, rotationDeg, label: `Dolly ${name}`, ...(beside ? { attachedTo: { to: `#Dolly ${beside.dolly}`, offset: { x: pos.x - beside.pos.x, y: pos.y - beside.pos.y }, rotDeg: 0 } } : {}) },
    { ...camera(pos, target, `Cam ${name}`), camera: cam, attachedTo: { to: `#Dolly ${name}`, offset: { x: 0, y: -COLUMN_AHEAD_CM }, rotDeg: 0 } },
  ];
}

export const walkAndTalk: TemplateDefinition = {
  id: 'walk-and-talk',
  name: 'Walk and talk',
  description: 'Two actors walking towards leading cameras (a two shot from the front and from either side, on parallel dollies), with blocking marks.',
  kinds: ['narrative'],
  options: [{ type: 'number', key: 'distance', label: 'Walk length', default: 600, min: 200, max: 2000, step: 50, unit: 'cm' }, lightsOption],
  build: (o) => {
    const len = o.number('distance');
    const between: Vec2 = { x: 0, y: len / 2 };
    const front: Vec2 = { x: 0, y: len / 2 - 230 };
    const walker = (x: number, label: string): DraftItem => {
      const start: Vec2 = { x, y: len / 2 };
      const end: Vec2 = { x, y: -len / 2 };
      return { ...person(start, 0, label), blocking: { marks: [start, end], at: 0 } };
    };
    return {
      shots: [
        {
          name: 'Walk and talk',
          items: [
            walker(-35, 'Actor 1'),
            walker(35, 'Actor 2'),
            // Leading cameras, all two shots, each riding its own dolly: A in the middle, B and C to
            // either side and further back on longer lenses, their dollies parallel to A's and moving along with it.
            ...dollyCam(front, between, 'A', { focalMm: 30, twoShot: ['@0', '@1'] }),
            ...dollyCam({ x: 205, y: front.y - 135 }, between, 'B', { focalMm: 100, twoShot: ['@0', '@1'] }, { dolly: 'A', pos: front }),
            ...dollyCam({ x: -205, y: front.y - 135 }, between, 'C', { focalMm: 100, twoShot: ['@0', '@1'] }, { dolly: 'A', pos: front }),
            // At the first mark: a big soft key beside the cameras and a high backlight well behind
            // them, on a menace arm so its stand is out of every frame.
            ...(o.boolean('lights')
              ? [
                  light('generic.light.soft-panel-large', { x: -320, y: len / 2 - 150 }, { x: 0, y: len / 2 }, { heightCm: 220, aimActorId: '@0' }),
                  armLight('generic.light.hmi-par', { x: 60, y: len / 2 + 450 }, { x: 35, y: len / 2 }, 'menace', { x: 500, y: len / 2 + 450 }, { heightCm: 380, intensityPct: 40, aimActorId: '@1' }),
                ]
              : []),
          ],
        },
      ],
    };
  },
};
