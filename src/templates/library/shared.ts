// Helpers shared by the template layouts.
import { GENERIC } from '../../catalog/generic';
import { add, aimAt, arc, rotate, row } from '../../model/geometry';
import { interviewCameraTargets } from '../../model/project';
import type { CastRole, Vec2 } from '../../model/types';
import type { DraftItem, NumberOption } from '../types';

export const countOption = (key: string, label: string, def: number, max: number): NumberOption => ({
  type: 'number',
  key,
  label,
  default: def,
  min: 1,
  max,
});

/** Rough camera-to-subject distance per framing, cm. Placeholder until real layouts. */
export const FRAMING_DISTANCE_CM: Record<string, number> = {
  wide: 400,
  medium: 250,
  close: 170,
};

/** A person; `role` decides what they become in the project's cast (default: by project type). */
export const person = (pos: Vec2, rotationDeg: number, label: string, role?: CastRole): DraftItem => ({
  kind: 'person',
  catalogId: GENERIC.person,
  pos,
  rotationDeg,
  label,
  ...(role ? { castRole: role } : {}),
});

export const camera = (pos: Vec2, target: Vec2, label: string): DraftItem => ({
  kind: 'camera',
  catalogId: GENERIC.camera,
  pos,
  rotationDeg: aimAt(pos, target),
  label,
});

/**
 * Placeholder layout: subjects in a row at (0, 0) facing down (+y), cameras on an arc
 * below them, each at its own framing distance.
 */
export function subjectsFacingCameras(
  subjectLabel: string,
  subjectCount: number,
  cameraFramings: string[],
  spreadDeg: number,
  role?: CastRole,
): DraftItem[] {
  const center = { x: 0, y: 0 };
  const subjects = row(center, subjectCount, 120).map((p, i) =>
    person(p, 180, subjectCount > 1 ? `${subjectLabel} ${i + 1}` : subjectLabel, role),
  );
  const cameras = cameraFramings.map((framing, i) => {
    const dist = FRAMING_DISTANCE_CM[framing] ?? FRAMING_DISTANCE_CM.medium!;
    const pos = arc(center, cameraFramings.length, dist, spreadDeg, 180)[i]!;
    return camera(pos, center, `Cam ${String.fromCharCode(65 + i)}`);
  });
  return [...subjects, ...cameras];
}

/**
 * An interview laid out for matching eyelines: interviewees on the left facing the interviewers
 * on the right, and every camera on the same side of that line (below it on the plan). So in
 * every shot the interviewees look left to right and the interviewers right to left.
 *
 * Cameras take their people in the same order the project assigns them (see
 * interviewCameraTargets): a single from beside the person they look at, slightly off their
 * eyeline; a two shot from further back, off to the camera side.
 */
export function interviewLayout(interviewees: number, interviewers: number, cameras: number): DraftItem[] {
  const ees = column({ x: -110, y: 0 }, interviewees, 120);
  const ers = column({ x: 110, y: 0 }, interviewers, 100);
  const mean = (ps: Vec2[]) => ({ x: ps.reduce((t, p) => t + p.x, 0) / ps.length, y: ps.reduce((t, p) => t + p.y, 0) / ps.length });
  const eeMid = mean(ees);
  const erMid = ers.length ? mean(ers) : { x: eeMid.x + 220, y: eeMid.y };
  const people = [
    ...ees.map((p, i) => person(p, aimAt(p, erMid), interviewees > 1 ? `Interviewee ${i + 1}` : 'Interviewee', 'interviewee')),
    // A seated interview: the interviewers sit too.
    ...ers.map((p, i) => ({ ...person(p, aimAt(p, eeMid), interviewers > 1 ? `Interviewer ${i + 1}` : 'Interviewer', 'interviewer'), pose: 'seated' as const })),
  ];
  const at: Record<string, Vec2> = {};
  ees.forEach((p, i) => (at[`e${i}`] = p));
  ers.forEach((p, i) => (at[`r${i}`] = p));
  /** `from` + `dist` along `toward`, turned `deg` to the camera side (down the plan). */
  const out = (from: Vec2, toward: Vec2, deg: number, dist: number) => {
    const len = Math.hypot(toward.x - from.x, toward.y - from.y) || 1;
    const u = { x: (toward.x - from.x) / len, y: (toward.y - from.y) / len };
    const [p, q] = [rotate(u, deg), rotate(u, -deg)];
    const d = p.y >= q.y ? p : q;
    return add(from, { x: d.x * dist, y: d.y * dist });
  };
  const targets = interviewCameraTargets(ees.map((_, i) => `e${i}`), ers.map((_, i) => `r${i}`));
  // One on one with a two shot: the singles sit a little closer to the eyeline, tripods and all
  // out of its frame.
  const pair = interviewees === 1 && interviewers === 1 && cameras >= 3;
  const cams = Array.from({ length: cameras }, (_, k) => {
    const t = targets[k];
    let pos: Vec2;
    let aim: Vec2;
    if (typeof t === 'string') {
      // A single, from beside whoever they're talking to.
      aim = at[t]!;
      pos = out(aim, t.startsWith('e') ? erMid : eeMid, pair ? 25 : 40, pair ? 335 : 250);
    } else if (t) {
      const [a, b] = [at[t[0]]!, at[t[1]]!];
      aim = mean([a, b]);
      // Two interviewees: from the interviewer's side; interviewee and interviewer: side on.
      pos = t[1].startsWith('e') ? out(aim, erMid, 60, 300) : out(aim, b, 90, 350);
    } else {
      aim = mean([eeMid, erMid]);
      pos = pair ? out(aim, erMid, 60, 460) : out(aim, erMid, 90, 400);
    }
    const cam = camera(pos, aim, `Cam ${String.fromCharCode(65 + k)}`);
    // One more than there are people and pairs: another two shot.
    return t ? cam : { ...cam, camera: { focalMm: 35, twoShot: ['@0', '@1'] as [string, string] } };
  });
  return [...people, ...cams];
}

