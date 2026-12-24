// Project files: a whole project (all scenes and the cast) plus the gear list it uses, as one
// JSON file that can be moved between devices by Drive, email or USB.
import { properProduct } from './propHeights';
import { BACKDROP_PATTERNS } from './backdrops';
import { RUG_PATTERNS } from './rugs';
import type { GearList } from './gearList';
import type { Project } from './project';
import type { Look } from './looks';
import type { SceneShot } from './shots';
import type { Item, Vec2 } from './types';

export const PROJECT_FILE_EXT = '.floorplan.json';

interface ProjectFile {
  app: 'lighting-floor-plan-designer';
  version: 1;
  savedAt: string;
  project: Project;
  gearList?: GearList;
  /** The project's pictures (a traced plan, stills), by id. */
  images?: Record<string, string>;
}

export function projectFileName(p: Project): string {
  const safe = (p.name || 'Untitled project').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 100).trim() || 'project';
  return `${safe}${PROJECT_FILE_EXT}`;
}

export function toProjectFile(project: Project, gearLists: readonly GearList[], images?: Record<string, string>): string {
  const file: ProjectFile = {
    app: 'lighting-floor-plan-designer',
    version: 1,
    savedAt: new Date().toISOString(),
    project,
    gearList: gearLists.find((l) => l.id === project.gearListId),
    ...(images && Object.keys(images).length ? { images } : {}),
  };
  return JSON.stringify(file, null, 2);
}

/** `dropped`: items in the file too damaged to place (left out rather than breaking the plan). */
export type OpenResult = { ok: true; project: Project; gearList?: GearList; images: Record<string, string>; dropped: number } | { ok: false; error: string };

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** An item the plan can draw: ids and kind as text, a position in numbers. */
function soundItem(i: unknown): boolean {
  if (!i || typeof i !== 'object') return false;
  const it = i as Record<string, unknown>;
  const pos = it.pos as Record<string, unknown> | undefined;
  return typeof it.id === 'string' && typeof it.kind === 'string' && (it.catalogId === undefined || typeof it.catalogId === 'string') && !!pos && num(pos.x) && num(pos.y) && (it.rotationDeg === undefined || num(it.rotationDeg));
}

