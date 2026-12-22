// The shot list: camera set-ups kept with the scene (where the camera is, its lens and settings,
// who it's on), to go back to and to print as a storyboard.
import { DEFAULT_LENS_MM, horizontalFovDeg } from './lens';
import type { Actor, CameraProps, Item, Vec2 } from './types';

export interface SceneShot {
  id: string;
  name: string;
  /** The camera it was taken with; if that's gone, going back to the shot brings one in. */
  cameraId: string;
  cameraLabel?: string;
  catalogId?: string;
  pos: Vec2;
  rotationDeg: number;
  camera: CameraProps;
  /** How it's framed ("Medium close-up · Anna"). */
  framing: string;
  note?: string;
  /** Its picture (see app/images.ts). */
  stillId?: string;
}

/** The size of a shot by how much height fits in the frame at the subject, cm. */
export function shotSize(frameCm: number): string {
  if (frameCm < 30) return 'Extreme close-up';
  if (frameCm < 60) return 'Close-up';
  if (frameCm < 85) return 'Medium close-up';
  if (frameCm < 125) return 'Medium';
  if (frameCm < 165) return 'Medium wide';
  if (frameCm < 260) return 'Full';
  if (frameCm < 600) return 'Wide';
  return 'Very wide';
}

/** Framing in words: the size of the shot and who or what it's on. */
export function framingOf(cam: Item, items: readonly Item[], actors: readonly Actor[], nameOf: (i: Item) => string): string {
  const c = cam.camera ?? {};
  const person = (id: string | undefined) => (id ? items.find((i) => i.actorId === id) : undefined);
  const two = c.twoShot?.map(person).filter((i): i is Item => !!i);
  const r = (cam.rotationDeg * Math.PI) / 180;
  const f = { x: Math.sin(r), y: -Math.cos(r) };
  const half = horizontalFovDeg(c.focalMm ?? DEFAULT_LENS_MM) / 2;
  // Following no one: whoever is nearest the middle of the frame.
  const seen = items
    .filter((i) => i.kind === 'person' && !i.hidden)
    .map((i) => ({ i, along: (i.pos.x - cam.pos.x) * f.x + (i.pos.y - cam.pos.y) * f.y, across: Math.abs((i.pos.x - cam.pos.x) * -f.y + (i.pos.y - cam.pos.y) * f.x) }))
    .filter((q) => q.along > 30 && (Math.atan2(q.across, q.along) * 180) / Math.PI < half)
    .sort((a, b) => a.across / a.along - b.across / b.along)[0]?.i;
  const on = two?.length === 2 ? two : [person(c.focusActorId) ?? items.find((i) => i.id === c.focusItemId) ?? seen].filter((i): i is Item => !!i);
  if (!on.length) return 'No subject';
  const far = on.reduce((n, i) => n + Math.hypot(i.pos.x - cam.pos.x, i.pos.y - cam.pos.y), 0) / on.length;
  const frame = (2 * far * Math.tan((half * Math.PI) / 180) * 9) / 16;
  const who = on.map((i) => actors.find((a) => a.id === i.actorId)?.name ?? nameOf(i)).join(' & ');
  return `${shotSize(frame)}${on.length === 2 ? ' two shot' : ''} · ${who}`;
}

/** The scene's camera put back as the shot had it: a patch for it, or a new camera when it's gone. */
export function recallShot(shot: SceneShot, items: readonly Item[], newId: string): { patch: { id: string; patch: Partial<Item> } } | { add: Item } {
  const state = { pos: { ...shot.pos }, rotationDeg: shot.rotationDeg, camera: structuredClone(shot.camera) };
  const cam = items.find((i) => i.id === shot.cameraId && i.kind === 'camera');
  if (cam) return { patch: { id: cam.id, patch: { ...state, attachedTo: undefined } } };
  return { add: { id: newId, kind: 'camera', catalogId: shot.catalogId ?? 'generic.camera', label: shot.cameraLabel, ...state } };
}

/** "4A": the scene's number, then a letter per shot (after Z: AA, AB…). */
export const shotCode = (sceneNo: number, k: number): string => {
  let letters = '';
  for (let n = k + 1; n > 0; n = Math.floor((n - 1) / 26)) letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  return `${sceneNo}${letters}`;
};