/** A light at `pos` aimed at `target`, out on an arm with its stand at `stand` (as far as the arm reaches). */
export const armLight = (catalogId: string, pos: Vec2, target: Vec2, type: 'boom' | 'menace', stand: Vec2, extra: Partial<DraftItem['light']> = {}): DraftItem =>
  light(catalogId, pos, target, { ...extra, rig: { type, angleDeg: aimAt(pos, stand), reachCm: Math.round(Math.hypot(stand.x - pos.x, stand.y - pos.y)) } });

/**
 * Starter lights for an interview: a softbox key for each side, from across the eyeline (so the
 * shadow side faces the cameras), high on a menace arm; and a fresnel behind each side, on a
 * boom. Every stand is out past the people, clear of the singles and of the two shot.
 */
export function interviewLights(items: readonly DraftItem[]): DraftItem[] {
  const people = items.filter((i) => i.kind === 'person');
  const top = Math.min(...people.map((i) => i.pos.y));
  return (['interviewee', 'interviewer'] as const).flatMap((role) => {
    const ps = people.filter((i) => i.castRole === role);
    // The one in the middle: the lights stay on them wherever they go.
    const who = ps[(ps.length - 1) >> 1]!;
    const at = who.pos;
    // Which way is behind them on the plan: interviewees are on the left.
    const out = Math.sign(at.x);
    const on = { aimActorId: `@${people.indexOf(who)}` };
    return [
      armLight('generic.light.cob-softbox', { x: -75 * out, y: top - 200 }, at, 'menace', { x: -300 * out, y: 110 }, { ...on, heightCm: 290, intensityPct: role === 'interviewee' ? 100 : 70 }),
      armLight('generic.light.fresnel', { x: at.x + 180 * out, y: at.y }, at, 'boom', { x: at.x + 330 * out, y: at.y + 90 }, { ...on, heightCm: 250, intensityPct: 40 }),
    ];
  });
}

/** Every camera locked on one of the first `subjects` people in turn, centred, on `focalMm`. */
export function lockCameras(items: DraftItem[], subjects: number, focalMm: number): DraftItem[] {
  let k = 0;
  return items.map((i) => (i.kind === 'camera' ? { ...i, camera: { focalMm, centered: true, focusActorId: `@${k++ % subjects}` } } : i));
}

/**
 * Starter lights for people in a row facing the cameras: soft key, weaker fill, and a hair light
 * right behind them, above the frame, on an arm long enough to keep its stand out of every frame.
 * All follow the person in the middle.
 */
export function presenterLights(count: number, cameras: number, level = 1): DraftItem[] {
  const half = (count - 1) * 60;
  const middle = (count - 1) >> 1;
  const at = row({ x: 0, y: 0 }, count, 120)[middle]!;
  const on = { aimActorId: `@${middle}` };
  return [
    light('generic.light.cob-softbox', { x: -180 - half, y: 150 }, at, { ...on, heightCm: 190, intensityPct: Math.round(100 * level) }),
    light('generic.light.led-panel-2x1', { x: 200 + half, y: 170 }, at, { ...on, heightCm: 180, intensityPct: Math.round(35 * level) }),
    light('generic.light.fresnel', { x: at.x, y: -170 }, at, {
      ...on,
      heightCm: 280,
      intensityPct: Math.round(40 * level),
      rig: { type: 'boom', angleDeg: 110, reachCm: count === 1 && cameras === 1 ? 220 : 350 },
    }),
  ];
}

/** `count` points in a column through `center` (top to bottom), `spacing` apart. */
const column = (center: Vec2, count: number, spacing: number): Vec2[] =>
  row({ x: 0, y: 0 }, count, spacing).map((p) => ({ x: center.x, y: center.y + p.x }));

/** A light (generic stand-in) at `pos`, aimed at `target`. */
export const light = (catalogId: string, pos: Vec2, target: Vec2, extra: Partial<DraftItem['light']> = {}): DraftItem => ({
  kind: 'light',
  catalogId,
  pos,
  rotationDeg: aimAt(pos, target),
  light: { ...extra },
});

/** A prop from the library, e.g. "table". */
export const prop = (id: string, pos: Vec2, rotationDeg = 0): DraftItem => ({ kind: 'prop', catalogId: `generic.prop.${id}`, pos, rotationDeg });

/** A grip item, e.g. "polyboard" or "flag". */
export const grip = (id: string, pos: Vec2, target: Vec2, extra: Partial<DraftItem> = {}): DraftItem => ({
  kind: 'grip',
  catalogId: `generic.grip.${id}`,
  pos,
  rotationDeg: aimAt(pos, target),
  ...extra,
});

export const lightsOption = { type: 'boolean' as const, key: 'lights', label: 'Starter lights', default: true };