const isPoint = (p: unknown): boolean => !!p && typeof p === 'object' && num((p as Vec2).x) && num((p as Vec2).y);
const isText = (v: unknown) => typeof v === 'string';
const listOf = (v: unknown, ok: (x: unknown) => boolean) => Array.isArray(v) && v.every(ok);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** What an item must have right for the plan to draw it: anything else that's damaged is taken off it. */
function tidyItem(i: Item): Item | null {
  const it = { ...i } as Item & Record<string, unknown>;
  const drop = (key: string, ok: boolean) => {
    if (it[key] !== undefined && !ok) delete it[key];
  };
  // Walls are nothing without their corners.
  if (it.wall !== undefined && !(isObject(it.wall) && listOf(it.wall.points, isPoint) && it.wall.points.length > 1)) return null;
  drop('inWall', isObject(it.inWall) && isText(it.inWall.wallId) && num(it.inWall.seg) && num(it.inWall.offsetCm));
  drop('label', isText(it.label));
  drop('sizeCm', isObject(it.sizeCm) && num(it.sizeCm.w) && num(it.sizeCm.d) && it.sizeCm.w > 0 && it.sizeCm.d > 0);
  drop('attachedTo', isObject(it.attachedTo) && isText(it.attachedTo.to) && isPoint(it.attachedTo.offset) && num(it.attachedTo.rotDeg));
  drop('pose', ['standing', 'seated', 'lying', 'side-left', 'side-right'].includes(it.pose as string));
  drop('handsOff', it.handsOff === true);
  drop('onProp', isObject(it.onProp) && isText(it.onProp.to) && isPoint(it.onProp.at) && num(it.onProp.deg) && (it.onProp.side === undefined || [0, 1, 2, 3].includes(it.onProp.side)));
  drop('rug', isObject(it.rug));
  if (it.rug) it.rug = { pattern: RUG_PATTERNS.some(([p]) => p === it.rug!.pattern) ? it.rug.pattern : undefined, color: /^#[0-9a-f]{6}$/i.test(String(it.rug.color)) ? it.rug.color : undefined };
  drop('backdrop', isObject(it.backdrop));
  if (it.backdrop) {
    const { pattern, color, sweepCm, bare } = it.backdrop;
    it.backdrop = { pattern: BACKDROP_PATTERNS.some(([p]) => p === pattern) ? pattern : undefined, color: /^#[0-9a-f]{6}$/i.test(String(color)) ? color : undefined, sweepCm: num(sweepCm) ? sweepCm : undefined, bare: bare === true || undefined };
  }
  drop('path', isObject(it.path) && listOf(it.path.points, isPoint));
  drop('blocking', isObject(it.blocking) && listOf(it.blocking.marks, isPoint) && num(it.blocking.at));
  drop('grip', isObject(it.grip));
  drop('meter', isObject(it.meter));
  drop('camera', isObject(it.camera));
  drop('note', isObject(it.note));
  drop('light', isObject(it.light));
  if (it.note) {
    const n = (it.note = { ...it.note });
    if (!isText(n.text)) n.text = '';
    if (!listOf(n.strokes, (s) => listOf(s, num))) delete n.strokes;
    if (!listOf(n.points, num)) delete n.points;
  }
  if (it.light) {
    const l = (it.light = { ...it.light }) as Record<string, unknown>;
    for (const key of ['gels', 'modifierIds']) if (!listOf(l[key], isText)) delete l[key];
    if (!listOf(l.doors, num)) delete l.doors;
    if (!num(l.tiltDeg)) delete l.tiltDeg;
    const on = l.onPole;
    if (!(isObject(on) && isText(on.to) && num(on.atCm) && num(on.postDeg) && num(on.heightCm))) delete l.onPole;
    for (const key of ['unitId', 'circuit']) if (!isText(l[key])) delete l[key];
  }
  if (it.camera?.twoShot && !(listOf(it.camera.twoShot, isText) && it.camera.twoShot.length === 2)) it.camera = { ...it.camera, twoShot: undefined };
  return properProduct(it);
}

const text = (v: unknown, or = '') => (isText(v) ? (v as string) : or);
/** A look's lights pass the same check as the lights on the plan. */
function tidyLook(l: Look): Look {
  const lights = Object.entries(l.lights).map(([id, light]) => [id, { ...tidyItem({ id, kind: 'light', pos: { x: 0, y: 0 }, rotationDeg: 0, light } as Item)?.light, ...(light.hidden === true ? { hidden: true } : {}) }]);
  return { id: l.id, name: text(l.name, 'Look'), lights: Object.fromEntries(lights), haze: num(l.haze) ? Math.min(1, Math.max(0, l.haze)) : undefined, sun: isObject(l.sun) ? (l.sun as unknown as Look['sun']) : undefined };
}
function tidyShot(x: SceneShot): SceneShot {
  const camera = tidyItem({ id: x.id, kind: 'camera', pos: x.pos, rotationDeg: 0, camera: x.camera })?.camera ?? {};
  const maybe = (v: unknown) => (isText(v) ? (v as string) : undefined);
  return { ...x, camera, name: text(x.name), framing: text(x.framing), note: maybe(x.note), stillId: maybe(x.stillId), cameraLabel: maybe(x.cameraLabel), catalogId: maybe(x.catalogId) };
}
const soundTrace = (t: unknown): boolean =>
  isObject(t) && isText(t.imageId) && isPoint(t.pos) && num(t.widthCm) && t.widthCm > 0 && num(t.ratio) && t.ratio > 0 && num(t.rotationDeg) && num(t.opacity);

/**
 * Reads a project file. The project gets a fresh id (`newId`) so opening a file never
 * overwrites a project already on this device.
 */
export function parseProjectFile(text: string, newId: string): OpenResult {
  let data: Partial<ProjectFile>;
  try {
    data = JSON.parse(text) as Partial<ProjectFile>;
  } catch {
    return { ok: false, error: "This file isn't a floor plan project." };
  }
  if (data?.app !== 'lighting-floor-plan-designer' || !data.project) return { ok: false, error: "This file isn't a floor plan project." };
  if (typeof data.version !== 'number' || data.version > 1) return { ok: false, error: 'This project was saved by a newer version of the app.' };
  const p = data.project;
  if (!Array.isArray(p.scenes) || p.scenes.length === 0 || !Array.isArray(p.actors)) return { ok: false, error: 'This project file is damaged.' };
  for (const s of p.scenes) if (!s || typeof s !== 'object' || !Array.isArray(s.items) || !Array.isArray(s.setItems)) return { ok: false, error: 'This project file is damaged.' };
  // Files can come from anyone: keep what's sound and leave out what would break the plan.
  let dropped = 0;
  const keep = (list: Item[]) => {
    const ok = list
      .filter(soundItem)
      .map((i) => tidyItem({ ...i, rotationDeg: i.rotationDeg ?? 0 }))
      .filter((i): i is Item => !!i);
    dropped += list.length - ok.length;
    return ok;
  };
  const ids = new Set<string>();
  const scenes = p.scenes.map((s, k) => {
    const id = isText(s.id) && !ids.has(s.id) ? s.id : `${newId}-${k}`;
    ids.add(id);
    const b = s.baseline;
    const before = dropped;
    const baseline = b && Array.isArray(b.items) && Array.isArray(b.setItems) ? { items: keep(b.items), setItems: keep(b.setItems) } : undefined;
    dropped = before; // only what's missing from the plan itself is worth a word
    const groups = Array.isArray(s.groups) ? s.groups.filter((g) => isObject(g) && num(g.slot) && listOf(g.ids, isText)) : undefined;
    const looks = Array.isArray(s.looks) ? s.looks.filter((l) => isObject(l) && isText(l.id) && isObject(l.lights) && Object.values(l.lights).every(isObject)).map(tidyLook) : undefined;
    const shots = Array.isArray(s.shots) ? s.shots.filter((x) => isObject(x) && isText(x.id) && isText(x.cameraId) && isPoint(x.pos) && num(x.rotationDeg)).map(tidyShot) : undefined;
    return { ...s, looks, shots, trace: soundTrace(s.trace) ? s.trace : undefined, id, name: isText(s.name) ? s.name : `Scene ${k + 1}`, items: keep(s.items), setItems: keep(s.setItems), baseline, groups, sun: isObject(s.sun) ? s.sun : undefined, haze: num(s.haze) ? Math.min(1, Math.max(0, s.haze)) : undefined };
  });
  const actors = p.actors.filter((a) => !!a && typeof a === 'object' && typeof (a as { id?: unknown }).id === 'string').map((a) => (isText(a.name) ? a : { ...a, name: '' }));
  const gearList = data.gearList && Array.isArray(data.gearList.entries) ? data.gearList : undefined;
  // Only plain pictures: nothing that could run or point somewhere else.
  const images = Object.fromEntries(Object.entries(isObject(data.images) ? data.images : {}).filter((e): e is [string, string] => isText(e[1]) && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(e[1] as string)));
  return { ok: true, images, project: { ...p, name: isText(p.name) ? p.name : 'Untitled project', scenes, actors, id: newId }, gearList, dropped };
}
