import { getImage } from './images';
import { isUpright, usePhone } from './phone';
import { PlanSlide } from './planSlide';
import { hasPrompter } from '../catalog/generic';
import type { Trace } from '../model/trace';
import { dist, roomSize, scaleLabel, scaleSteps, units, type Units } from './units';
import Konva from 'konva';

// Phones have 3× (or more) screens: drawing the plan at 2× looks the same there and is less
// than half the pixels to fill every frame.
Konva.pixelRatio = Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);
import { Art, hasPicture, withShapes } from './Art';
import { lightColor, rgbCss } from '../model/color';
import { marksOf, moveMark } from '../model/blocking';
import { sunRgb, windowLights, type WindowLight } from '../model/sun';
import { meterReadings, type CameraSettings, type Reading } from '../model/exposure';
import { METER_CARD, meterFace, SCALE_STOPS, scaleColor } from './meterCard';
import { beamReach, lightReach, lightSource } from '../model/shadows';
import { assemblyOf, canAttach, descendantsOf, isMeter, rootOf } from '../model/attach';
import { LightLayer, type LivePatch, type ShadowLive } from './LightLayer';
import { fontsReady } from './exportImage';
import { FixtureShape, itemLocalBox, ModifierShapes, RigShape, modifierFront, turnedCorners } from './fixtureShapes';
import { arrowLabel, arrowPoints, NOTE_PAD_CM, noteColor } from '../model/notes';
import { scaleItem } from '../model/scale';
import { beamAlpha, beamDegOf } from './beams';
import type { KonvaEventObject } from 'konva/lib/Node';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Arc, Arrow, Circle, Ellipse, Group, Image as Picture, Layer, Line, Rect, Shape, Stage, Text, Transformer, Wedge } from 'react-konva';
import { FABRIC_FILL, fabricById } from '../library/fabrics';
import { isOpening, libraryItem } from '../library/items';
import { itemFixture, itemLook, standById } from '../model/gear';
import { frameAimDeg } from '../model/framing';
import { ARM_CM, armOf, dollyOf, dragToDolly, isCraneDolly } from '../model/dolly';
import { dragToPole } from '../model/goalPost';
import { backdropOf, BAR_PAST_CM, barStands, isBackdrop } from '../model/backdrops';
import { isRug, rugOf } from '../model/rugs';
import { RugShape } from './RugShape';
import { backSeat, dragToProp, facePos, isLying, movedOver, WHEEL, wheelAt } from '../model/poses';
import { gripStands } from '../model/stands';
import { ARM_BESIDE_CM, ARM_OUT_CM, flagCloth, flagName, flagPin, FLOPPY_LEAN_DEG } from '../model/blacks';
import { armTo, rigOf, standPos, swingStand } from '../model/rig';
import { aimAt, normDeg, rotate } from '../model/geometry';
import { DEFAULT_LENS_MM, horizontalFovDeg } from '../model/lens';
import { followsActorId, inMode, modeOf, poseOf, sceneItems, twoShotTargets, type Category, type EditMode, type SceneDoc } from '../model/project';
import type { Actor, Item, Pose, Vec2 } from '../model/types';
import {
  clampHit,
  DEFAULT_WALL_CM,
  nearestWall,
  onWallCorner,
  openWallEnd,
  placeInSegment,
  seatOpening,
  snapWallPoint,
  toLocal,
  wallPoints,
  wallSegments,
} from '../model/walls';
import type { SceneAction } from './doc';
import { greyOf, mutedColors, tonedColors, type CanvasColors } from './theme';

Konva.hitOnDragEnabled = true; // lets a second finger start a pinch while dragging

/** Stage transform: screen = world * scale + (x, y). Scale is pixels per cm. */
export interface View {
  x: number;
  y: number;
  scale: number;
}

/** W = move items, R = drag an item to rotate it. */
export type Tool = 'move' | 'rotate';

export const MIN_SCALE = 0.05;
export const MAX_SCALE = 8;
/** Grid squares: 50 cm, or a foot. */
const gridCm = () => (units() === 'imperial' ? 30.48 : 50);
/** People are drawn 1.5× their base symbol so they read clearly next to lights and gear. */
const PERSON_SCALE = 1.5;
/** Actors and crew on the plan: 15% bigger again than the people in a video village. */
const ACTOR_SCALE = PERSON_SCALE * 1.15;
const CAMERA_CONE_CM = 660;
/** For comparing lights by what they look like: the arm and stand are drawn apart from them. */
const noRig = (key: string, value: unknown) => (key === 'rig' ? undefined : value);
/** Hold a finger this long on an item to add it to the selection. */
const LONG_PRESS_MS = 500;
/** Touch screens: every item can be picked within this many screen pixels of its centre. */
const TOUCH_PAD_PX = 28;
/** A tap this close to an item (screen pixels) picks it, even off its outline. */
const NEAR_TAP_PX = { touch: 32, mouse: 10 };
const coarsePointer = () => typeof matchMedia === 'function' && matchMedia('(any-pointer: coarse)').matches;

export const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

/** Zoom by `factor` keeping the screen point `at` fixed. */
export function zoomAt(view: View, factor: number, at: Vec2): View {
  const scale = clampScale(view.scale * factor);
  const wx = (at.x - view.x) / view.scale;
  const wy = (at.y - view.y) / view.scale;
  return { scale, x: at.x - wx * scale, y: at.y - wy * scale };
}


/** Beam angle for a light: set on the item, else the library default, else 60°. */
export { beamDegOf };

/** The webbing round a net or silk: green a single net, red a double, yellow silk. */
const BINDING = { green: '#27a546', red: '#d3302b', yellow: '#f0b41e' };

/** Text shown under an item: "L1 · LS 600d Pro" for lights, the actor's name for cast. */
export function displayLabel(item: Item, actors: readonly Actor[] = [], opts: { unit?: boolean } = {}): string {
  const actor = item.actorId ? actors.find((a) => a.id === item.actorId) : undefined;
  const fabric = fabricById(item.grip?.fabric);
  const lib = libraryItem(item.catalogId);
  // Walls, doors and windows are self-explanatory: no label unless one was typed.
  if (!item.label && (item.wall || isOpening(item.catalogId))) return '';
  if (item.kind === 'note') return ''; // notes draw their own text
  const base = itemFixture(item)?.model ?? standById(item.grip?.standId)?.model ?? flagName(item) ?? lib?.name ?? '';
  const name = actor?.name ?? item.label ?? (fabric && !flagName(item) ? `${base} · ${fabric.name}` : base);
  // Light numbers (L1, L2…) are for lists; the plan shows just the name.
  const unit = opts.unit === false ? undefined : item.light?.unitId;
  return unit ? (name ? `${unit} · ${name}` : unit) : name;
}

/** A light meter's name in lists: its label, or whose it is ("Meter · Anna"). */
export function meterName(meter: Item, all: readonly Item[], actors: readonly Actor[] = []): string {
  if (meter.label) return meter.label;
  const on = meter.attachedTo ? all.find((i) => i.id === meter.attachedTo!.to) : undefined;
  const whose = on ? displayLabel(on, actors, { unit: true }) || itemName(on) : '';
  return whose ? `Meter · ${whose}` : 'Light meter';
}

/** What an item is called when it has no label: "Room"/"Walls" for wall chains, else its library name. */
export function itemName(item: Item): string {
  if (item.wall) return item.wall.closed ? 'Room' : 'Walls';
  // An arrow by the shape it has now, not the one it was added as.
  if (libraryItem(item.catalogId)?.shape === 'note-arrow') return item.note?.arrow && item.note.arrow !== 'straight' ? `Arrow · ${arrowLabel(item.note.arrow)}` : 'Arrow';
  return itemFixture(item)?.model ?? standById(item.grip?.standId)?.model ?? flagName(item) ?? libraryItem(item.catalogId)?.name ?? item.kind;
}

/** A camera whose rotation is driven by its focus actor (when that actor is in the scene). */
export const isFocusLocked = (item: Item, all: readonly Item[]): boolean =>
  !!twoShotTargets(item, all) ||
  (!!followsActorId(item) && all.some((a) => a.actorId === followsActorId(item))) ||
  (item.kind === 'light' && !!item.light?.aimItemId && all.some((a) => a.id === item.light!.aimItemId)) ||
  (item.kind === 'camera' && !!item.camera?.focusItemId && all.some((a) => a.id === item.camera!.focusItemId));

/** Renders the plan, without selection handles: as a PNG data URL, or onto a canvas. */
export interface ExportPng {
  png: () => string | null;
  canvas: (pixelRatio: number) => HTMLCanvasElement | null;
}

interface Props {
  width: number;
  height: number;
  view: View;
  onView: (v: View) => void;
  scene: SceneDoc;
  /** The scene as saved (without mid-gesture changes): gestures measure from it. */
  savedScene?: SceneDoc;
  actors: readonly Actor[];
  dispatch: (a: SceneAction) => void;
  /** Selected item ids (one, several, or none). */
  selection: string[];
  onSelect: (id: string | null) => void;
  /** Box-select, Shift+click. */
  onSelectMany: (ids: string[]) => void;
  /** Right-click or double-click an item: open its settings. */
  onConfigure: (id: string) => void;
  /** Filled with the name tags' and meter screens' boxes on screen (px), for placing the selection bar. */
  labelBoxesRef?: MutableRefObject<{ id: string; x: number; y: number; w: number; h: number }[]>;
  /** Attaching from the selection bar: the item, where the pointer is (plan cm) and what it would attach to. */
  linkPreview?: { from: string; at: Vec2 | null; target: string | null } | null;
  /** Select mode: a tap adds an item to the selection or takes it out; a drag on empty space boxes more in. */
  pickMode?: boolean;
  /** Alt + drag of several selected items: copies moved by `delta`. */
  onDuplicateMany: (ids: string[], delta: Vec2) => void;
  colors: CanvasColors;
  /** Show the 50 cm grid (hidden it gives a clean plan; it is also left out of exports then). */
  showGrid: boolean;
  /** Metric or feet: what sizes and the grid are drawn in. */
  units: Units;
  /** Draw shadows cast by the lights. */
  showShadows: boolean;
  /** Light meter readings under each person (camera settings), or off. */
  meter: CameraSettings | null;
  /** Per category: hidden from the plan, or locked (can't be picked or moved). */
  layers?: Partial<Record<Category, LayerState>>;
  showBeams?: boolean;
  mode: EditMode;
  tool: Tool;
  exportRef: MutableRefObject<ExportPng | null>;
  /** Phones: moves the plan with a finger without drawing it each time. */
  slideRef?: MutableRefObject<PlanSlide | null>;
  /** Draw walls tool: corners clicked so far, and callbacks to add a corner or finish. */
  wallTool: boolean;
  wallDraft: Vec2[];
  onWallDraft: (points: Vec2[], extend?: WallExtend) => void;
  onWallFinish: (closed: boolean) => void;
  /** Right-click with nothing being drawn: leave the tool. */
  onWallExit: () => void;
  /** The open wall the draft continues, if it started on one of its ends. */
  wallExtend: WallExtend | null;
  /** Click on a wall (not a corner) with the tool: add a corner there. */
  onWallInsert: (wallId: string, seg: number, offsetCm: number) => void;
  /** Snapping while drawing walls (Ctrl / Cmd held turns it off for the moment). */
  wallSnap: boolean;
  /** Alt + drag: leave the item where it was and add a copy where it was dropped. */
  onDuplicate: (item: Item, patch: Partial<Item>) => void;
  /** Drawing on the plan (pen, finger, tablet or mouse): the pen's colour and width on screen. */
  drawPen?: { color: string; px: number } | null;
  /** A finished stroke, in plan cm, and its width in cm. */
  onDrawStroke?: (points: Vec2[], strokeCm: number) => void;
  /** Groups (Ctrl + number): each group's members in the scene and its colour, biggest first.
   * Pressing a member picks the biggest group it's in; members are outlined in their groups' colours. */
  groups?: { ids: string[]; color: string }[];
  /** Mid-gesture changes (positions, turns, sizes) for the rest of the app to show live; null when done. */
  onLive?: (live: ReadonlyMap<string, Partial<Item>> | null) => void;
  /** Scale tool: the drawing showing a corner handle, and the factor it was scaled by. */
  scaleId?: string | null;
  onScale?: (id: string, k: number) => void;
}

export type LayerState = { hidden?: boolean; locked?: boolean };

export type WallExtend = { wallId: string; atStart: boolean };

interface RotateSession {
  id: string;
  /** What the pointer turns around: the group's root, or the item a light meter hangs on. */
  center: Vec2;
  startAngle: number;
  /** Turn so far, degrees (snapped). */
  delta: number;
  /** Everything turning: where it started and the point it swings around. */
  members: { item: Item; pivot: Vec2 }[];
}

export function PlanCanvas(p: Props) {
  const { width, height, view, onView, scene, actors, dispatch, selection, onSelect, colors, showGrid, mode, tool } = p;
  const selected = selection.length === 1 ? selection[0]! : null;
  const multi = selection.length > 1;
  const coarse = useMemo(coarsePointer, []);
  /** A press in select mode on an item already selected: a tap (no drag) takes it out. */
  const pickRemove = useRef<string | null>(null);
  const phone = usePhone();
  const stageRef = useRef<Konva.Stage>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const pinch = useRef<{ dist: number; center: Vec2 } | null>(null);
  /** What the mouse is over (outlined faintly). */
  const [hoverId, setHoverId] = useState<string | null>(null);
  /** The pressed item was already the only one picked (a second click goes to what's under it). */
  const wasOnly = useRef<string | null>(null);
  /**
   * Clicking an item that's already picked picks the next one stacked under the pointer (a
   * light on a stand over a person, a prop on a table…), round and round.
   */
  const cycleFrom = (item: Item) => {
    const was = wasOnly.current;
    wasOnly.current = null;
    // Only with the Move tool: with Rotate, a press on the picked item is the start of a turn.
    if (was !== item.id || p.pickMode || tool !== 'move') return;
    const stage = stageRef.current;
    const pt = stage?.getPointerPosition();
    if (!stage || !pt) return;
    const order = [...visible].sort((a, b) => drawLayer(b) - drawLayer(a)).filter((i) => inMode(i, mode) && !layer(i)?.locked);
    const under = new Set<string>();
    for (const sh of stage.getAllIntersections(pt)) {
      const g = sh.findAncestor((n: Konva.Node) => order.some((i) => i.id === n.id()), true);
      if (g) under.add(g.id());
    }
    const stack = order.filter((i) => under.has(i.id));
    if (stack.length < 2) return;
    const k = stack.findIndex((i) => i.id === item.id);
    p.onSelect(stack[(k + 1) % stack.length]!.id);
  };
  /** Drawing on the plan: the stroke being drawn, its live line, and the pointers down. */
  const stroke = useRef<Vec2[] | null>(null);
  const strokeLine = useRef<Konva.Line>(null);
  const pens = useRef(new Set<number>());
  /** Scaling a drawing: the drawing as it was when the handle was grabbed. */
  const scaleFrom = useRef<{ item: Item; start: number } | null>(null);
  const rot = useRef<RotateSession | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  /** Alt + drag: the originals, drawn in place while their copy is being dragged. */
  const [ghosts, setGhosts] = useState<Item[]>([]);
  const ghostOf = (i: Item): Item => ({ ...i, id: `${i.id}~original` });
  const all = useMemo(() => sceneItems(scene), [scene]);
  /** An item as saved, before the gesture under way changed it live. */
  const savedById = useMemo(() => new Map(sceneItems(p.savedScene ?? scene).map((i) => [i.id, i])), [p.savedScene, scene]);
  const saved = (i: Item): Item => savedById.get(i.id) ?? i;
  /** Everything that's there (lights it, casts shadows), shown or not. */
  const lit = useMemo(() => all.filter((i) => !i.hidden), [scene]);
  // Moving only a light's stand changes nothing about the light: then it isn't worked out again.
  const litBefore = useRef<Item[]>([]);
  const lightsFrom = useMemo(() => {
    const now = lit;
    const was = litBefore.current;
    if (now.length !== was.length || !now.every((i, k) => i === was[k] || (i.kind === 'light' && !!i.light?.rig && JSON.stringify(i, noRig) === JSON.stringify(was[k], noRig)))) litBefore.current = now;
    return litBefore.current;
  }, [lit]);
  const layer = (i: Item) => p.layers?.[modeOf(i)];
  /** What's drawn: hidden layers are left out. */
  const visible = lit.filter((i) => !layer(i)?.hidden);
  const walls = all.filter((i) => i.wall);
  const [hover, setHover] = useState<Vec2 | null>(null);
  /** What a click would do on an existing wall, shown next to the pointer. */
  const [hoverHint, setHoverHint] = useState<string | null>(null);
  /** Wall segment a new corner would split (its two lengths are shown live). */
  const [hoverSplit, setHoverSplit] = useState<[Vec2, Vec2] | null>(null);
  /** Door or window being moved or resized: its wall segment, centre and width. */
  const [openingGuide, setOpeningGuide] = useState<{ seg: [Vec2, Vec2]; center: Vec2; w: number } | null>(null);
  const guideFor = (hit: { wallId: string; seg: number }, center: Vec2, w: number) => {
    const wall = walls.find((x) => x.id === hit.wallId);
    const seg = wall && wallSegments(wall)[hit.seg];
    setOpeningGuide(seg ? { seg, center, w } : null);
  };
  const snapRadius = 14 / view.scale;

  const node = (id: string) => stageRef.current?.findOne((n: Konva.Node) => n.id() === id);

  useEffect(() => {
    // Move tool: box around the selection. Rotate tool: a ring instead (drawn below).
    const tr = trRef.current;
    if (!tr) return;
    // Selected items get a tight outline (SelectOutline); the transformer is only kept for the
    // side handles that resize a door or window.
    const sel = all.find((i) => i.id === selected);
    // Doors and windows resize along the wall from their side handles.
    const resizable = !!sel && tool === 'move' && isOpening(sel.catalogId) && !sel.locked;
    tr.resizeEnabled(resizable);
    tr.enabledAnchors(resizable ? ['middle-left', 'middle-right'] : []);
    tr.nodes(resizable ? [node(sel.id)].filter((n): n is Konva.Node => !!n) : []);
    tr.getLayer()?.batchDraw();
  }, [selection, scene, tool]);

  // On a tool or mode change, the item under the pointer shows the new tool's cursor straight away.
  useEffect(() => {
    const el = stageRef.current?.container();
    if (el) el.style.cursor = hoverId && hoverCursor(hoverId) ? hoverCursor(hoverId) : '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool, mode]);

  /** The cursor over an item for the current tool ('' when it can't be moved or turned). */
  const hoverCursor = (id: string): string => {
    const item = all.find((i) => i.id === id);
    if (!item || item.locked || !inMode(item, mode) || layer(item)?.locked) return '';
    return tool === 'move' ? 'move' : tool === 'rotate' ? ROTATE_CURSOR : '';
  };

  const setCursor = (c: string) => {
    const el = stageRef.current?.container();
    if (el && !rot.current && !space.current) el.style.cursor = c;
  };

  // ---- Panning: middle mouse button, or hold Space and drag (anywhere, items stay put) ----
  const space = useRef(false);
  const pan = useRef<{ x: number; y: number; view: View } | null>(null);
  const live = useRef({ view, onView });
  live.current = { view, onView };

  useEffect(() => {
    const el = stageRef.current?.container();
    if (!el) return;
    const typing = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.('input, textarea, select');
    const setSpace = (on: boolean) => {
      space.current = on;
      if (!pan.current) el.style.cursor = on ? 'grab' : '';
    };
    const keyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || typing(e.target)) return;
      e.preventDefault(); // no page scroll, no "click" on a focused button
      if (!e.repeat) setSpace(true);
    };
    const keyUp = (e: KeyboardEvent) => e.code === 'Space' && setSpace(false);
    const blur = () => setSpace(false);
    const wantsPan = (e: MouseEvent) => e.button === 1 || (e.button === 0 && space.current);
    // Capture phase on the container runs before Konva, so a pan never selects or drags an item.
    const pointerDown = (e: PointerEvent) => {
      if (!wantsPan(e)) return;
      e.preventDefault();
      e.stopPropagation();
      pan.current = { x: e.clientX, y: e.clientY, view: live.current.view };
      el.style.cursor = 'grabbing';
    };
    const swallow = (e: MouseEvent) => {
      if (!wantsPan(e)) return;
      e.preventDefault(); // middle button: no browser autoscroll / paste
      e.stopPropagation();
    };
    const move = (e: PointerEvent) => {
      const s = pan.current;
      if (s) live.current.onView({ ...s.view, x: s.view.x + e.clientX - s.x, y: s.view.y + e.clientY - s.y });
    };
    const up = (e: PointerEvent) => {
      if (!pan.current) return;
      move(e); // land exactly where the pointer was released
      pan.current = null;
      el.style.cursor = space.current ? 'grab' : '';
    };
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', blur);
    el.addEventListener('pointerdown', pointerDown, true);
    el.addEventListener('mousedown', swallow, true);
    el.addEventListener('auxclick', swallow, true);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', blur);
      el.removeEventListener('pointerdown', pointerDown, true);
      el.removeEventListener('mousedown', swallow, true);
      el.removeEventListener('auxclick', swallow, true);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, []);

  useEffect(() => {
    const bare = <T,>(draw: (stage: Konva.Stage) => T): T | null => {
      const stage = stageRef.current;
      const tr = trRef.current;
      if (!stage) return null;
      const nodes = tr?.nodes() ?? [];
      tr?.nodes([]);
      const uiOnly = stage.find('.ui-only');
      uiOnly.forEach((n) => n.hide());
      const corner = stage.findOne('.plan-corner');
      const raised = corner?.offsetY() ?? 0;
      corner?.offsetY(0);
      const out = withShapes(() => draw(stage));
      corner?.offsetY(raised);
      uiOnly.forEach((n) => n.show());
      tr?.nodes(nodes);
      return out;
    };
    p.exportRef.current = {
      png: () => bare((stage) => stage.toDataURL({ pixelRatio: 2, mimeType: 'image/png' })),
      canvas: (pixelRatio) => bare((stage) => stage.toCanvas({ pixelRatio })),
    };
  });

  /** Live positions and turns for the shadow layer while things move. */
  const shadowLive = useRef<ShadowLive | null>(null);
  // Beams and shadows both follow live moves.
  const liveShadow = (id: string | null, patch?: LivePatch) => {
    // The live scene brings the light along already (but not for a copy being dragged off).
    if (id && gestureOn.current && p.onLive && !altCopy.current) return;
    shadowLive.current?.(id, patch);
  };

  /** While an item is dragged, keep its beam and any cameras watching it in step. */
  /** Where things being dragged are right now (so followers aim at, and from, live positions). */
  const livePos = useRef(new Map<string, Vec2>());
  /** Live changes, handed up once per frame so the whole app (and this plan) redraws from them. */
  const liveEdits = useRef(new Map<string, Partial<Item>>());
  const liveFrame = useRef(0);
  /** A drag, turn or scale is under way (live changes are only reported then). */
  const gestureOn = useRef(false);
  const reportLive = (id: string, patch: Partial<Item>) => {
    if (!p.onLive || !gestureOn.current) return;
    liveEdits.current.set(id, { ...liveEdits.current.get(id), ...patch });
    if (!liveFrame.current)
      liveFrame.current = requestAnimationFrame(() => {
        liveFrame.current = 0;
        p.onLive?.(new Map(liveEdits.current));
      });
  };
  /** The gesture is over: the saved scene takes over from the live one. */
  const endLive = () => {
    gestureOn.current = false;
    cancelAnimationFrame(liveFrame.current);
    liveFrame.current = 0;
    if (liveEdits.current.size) p.onLive?.(null);
    liveEdits.current.clear();
  };
  const follow = (moved: Item, pos: Vec2) => {
    livePos.current.set(moved.id, pos);
    if (!altCopy.current) reportLive(moved.id, { pos });
    const at = (i: Item) => facePos(i, livePos.current.get(i.id) ?? i.pos);
    node(`${moved.id}-beam`)?.position(pos);
    // A light dragged by itself: its arm is redrawn with the stand where it was.
    if (rigWhole.current || groupDrag.current.length || rot.current) node(`${moved.id}-rig`)?.position(pos);
    liveShadow(moved.id, { pos });
    // The name stays under the item while it moves.
    const lay = labelShift.current.get(moved.id);
    const lt = labelTop(moved, pos, lay?.w, lay?.h);
    node(`${moved.id}-label`)?.position({ x: lt.x - 200, y: lt.y + (labelShift.current.get(moved.id)?.shift ?? 0) });
    const turn = (id: string, deg: number) => {
      node(id)?.rotation(deg);
      node(`${id}-beam`)?.rotation(deg);
      liveShadow(id, { rot: deg });
    };
    /** What an item keeps facing: a person, or a thing (a light's "point at", a camera's object). */
    const targetOf = (f: Item): Item | undefined => {
      const who = followsActorId(f);
      if (who) return all.find((a) => a.actorId === who);
      const thing = f.kind === 'light' ? f.light?.aimItemId : f.kind === 'camera' ? f.camera?.focusItemId : undefined;
      return thing ? all.find((a) => a.id === thing && a.id !== f.id) : undefined;
    };
    const midOf = (f: Item) => {
      const ids = f.camera?.twoShot;
      if (!ids || !twoShotTargets(f, all)) return null;
      const [a, b] = ids.map((id) => all.find((x) => x.actorId === id)!);
      return { x: (at(a!).x + at(b!).x) / 2, y: (at(a!).y + at(b!).y) / 2 };
    };
    const aimed = (f: Item, t: Item) => (f.kind === 'camera' && f.camera?.focusActorId ? frameAimDeg(f, t, all, (i) => livePos.current.get(i.id) ?? i.pos) : aimAt(at(f), at(t)));
    // Everything that faces the moved item (or a two shot it's in) turns as it goes…
    for (const f of all) {
      if (f.id === moved.id) continue;
      const mid = midOf(f);
      if (mid && moved.actorId && f.camera?.twoShot?.includes(moved.actorId)) turn(f.id, aimAt(at(f), mid));
      else {
        // A camera also minds which way its person looks, so it turns when who they look at moves.
        const t = targetOf(f);
        if (t && (t.id === moved.id || (f.kind === 'camera' && targetOf(t)?.id === moved.id))) turn(f.id, aimed(f, t));
      }
    }
    // …and the moved item turns to what it faces.
    const mid = midOf(moved);
    const target = targetOf(moved);
    if (mid) turn(moved.id, aimAt(pos, mid));
    else if (target) turn(moved.id, aimed(moved, target));
  };

  /**
   * Where an item's tag goes (centre x, top y): under it, except a light meter held by someone,
   * whose reading sits on the far side of the meter so it never covers the person.
   */
  const labelTop = (item: Item, pos: Vec2 = item.pos, w = labelSize * 9, h = labelSize * 1.3): Vec2 => {
    const holder = isMeter(item) && item.attachedTo ? all.find((i) => i.id === item.attachedTo!.to) : undefined;
    if (!holder) return { x: pos.x, y: pos.y + labelOffset(item) };
    const dx = pos.x - holder.pos.x;
    const dy = pos.y - holder.pos.y;
    const len = Math.hypot(dx, dy) || 1;
    const u = { x: dx / len, y: dy / len };
    // Just clear of the meter, whichever side it's on (the tag is wider than it is tall).
    const reach = 10 + Math.abs(u.y) * (h / 2) + Math.abs(u.x) * (w / 2);
    return { x: pos.x + u.x * reach, y: pos.y + u.y * reach - h / 2 };
  };

  /** Where each name tag was nudged to (so it keeps its place while its item is dragged). */
  // Name tags are measured in their own font: measure and draw them again once it has loaded.
  const [, setFonts] = useState(false);
  useEffect(() => {
    let alive = true;
    void fontsReady().then(() => {
      if (!alive) return;
      setFonts(true);
      for (const t of stageRef.current?.find<Konva.Text>('Text') ?? []) t._setTextData();
      stageRef.current?.batchDraw();
    });
    return () => {
      alive = false;
    };
  }, []);
  const labelShift = useRef(new Map<string, { shift: number; w: number; h: number }>());

  /** Pending long-press (touch): where the finger went down. */
  const longPress = useRef<{ timer: number; x: number; y: number } | null>(null);
  const cancelLongPress = () => {
    if (longPress.current) window.clearTimeout(longPress.current.timer);
    longPress.current = null;
  };
  useEffect(() => {
    // Any real finger movement turns a long-press into a drag (or a pan).
    const move = (e: TouchEvent) => {
      const lp = longPress.current;
      const t = e.touches[0];
      if (lp && (!t || e.touches.length > 1 || Math.hypot(t.clientX - lp.x, t.clientY - lp.y) > 5)) cancelLongPress();
    };
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', cancelLongPress);
    window.addEventListener('touchcancel', cancelLongPress);
    return () => {
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', cancelLongPress);
      window.removeEventListener('touchcancel', cancelLongPress);
    };
  }, []);

  /** Item being Alt + dragged (copied on drop). */
  const altCopy = useRef<string | null>(null);
  /** Other selected items moving with the dragged one, and where they started. */
  const groupDrag = useRef<{ id: string; item: Item }[]>([]);
  /** The light being dragged is held by its arm: its stand comes along. */
  const rigWhole = useRef(false);
  /** The pole the light being dragged hangs on now, and whether it touched one in this drag. */
  /** The dolly a dragged camera is on right now, and whether one had anything to do with it. */
  const dollyNow = useRef<Item['attachedTo']>(undefined);
  const dollySeen = useRef(false);
  const poleNow = useRef<NonNullable<Item['light']>['onPole']>(undefined);
  const poleSeen = useRef(false);
  /** The same for someone being dragged, and the prop they're on (with how they're turned on it). */
  const onNow = useRef<Pick<Item, 'onProp' | 'pose' | 'rotationDeg'> | null>(null);
  const onSeen = useRef(false);
  /** Others who have moved over on the back seat for the person being dragged. */
  const overNow = useRef(new Set<string>());
  /** Selected items that move with `item` (doors and windows follow their walls instead). */
  const groupOf = (item: Item) => {
    // The selection (when the item is part of it), and everything attached to any of them.
    const base = multi && selection.includes(item.id) && !isOpening(item.catalogId) ? all.filter((o) => selection.includes(o.id) && (!o.locked || o.id === item.id) && !isOpening(o.catalogId)) : [item];
    const ids = new Set<string>();
    for (const b of base) for (const m of assemblyOf(b, all)) if (!isOpening(m.catalogId)) ids.add(m.id);
    ids.delete(item.id);
    return all.filter((o) => ids.has(o.id));
  };
  const moveGroup = (delta: Vec2) => {
    for (const { item: o } of groupDrag.current) {
      const at = { x: o.pos.x + delta.x, y: o.pos.y + delta.y };
      node(o.id)?.position(at);
      if (o.wall) liveOpenings({ ...o, pos: at });
      follow(o, at);
    }
  };

  // ---- Box select: drag on empty space (mouse) selects the active category's items ----
  const [box, setBox] = useState<{ x0: number; y0: number; x1: number; y1: number; add: boolean; touch?: boolean } | null>(null);
  /** Phones: one finger on empty space moves the plan. Where it went down and the view then; `on` once it's more than a tap. */
  const fingerPan = useRef<{ x: number; y: number; view: View; on: boolean } | null>(null);
  /** The finger that was just down moved the plan: letting go isn't a tap. */
  const panned = useRef(false);
  const boxRef = useRef(box);
  boxRef.current = box;
  const slide = useRef<PlanSlide | null>(null);
  const cornerTold = useRef<((v: View | null) => void) | null>(null);
  const penOn = useRef(false);
  // (Kept, so the light under them isn't drawn again for nothing.)
  const canvasShape = useMemo(() => <Shape sceneFunc={(ctx) => ground(ctx, colors.canvas)} />, [colors]);
  const grid = useMemo(() => <Shape sceneFunc={(ctx) => drawGrid(ctx, view.scale, colors)} />, [view.scale, colors, p.units]);
  penOn.current = !!p.drawPen;
  useLayoutEffect(() => slide.current?.given(view), [view]);
  // Phones: fingers that move the plan are followed here, ahead of Konva (which would look up what
  // is under them each time), and move the picture (see planSlide.ts).
  useEffect(() => {
    const stage = stageRef.current;
    if (!phone || !stage) return;
    const el = stage.container();
    const s = new PlanSlide(
      stage,
      stage.getLayers().filter((l) => !l.hasName('stays')),
      (v) => live.current.onView(v),
      (v) => cornerTold.current?.(v),
      () => Konva.isDragging() || !!rot.current,
    );
    slide.current = s;
    if (p.slideRef) p.slideRef.current = s;
    /** Caught while it was still moving: that finger picks nothing. */
    let caught = false;
    let two: { dist: number; center: Vec2 } | null = null;
    const now = () => s.live ?? live.current.view;
    const spot = (t: Touch): Vec2 => {
      const r = el.getBoundingClientRect();
      return { x: t.clientX - r.left, y: t.clientY - r.top };
    };
    const mine = (e: Event) => {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
    };
    const pressed = (e: PointerEvent) => {
      // Drawing goes by where the plan is, so it's drawn there first.
      // The same for a tap once it has come to rest.
      if (e.pointerType === 'touch' && e.isPrimary && s.live && (penOn.current || !s.coasting)) s.settle();
    };
    const start = (e: TouchEvent) => {
      s.touched = true;
      if (e.touches.length !== 1) return;
      caught = false;
      if (!s.live || penOn.current) return;
      caught = true;
      s.hold();
      fingerPan.current = { ...spot(e.touches[0]!), view: s.live, on: true };
      mine(e);
    };
    const move = (e: TouchEvent) => {
      if (rot.current || Konva.isDragging()) return;
      const [t1, t2] = [e.touches[0], e.touches[1]];
      if (t1 && t2) {
        const [a, b] = [spot(t1), spot(t2)];
        const next = { dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
        if (!two) {
          fingerPan.current = null;
          panned.current = true;
          cancelLongPress();
          setBox(null);
          s.hold();
        } else {
          const z = zoomAt(now(), next.dist / two.dist, two.center);
          s.to({ ...z, x: z.x + next.center.x - two.center.x, y: z.y + next.center.y - two.center.y }, e.timeStamp);
        }
        two = next;
        return mine(e);
      }
      const from = fingerPan.current;
      if (!from || !t1) return;
      const at = spot(t1);
      if (!from.on) {
        if (Math.hypot(at.x - from.x, at.y - from.y) < 6) return;
        // From here on (not from where it went down, or it would jump).
        fingerPan.current = { ...at, view: now(), on: true };
        panned.current = true;
        setBox(null); // not a tap: what's selected stays
        s.hold();
      } else s.to({ ...from.view, x: from.view.x + at.x - from.x, y: from.view.y + at.y - from.y }, e.timeStamp);
      mine(e);
    };
    const moved = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && (two || fingerPan.current?.on)) e.stopPropagation();
    };
    const end = (e: TouchEvent) => {
      if (caught) mine(e);
      const left = e.touches[0];
      s.touched = !!left;
      if (two && left && e.touches.length === 1 && !penOn.current) {
        // One of two fingers was lifted: the other carries on moving the plan.
        s.hold();
        fingerPan.current = { ...spot(left), view: now(), on: true };
        two = null;
      } else if (!left || two) {
        if (two || fingerPan.current?.on) s.release(!two && e.type === 'touchend', e.timeStamp);
        two = null;
        fingerPan.current = null;
      }
    };
    el.addEventListener('pointerdown', pressed, true);
    el.addEventListener('pointermove', moved, true);
    el.addEventListener('touchstart', start, { capture: true, passive: false });
    el.addEventListener('touchmove', move, { capture: true, passive: false });
    el.addEventListener('touchend', end, { capture: true, passive: false });
    el.addEventListener('touchcancel', end, { capture: true, passive: false });
    return () => {
      el.removeEventListener('pointerdown', pressed, true);
      el.removeEventListener('pointermove', moved, true);
      el.removeEventListener('touchstart', start, true);
      el.removeEventListener('touchmove', move, true);
      el.removeEventListener('touchend', end, true);
      el.removeEventListener('touchcancel', end, true);
      s.destroy();
      slide.current = null;
      if (p.slideRef) p.slideRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone]);
  const endBox = () => {
    const b = boxRef.current;
    if (!b) return;
    setBox(null);
    const [l, r, t, btm] = [Math.min(b.x0, b.x1), Math.max(b.x0, b.x1), Math.min(b.y0, b.y1), Math.max(b.y0, b.y1)];
    const stage = stageRef.current!;
    const toScreen = (q: Vec2) => stage.getAbsoluteTransform().point(q);
    /** An item's footprint on screen, as a circle (its outline drawing can reach much further, e.g. a camera's view lines). */
    const footprint = (i: Item) => {
      const look = itemLook(i);
      return { c: toScreen(i.pos), r: (Math.max(20, Math.min(look.w, look.d)) / 2) * view.scale };
    };
    const pickable = visible.filter((i) => inMode(i, mode) && !layer(i)?.locked);
    if (r - l < 6 && btm - t < 6) {
      // A tap on empty space: pick the nearest item close by (fingers are bigger than icons).
      const tol = b.touch ? NEAR_TAP_PX.touch : NEAR_TAP_PX.mouse;
      let best: { id: string; d: number; layer: number } | null = null;
      for (const i of pickable) {
        if (i.wall) continue;
        const f = footprint(i);
        const d = Math.max(0, Math.hypot(f.c.x - b.x0, f.c.y - b.y0) - f.r);
        // Nearest; at the same distance (a camera on a dolly), the one drawn on top.
        if (d <= tol && (!best || d < best.d - 1 || (d <= best.d + 1 && drawLayer(i) > best.layer))) best = { id: i.id, d, layer: drawLayer(i) };
      }
      const id = best?.id;
      if (id && p.pickMode) p.onSelectMany(selection.includes(id) ? selection.filter((x) => x !== id) : [...selection, id]);
      else if (id) onSelect(id);
      else if (!b.add) onSelect(null);
      return;
    }
    const inBox = (q: Vec2) => q.x >= l && q.x <= r && q.y >= t && q.y <= btm;
    const hits = pickable
      .filter((i) => {
        // Walls: one of their corners in the box (their bounding box would catch too much).
        if (i.wall) return wallPoints(i).some((q) => inBox(toScreen(q)));
        // Others: the box reaches their footprint.
        const f = footprint(i);
        const dx = Math.max(l - f.c.x, 0, f.c.x - r);
        const dy = Math.max(t - f.c.y, 0, f.c.y - btm);
        return Math.hypot(dx, dy) <= f.r;
      })
      .map((i) => i.id);
    p.onSelectMany(b.add ? [...new Set([...selection, ...hits])] : hits);
  };

  /** While a wall is dragged or reshaped, its doors and windows move with it. */
  const liveOpenings = (wall: Item) => {
    const segs = wallSegments(wall);
    for (const o of all) {
      const seg = o.inWall?.wallId === wall.id ? segs[o.inWall.seg] : undefined;
      if (!seg) continue;
      const at = placeInSegment(o, seg, wall.wall?.thicknessCm ?? DEFAULT_WALL_CM);
      node(o.id)?.position(at.pos);
      node(o.id)?.rotation(at.rotationDeg);
    }
  };

  const worldPointer = (): Vec2 | null => stageRef.current?.getRelativePointerPosition() ?? null;

  /**
   * What turns when `item` is turned (with the rest of the selection): each attached group
   * swings around its root; a light meter that hangs on something orbits it instead.
   */
  const rotateMembers = (item: Item, others: Item[]): { center: Vec2; members: RotateSession['members'] } => {
    const parentOf = (i: Item) => (i.attachedTo ? all.find((o) => o.id === i.attachedTo!.to) : undefined);
    const members: RotateSession['members'] = [];
    const seen = new Set<string>();
    const addGroup = (i: Item) => {
      const holder = isMeter(i) ? parentOf(i) : undefined;
      if (holder) {
        if (!seen.has(i.id)) members.push({ item: i, pivot: holder.pos });
        seen.add(i.id);
        return holder.pos;
      }
      const root = rootOf(i, all);
      for (const m of assemblyOf(root, all)) {
        if (seen.has(m.id) || m.inWall || (m.locked && m.id !== i.id)) continue;
        seen.add(m.id);
        members.push({ item: m, pivot: root.pos });
      }
      return root.pos;
    };
    const center = addGroup(item);
    for (const o of others) addGroup(o);
    return { center, members };
  };

  const startRotate = (item: Item, group: Item[] = []) => {
    gestureOn.current = true;
    const ptr = worldPointer();
    if (!ptr) return;
    const { center, members } = rotateMembers(item, group);
    rot.current = { id: item.id, center, startAngle: aimAt(center, ptr), delta: 0, members };
  };

  /** Where a turning member is now. */
  const turned = (m: RotateSession['members'][number], delta: number) => {
    const r = rotate({ x: m.item.pos.x - m.pivot.x, y: m.item.pos.y - m.pivot.y }, delta);
    // A light on an arm turns by itself, but swinging round something else takes its stand along.
    const orbits = m.item.pos.x !== m.pivot.x || m.item.pos.y !== m.pivot.y;
    const light = orbits ? swingStand(m.item, delta).light : m.item.light;
    return { pos: { x: m.pivot.x + r.x, y: m.pivot.y + r.y }, rot: m.item.rotationDeg + delta, ...(light !== m.item.light && { with: { light } }) };
  };

  const moveRotate = (shift: boolean) => {
    const r = rot.current;
    const ptr = worldPointer();
    if (!r || !ptr) return;
    // Turns freely and smoothly; within 2° of a multiple of 45° it settles on it (so straight
    // and diagonal are easy to hit). Shift: 15° steps.
    const raw = aimAt(r.center, ptr) - r.startAngle;
    if (shift) r.delta = Math.round(raw / 15) * 15;
    else {
      const end = (r.members[0]?.item.rotationDeg ?? 0) + raw;
      const near = Math.round(end / 45) * 45;
      r.delta = Math.abs(end - near) < 2 ? raw + (near - end) : Math.round(raw * 10) / 10;
    }
    for (const m of r.members) {
      const t = turned(m, r.delta);
      node(m.item.id)?.position(t.pos).rotation(t.rot);
      reportLive(m.item.id, { pos: t.pos, rotationDeg: normDeg(t.rot), ...t.with });
      if (m.item.kind === 'note') uprightArrowLabel(node(m.item.id), t.rot);
      node(`${m.item.id}-beam`)?.position(t.pos).rotation(t.rot);
      const lay = labelShift.current.get(m.item.id);
      const lt = labelTop(m.item, t.pos, lay?.w, lay?.h);
      node(`${m.item.id}-label`)?.position({ x: lt.x - 200, y: lt.y + (labelShift.current.get(m.item.id)?.shift ?? 0) });
      liveShadow(m.item.id, { pos: t.pos, rot: t.rot });
    }
    // Things facing an item that orbits turn with it as it goes.
    for (const m of r.members) {
      const t = turned(m, r.delta);
      if (t.pos.x !== m.item.pos.x || t.pos.y !== m.item.pos.y) follow(m.item, t.pos);
    }
  };

  const endRotate = () => {
    const r = rot.current;
    if (!r) return;
    rot.current = null;
    livePos.current.clear();
    endLive();
    setTimeout(() => liveShadow(null), 60);
    if (normDeg(r.delta) === 0) return;
    dispatch({
      type: 'updateMany',
      patches: r.members.map((m) => {
        const t = turned(m, r.delta);
        return { id: m.item.id, patch: { pos: t.pos, rotationDeg: normDeg(t.rot), ...t.with } };
      }),
    });
  };

  // ---- Draw walls tool ----
  const corners = (): Vec2[] => [...walls.flatMap(wallPoints), ...p.wallDraft];
  type PtrEvt = MouseEvent | TouchEvent | undefined;
  const snapOff = (e: PtrEvt) => !p.wallSnap || (!!e && 'ctrlKey' in e && (e.ctrlKey || e.metaKey));
  const snapDraft = (pt: Vec2, e: PtrEvt) =>
    snapOff(e)
      ? pt
      : snapWallPoint(pt, {
          from: p.wallDraft[p.wallDraft.length - 1],
          corners: corners(),
          radius: snapRadius,
          angle: e && 'shiftKey' in e && e.shiftKey ? 'fine' : 'auto',
          lines: walls.flatMap(wallSegments),
        }).point;
  const extended = p.wallExtend ? walls.find((w) => w.id === p.wallExtend!.wallId) : undefined;
  /** Where a click closes the shape: the first corner, or the far end of the wall being continued. */
  const closeTarget = (): Vec2 | null => {
    if (extended) {
      const pts = wallPoints(extended);
      if (pts.length + p.wallDraft.length - 1 < 3) return null;
      return p.wallExtend!.atStart ? pts[pts.length - 1]! : pts[0]!;
    }
    return p.wallDraft.length >= 3 ? p.wallDraft[0]! : null;
  };
  const closesRoom = (pt: Vec2) => {
    const t = closeTarget();
    return !!t && Math.hypot(pt.x - t.x, pt.y - t.y) <= snapRadius;
  };
  /** With nothing drawn yet: continue an open wall from its end, or add a corner to a wall. */
  const wallAction = (ptr: Vec2, e: PtrEvt) => {
    if (p.wallDraft.length || snapOff(e)) return null;
    const end = openWallEnd(ptr, walls, snapRadius);
    if (end) return { kind: 'continue' as const, end };
    if (onWallCorner(ptr, walls, snapRadius)) return null;
    const hit = nearestWall(ptr, walls, Math.max(snapRadius, DEFAULT_WALL_CM / 2));
    const seg = hit && wallSegments(walls.find((w) => w.id === hit.wallId)!)[hit.seg];
    if (!hit || !seg) return null;
    // Whole centimetres from the first corner, so the readouts are exact.
    const len = Math.hypot(seg[1].x - seg[0].x, seg[1].y - seg[0].y);
    const offsetCm = Math.min(len, Math.max(0, Math.round(hit.offsetCm)));
    const t = len ? offsetCm / len : 0;
    const point = { x: seg[0].x + (seg[1].x - seg[0].x) * t, y: seg[0].y + (seg[1].y - seg[0].y) * t };
    return { kind: 'insert' as const, hit: { ...hit, offsetCm, point }, seg };
  };
  // Konva's own dblclick fires for two quick clicks anywhere, which would end a wall while
  // clicking corners fast; a double-click here means two clicks on the same spot.
  const lastClick = useRef<{ t: number; x: number; y: number } | null>(null);
  const wallClick = (e: KonvaEventObject<MouseEvent | TouchEvent>) => {
    if ('button' in e.evt && e.evt.button === 2) {
      // Right-click ends the walls being drawn, or leaves the tool when there are none.
      lastClick.current = null;
      if (p.wallDraft.length) p.onWallFinish(false);
      else p.onWallExit();
      return;
    }
    if ('button' in e.evt && e.evt.button !== 0) return;
    const ptr = worldPointer();
    const scr = stageRef.current?.getPointerPosition();
    if (!ptr || !scr) return;
    const prev = lastClick.current;
    lastClick.current = { t: e.evt.timeStamp, x: scr.x, y: scr.y };
    if (prev && e.evt.timeStamp - prev.t < 350 && Math.hypot(scr.x - prev.x, scr.y - prev.y) < 8) {
      lastClick.current = null;
      p.onWallFinish(false);
      return;
    }
    const act = wallAction(ptr, e.evt);
    if (act?.kind === 'continue') {
      p.onWallDraft([act.end.point], { wallId: act.end.wallId, atStart: act.end.atStart });
      setHoverHint(null);
      return;
    }
    if (act?.kind === 'insert') {
      lastClick.current = null;
      p.onWallInsert(act.hit.wallId, act.hit.seg, act.hit.offsetCm);
      return;
    }
    const pt = snapDraft(ptr, e.evt);
    if (closesRoom(pt)) p.onWallFinish(true);
    else p.onWallDraft([...p.wallDraft, pt]);
  };

  const onWheel = (e: KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const pt = stageRef.current?.getPointerPosition();
    if (!pt) return;
    onView(zoomAt(view, Math.exp(-e.evt.deltaY * 0.0015), pt));
  };

  const onTouchMove = (e: KonvaEventObject<TouchEvent>) => {
    const [t1, t2] = [e.evt.touches[0], e.evt.touches[1]];
    if (rot.current && !t2) {
      e.evt.preventDefault();
      moveRotate(false);
      return;
    }
    if (!t1 || !t2) return;
    e.evt.preventDefault();
    const stage = stageRef.current!;
    if (stage.isDragging()) stage.stopDrag();
    const rect = stage.container().getBoundingClientRect();
    const a = { x: t1.clientX - rect.left, y: t1.clientY - rect.top };
    const b = { x: t2.clientX - rect.left, y: t2.clientY - rect.top };
    const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    const last = pinch.current;
    pinch.current = { dist, center };
    if (!last) return;
    const zoomed = zoomAt(view, dist / last.dist, center);
    onView({ ...zoomed, x: zoomed.x + center.x - last.center.x, y: zoomed.y + center.y - last.center.y });
  };

  // Names keep a size that can be read on a phone, however far out.
  const labelSize = phone ? Math.max(9, 10.5 / view.scale) : Math.min(28, Math.max(9, 12 / view.scale));

  const renderItem = (item: Item) => {
    const active = inMode(item, mode) && !layer(item)?.locked;
    const canRotate = tool === 'rotate' && active && !item.locked && !isFocusLocked(item, all);
    const press = (e: KonvaEventObject<MouseEvent | TouchEvent>) => {
      if (!active) return;
      e.cancelBubble = true;
      pickRemove.current = null;
      if (p.pickMode) {
        // Select mode: pressing adds the item (and drags the whole selection); a tap on one
        // already selected takes it out.
        if (selection.includes(item.id)) pickRemove.current = item.id;
        else p.onSelectMany([...selection, item.id]);
        const group = selection.includes(item.id) ? all.filter((o) => o.id !== item.id && selection.includes(o.id) && !o.locked && !isFocusLocked(o, all)) : [];
        if (canRotate) startRotate(item, group);
        return;
      }
      if ('button' in e.evt && e.evt.shiftKey) {
        // Shift + click adds the item to the selection, or takes it out.
        p.onSelectMany(selection.includes(item.id) ? selection.filter((id) => id !== item.id) : [...selection, item.id]);
        return;
      }
      wasOnly.current = selection.length === 1 && selection[0] === item.id ? item.id : null;
      // A member of a group (Ctrl + number) picks the whole group, to move or turn it as one;
      // double-click picks just the one item.
      const grp = p.groups?.find((g) => g.ids.length > 1 && g.ids.includes(item.id))?.ids;
      const asGroup = !!grp && !(multi && selection.includes(item.id));
      const sel = asGroup ? grp! : selection;
      // Pressing one of several selected items keeps them all (to move or turn them together).
      if (asGroup) p.onSelectMany(grp!);
      else if (!(multi && selection.includes(item.id))) onSelect(item.id);
      const group = sel.length > 1 && sel.includes(item.id) ? all.filter((o) => o.id !== item.id && sel.includes(o.id) && !o.locked && !isFocusLocked(o, all)) : [];
      if (canRotate) startRotate(item, group);
      // A person appears once per scene, so Alt + drag only moves them.
      altCopy.current = e.evt.altKey && !item.actorId ? item.id : null;
      // Touch: holding a finger still on an item adds it to the selection, or takes it out
      // (the touch version of Shift + click).
      // (Not with the Rotate tool: there, holding still before turning is part of the turn.)
      if ('touches' in e.evt && e.evt.touches.length === 1 && tool !== 'rotate') {
        const before = selection;
        const t = e.evt.touches[0]!;
        cancelLongPress();
        const held = () => {
          longPress.current = null;
          for (const id of [item.id, `${item.id}-rig`]) {
            node(id)?.stopDrag();
            node(id)?.position(item.pos);
          }
          p.onSelectMany(before.includes(item.id) ? before.filter((id) => id !== item.id) : [...before, item.id]);
          navigator.vibrate?.(15);
        };
        longPress.current = {
          x: t.clientX,
          y: t.clientY,
          timer: 0,
        };
        // Counted in short steps: when the device is busy drawing, the finger's moves (which cancel
        // this) get in between, so a slow drag isn't taken for holding still.
        const wait = (left: number) => {
          if (longPress.current) longPress.current.timer = window.setTimeout(() => (left > 1 ? wait(left - 1) : held()), LONG_PRESS_MS / 8);
        };
        wait(8);
      }
    };
    /** A light dragged by itself leaves its stand where it is: the arm between them follows. */
    const stretch = (pos: Vec2): Partial<Item> | null => {
      const from = saved(item);
      if (rigWhole.current || altCopy.current || groupDrag.current.length || !rigOf(from)) return null;
      return { light: { ...from.light, rig: armTo(from, standPos(from), pos) } };
    };
    /** A light dragged by itself snaps onto a goal post's pole nearby, slides along it, or comes off it; a person does the same on furniture, a camera on a dolly. */
    const magnet = (pos: Vec2): Partial<Item> | null => {
      if (item.kind === 'person') {
        if (altCopy.current || groupDrag.current.length) return null;
        const from = saved(item);
        const patch = dragToProp({ ...from, ...onNow.current }, onNow.current?.pose ?? poseOf(from, actors), pos, all.map(saved));
        onNow.current = { onProp: patch?.onProp, pose: patch?.pose ?? from.pose, rotationDeg: patch?.rotationDeg ?? onNow.current?.rotationDeg ?? from.rotationDeg };
        if (!patch?.onProp && !onSeen.current) return null;
        onSeen.current = true;
        // On the back seat of a car the others move over, and back when they leave.
        const over = patch?.onProp ? movedOver({ ...from, ...patch }, all.map(saved)) : new Map<string, Vec2>();
        for (const id of new Set([...overNow.current, ...over.keys()])) {
          const other = savedById.get(id);
          const at = over.get(id) ?? other?.pos;
          if (!other || !at || (over.has(id) && !overNow.current.has(id) && at.x === other.pos.x && at.y === other.pos.y)) continue;
          node(id)?.position(at);
          follow(other, at);
          if (over.has(id)) overNow.current.add(id);
          else overNow.current.delete(id);
        }
        return { rotationDeg: onNow.current.rotationDeg, onProp: undefined, ...patch };
      }
      if (item.kind === 'camera') {
        if (altCopy.current || groupDrag.current.length) return null;
        const patch = dragToDolly({ ...saved(item), attachedTo: dollyNow.current }, pos, all.map(saved));
        if (!patch && !dollySeen.current) return null;
        const was = dollyNow.current?.to;
        dollySeen.current = true;
        dollyNow.current = patch?.attachedTo;
        // The crane's arm swings along with it.
        for (const id of new Set([was, patch?.attachedTo?.to])) {
          const arm = id && node(`${id}-arm`);
          if (!arm) continue;
          const to = patch?.attachedTo?.to === id ? patch.attachedTo.offset : { x: 0, y: -ARM_CM };
          arm.rotation((Math.atan2(to.x, -to.y) * 180) / Math.PI);
          arm.scaleY(Math.hypot(to.x, to.y) / ARM_CM);
          arm.getLayer()?.batchDraw();
        }
        return patch ?? { attachedTo: undefined };
      }
      if (item.kind !== 'light' || rigWhole.current || altCopy.current || groupDrag.current.length) return null;
      const from = saved(item);
      const patch = dragToPole({ ...from, light: { ...from.light, onPole: poleNow.current } }, pos, all);
      poleNow.current = patch?.light?.onPole;
      // Free of any pole all along: an ordinary drag.
      return patch?.light?.onPole || from.light?.onPole || poleSeen.current ? ((poleSeen.current = true), patch ?? { light: { ...from.light, onPole: undefined } }) : null;
    };
    const dragStart = (whole = false) => {
      poleNow.current = saved(item).light?.onPole;
      poleSeen.current = false;
      const was = saved(item);
      onNow.current = was.onProp ? { onProp: was.onProp, pose: was.pose, rotationDeg: was.rotationDeg } : null;
      onSeen.current = !!was.onProp;
      overNow.current.clear();
      dollyNow.current = was.attachedTo;
      dollySeen.current = false;
      rigWhole.current = whole;
      gestureOn.current = true;
      pickRemove.current = null;
      setDragging(item.id);
      groupDrag.current = groupOf(item).map((o) => ({ id: o.id, item: o }));
      // Someone with only their own things (a light meter) can get onto furniture: those follow by themselves.
      if (item.kind === 'person' && altCopy.current !== item.id) {
        const theirs = new Set(descendantsOf(item, all).map((o) => o.id));
        if (groupDrag.current.every((g) => theirs.has(g.id))) groupDrag.current = [];
      }
      // A camera comes off its dolly by itself (the dolly carries the camera along, not the other way round).
      if (!multi && altCopy.current !== item.id && dollyOf(was, all)) groupDrag.current = [];
      if (altCopy.current === item.id) {
        // Alt + drag: the originals stay drawn where they were while the copy is dragged away.
        const moving = [item, ...groupDrag.current.map((g) => g.item)];
        const wallIds = new Set(moving.filter((m) => m.wall).map((m) => m.id));
        setGhosts([...moving, ...all.filter((o) => o.inWall && wallIds.has(o.inWall.wallId) && !moving.includes(o))]);
      }
    };
    const dragMove = (n: Konva.Node) => {
      const pos = { x: n.x(), y: n.y() };
      if (isOpening(item.catalogId)) {
        // Doors and windows snap into the nearest wall, lined up with it.
        // Doors and windows never leave the walls: they slide along the nearest one.
        const near = nearestWall(pos, walls, Infinity);
        const hit = near && clampHit(near, walls, itemLook(item).w);
        if (hit) {
          n.position(hit.point);
          node(`${item.id}-label`)?.position({ x: hit.point.x - 200, y: hit.point.y + labelOffset(item) });
          const seat = seatOpening(item, hit, itemLook(item).w);
          n.rotation(seat.rotationDeg!);
          guideFor(hit, hit.point, itemLook(item).w);
          if (!altCopy.current) reportLive(item.id, seat);
        }
        return;
      }
      if (item.wall) liveOpenings({ ...item, pos });
      const hung = magnet(pos);
      if (hung?.pos) n.position(hung.pos);
      follow(item, hung?.pos ?? pos);
      if (hung?.light?.onPole || item.kind === 'person') {
        if (hung) {
          if (hung.rotationDeg !== undefined && hung.onProp) n.rotation(hung.rotationDeg);
          reportLive(item.id, hung);
        }
      }
      else {
        const arm = stretch(pos);
        if (arm || hung) reportLive(item.id, { ...hung, ...arm });
      }
      if (groupDrag.current.length) moveGroup({ x: pos.x - saved(item).pos.x, y: pos.y - saved(item).pos.y });
    };
    const dragEnd = (n: Konva.Node) => {
      setDragging(null);
      setGhosts([]);
      livePos.current.clear();
      endLive();
      // Saved positions take over from the live ones (also when nothing was saved).
      setTimeout(() => liveShadow(null), 60);
      setOpeningGuide(null);
      const pos = { x: n.x(), y: n.y() };
      let patch: Partial<Item>;
      if (isOpening(item.catalogId)) {
        const near = nearestWall(pos, walls, Infinity);
        const hit = near && clampHit(near, walls, itemLook(item).w);
        patch = hit ? seatOpening(item, hit, itemLook(item).w) : { pos, rotationDeg: normDeg(n.rotation()) };
      } else patch = { pos };
      const arm = stretch(pos);
      const group = groupDrag.current;
      groupDrag.current = [];
      if (group.length) {
        const delta = { x: pos.x - saved(item).pos.x, y: pos.y - saved(item).pos.y };
        if (altCopy.current === item.id) {
          // Put the originals back and drop copies of the whole selection here.
          altCopy.current = null;
          n.position(saved(item).pos);
          follow(item, saved(item).pos);
          if (item.wall) liveOpenings(saved(item));
          groupDrag.current = group;
          moveGroup({ x: 0, y: 0 });
          groupDrag.current = [];
          p.onDuplicateMany([item.id, ...group.map((g) => g.id)], delta);
          return;
        }
        dispatch({
          type: 'updateMany',
          patches: [saved(item), ...group.map((g) => g.item)].map((o) => ({ id: o.id, patch: { pos: { x: o.pos.x + delta.x, y: o.pos.y + delta.y } } })),
        });
        return;
      }
      if (altCopy.current === item.id) {
        // Put the original back (with anything that followed it) and drop a copy here.
        altCopy.current = null;
        n.position(saved(item).pos);
        n.rotation(saved(item).rotationDeg);
        follow(item, saved(item).pos);
        if (item.wall) liveOpenings(saved(item));
        p.onDuplicate(item, patch);
        return;
      }
      if (isOpening(item.catalogId)) {
        dispatch({ type: 'update', id: item.id, patch });
        return;
      }
      const hung = magnet(pos);
      if (hung) {
        const to = hung.pos ?? pos;
        n.position(to);
        follow(item, to);
        dispatch({ type: 'update', id: item.id, patch: { ...hung, pos: to, ...(hung.light?.onPole ? {} : arm) } });
        return;
      }
      follow(item, pos);
      dispatch(arm ? { type: 'update', id: item.id, patch: { pos, ...arm } } : { type: 'move', id: item.id, pos });
    };
    /** The arm and stand of a light on one: drag the stand to move just that, the arm to move it all. */
    const rig = () => {
      const r = rigOf(item);
      if (!r) return null;
      const live = (rigWhole.current || groupDrag.current.length ? liveEdits.current.get(item.id)?.pos : undefined) ?? item.pos;
      const stand = { x: standPos(item).x - item.pos.x, y: standPos(item).y - item.pos.y };
      const u = { x: stand.x / r.reachCm, y: stand.y / r.reachCm };
      const canDrag = active && tool === 'move' && !item.locked;
      const taps = {
        onMouseDown: press,
        onTouchStart: press,
        onDblClick: () => active && p.onConfigure(item.id),
        onDblTap: () => active && p.onConfigure(item.id),
        onMouseEnter: () => active && !item.locked && setCursor(tool === 'move' ? 'move' : ROTATE_CURSOR),
        onMouseLeave: () => setCursor(''),
      };
      const c = tonedColors(colors, stackTone.get(item.id) ?? 0);
      const pad = coarse ? TOUCH_PAD_PX / view.scale : 0;
      /** The light with its stand at `at` (from the light), as far as the arm goes. */
      const standAt = (at: Vec2): Partial<Item> => {
        const from = saved(item);
        return { light: { ...from.light, rig: armTo(from, { x: from.pos.x + at.x, y: from.pos.y + at.y }) } };
      };
      return (
        <Group
          id={`${item.id}-rig`}
          x={live.x}
          y={live.y}
          listening={active}
          opacity={active ? 1 : 0.75}
          draggable={canDrag}
          {...taps}
          onDragStart={() => dragStart(true)}
          onDragMove={(e) => {
            node(item.id)?.position(e.target.position());
            dragMove(node(item.id)!);
          }}
          onDragEnd={(e) => {
            const n = node(item.id)!;
            dragEnd(n);
            e.target.position(n.position());
          }}
        >
          <Group listening={false}>
            <RigShape item={item} c={active ? c : mutedColors(c)} muted={!active} />
          </Group>
          <Line points={[0, 0, stand.x + u.x * r.tailCm, stand.y + u.y * r.tailCm]} stroke="#000" opacity={0} strokeWidth={6} hitStrokeWidth={Math.max(12, (coarse ? 24 : 10) / view.scale)} />
          <Group
            id={`${item.id}-stand`}
            x={stand.x}
            y={stand.y}
            draggable={canDrag}
            {...taps}
            onDragStart={(e) => {
              e.cancelBubble = true;
              gestureOn.current = true;
              cancelLongPress();
            }}
            onDragMove={(e) => {
              e.cancelBubble = true;
              const to = standAt(e.target.position());
              const at = standPos({ ...saved(item), ...to });
              e.target.position({ x: at.x - saved(item).pos.x, y: at.y - saved(item).pos.y });
              reportLive(item.id, to);
            }}
            onDragEnd={(e) => {
              e.cancelBubble = true;
              altCopy.current = null;
              endLive();
              dispatch({ type: 'update', id: item.id, patch: standAt(e.target.position()) });
            }}
          >
            <Circle radius={Math.max(30, pad)} fill="#000" opacity={0} />
            {selection.includes(item.id) && <Circle name="ui-only" radius={Math.max(14, 9 / view.scale)} stroke={colors.select} strokeWidth={2 / view.scale} listening={false} />}
          </Group>
        </Group>
      );
    };
    return (
      <Fragment key={item.id}>
      {rig()}
      <Group
        id={item.id}
        // What's under the pointer right now (the live scene can be a frame behind it).
        x={liveEdits.current.get(item.id)?.pos?.x ?? item.pos.x}
        y={liveEdits.current.get(item.id)?.pos?.y ?? item.pos.y}
        rotation={liveEdits.current.get(item.id)?.rotationDeg ?? item.rotationDeg}
        listening={active}
        opacity={active ? 1 : 0.75}
        draggable={active && tool === 'move' && !item.locked}
        onMouseDown={press}
        onTouchStart={press}
        onContextMenu={(e) => {
          e.evt.preventDefault();
          if (active) p.onConfigure(item.id);
        }}
        onClick={() => {
          if (p.pickMode && pickRemove.current === item.id) p.onSelectMany(selection.filter((id) => id !== item.id));
          pickRemove.current = null;
          cycleFrom(item);
        }}
        onTap={() => {
          if (p.pickMode && pickRemove.current === item.id) p.onSelectMany(selection.filter((id) => id !== item.id));
          pickRemove.current = null;
          cycleFrom(item);
        }}
        onDblClick={() => active && p.onConfigure(item.id)}
        onDblTap={() => active && p.onConfigure(item.id)}
        onMouseEnter={() => {
          if (!active || item.locked) return;
          setCursor(tool === 'move' ? 'move' : ROTATE_CURSOR);
          setHoverId(item.id);
        }}
        onMouseLeave={() => {
          setCursor('');
          setHoverId((h) => (h === item.id ? null : h));
        }}
        onDragStart={() => dragStart()}
        onDragMove={(e) => dragMove(e.target)}
        onDragEnd={(e) => dragEnd(e.target)}
        onTransform={(e) => {
          // Live lengths while a door or window is stretched.
          if (!item.inWall) return;
          const n = e.target;
          guideFor(item.inWall, { x: n.x(), y: n.y() }, itemLook(item).w * n.scaleX());
        }}
        onTransformEnd={(e) => {
          setOpeningGuide(null);
          // Side handles stretch the opening; store the new width and keep the scale at 1.
          const n = e.target;
          const sx = n.scaleX();
          n.scaleX(1);
          n.scaleY(1);
          const look = itemLook(item);
          const w = Math.max(30, Math.round(look.w * sx));
          const pos = { x: n.x(), y: n.y() };
          // Still in its wall: remember the new distance along it.
          const hit = item.inWall ? nearestWall(pos, walls.filter((x) => x.id === item.inWall!.wallId), Infinity) : null;
          dispatch({
            type: 'update',
            id: item.id,
            patch: hit ? seatOpening(item, hit, w) : { pos, sizeCm: { w, d: look.d } },
          });
        }}
      >
        {/* Its groups' colours round it: the biggest group outermost. */}
        {(p.groups ?? [])
          .filter((g) => g.ids.includes(item.id))
          .map((g, k, mine) => (
            <OutlineRing key={`grp${k}`} item={item} actors={actors} colors={colors} scale={view.scale} color={g.color} widthPx={(selection.includes(item.id) ? 9 : 3) + 3 * (mine.length - 1 - k)} />
          ))}
        {selection.includes(item.id) && (
          <SelectOutline item={item} actors={actors} colors={colors} scale={view.scale} color={tool === 'rotate' ? colors.rotate : colors.select} />
        )}
        {coarse && !item.wall && <Circle name="hit-pad" radius={TOUCH_PAD_PX / view.scale} fill="#000" opacity={0} />}
        {/* Easier to pick: a press up to 15% past the item's outline (and its modifiers) still counts. */}
        {!item.wall && item.catalogId !== 'generic.note.draw' && (() => {
          const b = itemLocalBox(item);
          const [w, h] = [(b.x1 - b.x0) * 1.15, (b.y1 - b.y0) * 1.15];
          return <Rect name="hit-pad" x={(b.x0 + b.x1) / 2 - w / 2} y={(b.y0 + b.y1) / 2 - h / 2} width={w} height={h} fill="#000" opacity={0} />;
        })()}
        {/* Under the pointer: a faint outline shows what a click would pick. */}
        {hoverId === item.id && !selection.includes(item.id) && active && !coarse && (
          <Group opacity={0.45} listening={false}>
            <OutlineRing item={item} actors={actors} colors={colors} scale={view.scale} color={colors.select} widthPx={3} />
          </Group>
        )}
        {hasPicture(item) ? (
          <Art item={item} actors={actors} colors={colors} muted={!active} tone={stackTone.get(item.id)} scale={view.scale} />
        ) : (
          <ItemShape item={item} actors={actors} colors={colors} muted={!active} tone={stackTone.get(item.id)} />
        )}
        {isCraneDolly(item) && <CraneArm id={`${item.id}-arm`} arm={armOf(item, all)} c={active ? colors : mutedColors(colors)} />}
      </Group>
      </Fragment>
    );
  };

  /** A person's blocking: numbered marks joined by a dashed path; marks can be dragged when they're selected. */
  const blockingPath = (item: Item) => {
    const marks = marksOf(item);
    if (marks.length < 2) return null;
    const color = actors.find((a) => a.id === item.actorId)?.color ?? colors.person;
    const editable = selected === item.id && (mode === 'scene' || mode === 'all') && tool === 'move' && !item.locked && !p.wallTool;
    return (
      <Group key={`${item.id}-blocking`} name="blocking">
        {marks.slice(1).map((m, k) => {
          const a = marks[k]!;
          const len = Math.hypot(m.x - a.x, m.y - a.y) || 1;
          const pad = 22;
          return (
            <Arrow
              key={k}
              listening={false}
              points={[a.x + ((m.x - a.x) / len) * pad, a.y + ((m.y - a.y) / len) * pad, m.x - ((m.x - a.x) / len) * pad, m.y - ((m.y - a.y) / len) * pad]}
              stroke={color}
              fill={color}
              strokeWidth={3}
              dash={[12, 8]}
              pointerLength={14}
              pointerWidth={14}
              opacity={0.85}
            />
          );
        })}
        {marks.map((m, k) =>
          k === item.blocking?.at ? null : (
            <Group
              key={`m${k}`}
              x={m.x}
              y={m.y}
              draggable={editable}
              listening={editable}
              onDragStart={() => (gestureOn.current = true)}
              onMouseDown={(e) => (e.cancelBubble = true)}
              onTouchStart={(e) => (e.cancelBubble = true)}
              onDragMove={(e) => reportLive(item.id, moveMark(item, k, { x: e.target.x(), y: e.target.y() }))}
              onDragEnd={(e) => {
                endLive();
                dispatch({ type: 'update', id: item.id, patch: moveMark(item, k, { x: e.target.x(), y: e.target.y() }) });
              }}
            >
              <Circle radius={18} stroke={color} strokeWidth={3} dash={[6, 4]} fill={colors.canvas} opacity={0.9} />
              <Text text={String(k + 1)} x={-18} y={-9} width={36} align="center" fontSize={18} fontStyle="700" fill={color} />
            </Group>
          ),
        )}
        <Text text={String((item.blocking?.at ?? 0) + 1)} x={item.pos.x + 24} y={item.pos.y - 40} fontSize={16} fontStyle="700" fill={color} listening={false} />
      </Group>
    );
  };

  /** Daylight through a window: a sunlit patch on the floor, or a soft glow into the room. */
  const daylight = (wl: WindowLight) => {
    const rgb = sunRgb(scene.sun!);
    if (wl.patch) {
      return <Line key={`${wl.windowId}-sun`} points={wl.patch.flatMap((q) => [q.x, q.y])} closed fill={rgbCss(rgb, 0.3)} listening={false} />;
    }
    const rot = aimAt(wl.center, { x: wl.center.x + wl.inward.x, y: wl.center.y + wl.inward.y });
    return (
      <Wedge
        key={`${wl.windowId}-sky`}
        x={wl.center.x}
        y={wl.center.y}
        rotation={rot - 90 - 75}
        radius={500}
        angle={150}
        listening={false}
        fillRadialGradientStartPoint={{ x: 0, y: 0 }}
        fillRadialGradientStartRadius={0}
        fillRadialGradientEndPoint={{ x: 0, y: 0 }}
        fillRadialGradientEndRadius={500}
        fillRadialGradientColorStops={[0, rgbCss(rgb, 0.22), 1, 'rgba(0,0,0,0)']}
      />
    );
  };

  /**
   * How many items of the same layer each item sits on (its centre inside their footprint, and it
   * drawn after them): a product on a table, a box on a crate. Used to shade it apart.
   */
  const stackTone = useMemo(() => {
    const order = [...visible].sort((a, b) => drawLayer(a) - drawLayer(b));
    const out = new Map<string, number>();
    order.forEach((top, k) => {
      if (top.wall || top.inWall) return;
      let n = 0;
      for (const under of order.slice(0, k)) {
        if (under.wall || under.inWall || drawLayer(under) !== drawLayer(top)) continue;
        const look = itemLook(under);
        const local = rotate({ x: top.pos.x - under.pos.x, y: top.pos.y - under.pos.y }, -under.rotationDeg);
        if (Math.abs(local.x) <= look.w / 2 && Math.abs(local.y) <= look.d / 2) n += 1;
      }
      if (n) out.set(top.id, n);
    });
    return out;
  }, [visible]);

  /** Lights whose beams are drawn (by the light layer; hidden layers still light and cast shadows). */
  const beamKey = visible.filter((i) => i.kind === 'light').map((i) => i.id).join(' ');
  const beamIds = useMemo(() => new Set(beamKey.split(' ')), [beamKey]);

  /** A beam as Konva shapes: only for the originals left in place during Alt + drag. */
  const beam = (item: Item) => {
    if (item.kind !== 'light') return null;
    const throwCm = beamReach(item, lit);
    const deg = Math.min(360, beamDegOf(item));
    // The beam is drawn in the light's colour (temperature, HSI and gels), falling off with
    // distance roughly as light does: bright near the lamp, fading quickly, then a long tail.
    const rgb = lightColor(item).rgb;
    const a = beamAlpha(item);
    const gradient = (k: number) => ({
      fillRadialGradientStartPoint: { x: 0, y: 0 },
      fillRadialGradientStartRadius: 0,
      fillRadialGradientEndPoint: { x: 0, y: 0 },
      fillRadialGradientEndRadius: throwCm,
      fillRadialGradientColorStops: [0, rgbCss(rgb, a * k), 0.2, rgbCss(rgb, a * k * 0.75), 0.5, rgbCss(rgb, a * k * 0.4), 0.8, rgbCss(rgb, a * k * 0.15), 1, rgbCss(rgb, 0)],
    });
    // Through diffusion: the lamp's cone stops at the frame, and the fabric spreads the light wide.
    const src = lightSource(item, lit);
    // Walls stop the light: the beam is cut to where it gets to (in the beam's own frame).
    const reachPoly = lightReach(item.pos, lit, throwCm * 1.6)?.map((q) => rotate({ x: q.x - item.pos.x, y: q.y - item.pos.y }, -item.rotationDeg));
    const wallClip = reachPoly
      ? (ctx: Konva.Context) => {
          reachPoly.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
          ctx.closePath();
        }
      : undefined;
    const frame = src?.frameId ? lit.find((f) => f.id === src.frameId) : undefined;
    if (frame && deg < 360) {
      const toFrame = Math.hypot(frame.pos.x - item.pos.x, frame.pos.y - item.pos.y);
      const local = rotate({ x: frame.pos.x - item.pos.x, y: frame.pos.y - item.pos.y }, -item.rotationDeg);
      const rest = Math.max(150, throwCm - toFrame);
      const spread = 70 + 90 * (src!.scatter ?? 0.7); // light grid keeps a narrower throw, 216 spreads ~160°
      const glow = {
        fillRadialGradientStartPoint: { x: 0, y: 0 },
        fillRadialGradientStartRadius: 0,
        fillRadialGradientEndPoint: { x: 0, y: 0 },
        fillRadialGradientEndRadius: rest,
        fillRadialGradientColorStops: [0, rgbCss(rgb, a * 0.7), 0.25, rgbCss(rgb, a * 0.45), 0.6, rgbCss(rgb, a * 0.15), 1, rgbCss(rgb, 0)],
      };
      const lamp = { ...gradient(0.8), fillRadialGradientEndRadius: toFrame * 1.6 };
      return (
        <Group key={`${item.id}-beam`} id={`${item.id}-beam`} x={item.pos.x} y={item.pos.y} rotation={item.rotationDeg} listening={false} clipFunc={wallClip}>
          <Wedge radius={toFrame} angle={deg} rotation={-90 - deg / 2} {...lamp} />
          <Wedge x={local.x} y={local.y} radius={rest} angle={spread} rotation={-90 - spread / 2} {...glow} />
        </Group>
      );
    }
    return (
      <Group key={`${item.id}-beam`} id={`${item.id}-beam`} x={item.pos.x} y={item.pos.y} rotation={item.rotationDeg} listening={false} clipFunc={wallClip}>
        {deg >= 360 ? (
          <Circle radius={throwCm} {...gradient(1)} />
        ) : (
          <>
            {/* Soft edges: the full beam faint, its brighter core inside. */}
            <Wedge radius={throwCm} angle={deg} rotation={-90 - deg / 2} {...gradient(0.55)} />
            <Wedge radius={throwCm} angle={deg * 0.6} rotation={-90 - (deg * 0.6) / 2} {...gradient(0.6)} />
          </>
        )}
      </Group>
    );
  };

  const readings = useMemo(() => (p.meter ? new Map(meterReadings(lightsFrom, p.meter, scene.sun).map((r) => [r.meterId, r])) : null), [lightsFrom, p.meter, scene.sun]);
  const windowLit = useMemo(() => windowLights(lightsFrom, scene.sun), [lightsFrom, scene.sun]);
  const windowSources = useMemo(() => windowLit.map((w) => w.source), [windowLit]);

  /** Under a person's name: their light meter reading. */
  const meterText = (item: Item) => {
    const r = readings?.get(item.id);
    if (!r) return null;
    return r.contributions.length ? `${r.tStopLabel} · ${r.lux} lx${r.ratio ? ` · ${r.ratio}` : ''}` : 'no light';
  };
  /** Meter screens shrink as the plan zooms out (down to about half), so they don't cover it. */
  const cardScale = Math.min(1, Math.max(0.5, view.scale * 1.2));
  const NAME_FONT = "600 {px}px 'Barlow Semi Condensed', 'Arial Narrow', sans-serif";
  const METER_FONT = "{px}px 'IBM Plex Mono', monospace";

  /**
   * Name tags: each on a soft backing, sized to its text, and nudged down when it would sit on
   * another one (lights put side by side, people close together).
   */
  const labelLayout = useMemo(() => {
    const out = new Map<string, { name: string; meter: string | null; w: number; h: number; shift: number }>();
    const placed: { l: number; r: number; t: number; b: number }[] = [];
    const rows = visible
      .map((item) => {
        // A light meter shows its reading (and its name only when one was typed, or readings are off).
        const name = isMeter(item) ? (item.label ?? (readings ? '' : 'Light meter')) : displayLabel(item, actors, { unit: false });
        const meter = isMeter(item) ? meterText(item) : null;
        if (!name && !meter) return null;
        // A meter with a reading shows its little screen (a fixed size on screen).
        const card = isMeter(item) && !!readings?.get(item.id);
        const w = card ? (METER_CARD.w * cardScale) / view.scale : Math.max(textWidth(name, NAME_FONT, labelSize), meter ? textWidth(meter, METER_FONT, labelSize * 0.9) : 0) + labelSize * 0.7;
        const h = card ? (METER_CARD.h * cardScale) / view.scale : (name ? labelSize * 1.2 : 0) + (meter ? labelSize * 1.15 : 0);
        const at = labelTop(item, item.pos, w, h);
        return { item, name, meter, w, h, x: at.x, y: at.y };
      })
      .filter((r): r is NonNullable<typeof r> => !!r)
      .sort((a, b) => a.y - b.y || a.x - b.x);
    for (const r of rows) {
      const l = r.x - r.w / 2;
      let t = r.y - labelSize * 0.1;
      for (let k = 0; k < 6; k++) {
        const hit = placed.find((q) => l < q.r && l + r.w > q.l && t < q.b && t + r.h > q.t);
        if (!hit) break;
        t = hit.b + labelSize * 0.1;
      }
      placed.push({ l, r: l + r.w, t, b: t + r.h });
      out.set(r.item.id, { name: r.name, meter: r.meter, w: r.w, h: r.h, shift: t - (r.y - labelSize * 0.1) });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, actors, labelSize, readings, view.scale]);
  labelShift.current = labelLayout;
  if (p.labelBoxesRef) {
    const boxes: { id: string; x: number; y: number; w: number; h: number }[] = [];
    for (const item of visible) {
      const lay = labelLayout.get(item.id);
      if (!lay) continue;
      const at = labelTop(item, item.pos, lay.w, lay.h);
      boxes.push({ id: item.id, x: view.x + (at.x - lay.w / 2) * view.scale, y: view.y + (at.y + lay.shift) * view.scale, w: lay.w * view.scale, h: lay.h * view.scale });
    }
    p.labelBoxesRef.current = boxes;
  }

  // ---- Attaching: while the selection bar's Link button is dragged (or armed), show where it would go ----
  const linkPreview = () => {
    const lp = p.linkPreview;
    const from = lp ? all.find((i) => i.id === lp.from) : undefined;
    if (!lp || !from) return null;
    const k = 1 / view.scale;
    const target = lp.target ? all.find((i) => i.id === lp.target) : undefined;
    return (
      <>
        {lp.at && <Line name="ui-only" points={[from.pos.x, from.pos.y, lp.at.x, lp.at.y]} stroke={colors.select} strokeWidth={2 * k} dash={[6 * k, 5 * k]} listening={false} />}
        {target && (
          <Circle name="ui-only" x={target.pos.x} y={target.pos.y} radius={(target.wall ? 0 : attachRadiusCm(target)) + 8 * k} stroke={colors.select} strokeWidth={3 * k} listening={false} />
        )}
      </>
    );
  };
  /** Dotted ties between attached items, shown for the selection's groups. */
  const attachLinks = () => {
    const shown = new Set(selection.flatMap((id) => {
      const i = all.find((x) => x.id === id);
      return i ? assemblyOf(i, all).map((m) => m.id) : [];
    }));
    const k = 1 / view.scale;
    return visible
      .filter((c) => c.attachedTo && shown.has(c.id))
      .map((c) => {
        const parent = all.find((i) => i.id === c.attachedTo!.to);
        if (!parent) return null;
        return (
          <Group key={`${c.id}-tie`} name="ui-only" listening={false}>
            <Line points={[parent.pos.x, parent.pos.y, c.pos.x, c.pos.y]} stroke={colors.select} strokeWidth={1.5 * k} dash={[2 * k, 4 * k]} opacity={0.9} />
            <Circle x={parent.pos.x} y={parent.pos.y} radius={3 * k} fill={colors.select} />
          </Group>
        );
      });
  };

  /** Inside a room: its size (inside the walls) and floor area. */
  const roomTag = (item: Item) => {
    const pts = item.wall!.points;
    if (pts.length < 3) return null;
    const t = item.wall!.thicknessCm ?? DEFAULT_WALL_CM;
    const xs = pts.map((q) => q.x);
    const ys = pts.map((q) => q.y);
    const w = Math.max(...xs) - Math.min(...xs) - t;
    const d = Math.max(...ys) - Math.min(...ys) - t;
    let area = 0;
    let perim = 0;
    pts.forEach((a, k) => {
      const b = pts[(k + 1) % pts.length]!;
      area += a.x * b.y - b.x * a.y;
      perim += Math.hypot(b.x - a.x, b.y - a.y);
    });
    const m2 = Math.max(0, Math.abs(area) / 2 - (perim * t) / 2) / 1e4;
    // Just inside the top wall, clear of whatever stands in the middle of the room.
    const world = wallPoints(item);
    const c = { x: world.reduce((n, q) => n + q.x, 0) / world.length, y: Math.min(...world.map((q) => q.y)) + t / 2 + labelSize * 1.1 };
    return (
      <Text
        key={`${item.id}-room`}
        name="room-size"
        x={c.x - 300}
        y={c.y - labelSize * 0.5}
        width={600}
        align="center"
        text={roomSize(w, d, m2)}
        fontSize={labelSize * 0.95}
        fontFamily="'IBM Plex Mono', monospace"
        fill={colors.label}
        opacity={0.4}
        listening={false}
      />
    );
  };

  const label = (item: Item) => {
    const lay = labelLayout.get(item.id);
    const reading = isMeter(item) ? readings?.get(item.id) : undefined;
    if (reading && lay && item.id !== dragging) {
      const at = labelTop(item, item.pos, lay.w, lay.h);
      return (
        <Group key={`${item.id}-label`} id={`${item.id}-label`} x={at.x - 200} y={at.y + lay.shift} listening={false}>
          <Group x={200 - lay.w / 2} scaleX={cardScale / view.scale} scaleY={cardScale / view.scale}>
            <MeterCard r={reading} title={item.label} />
          </Group>
        </Group>
      );
    }
    const name = lay?.name ?? (isMeter(item) ? (item.label ?? '') : displayLabel(item, actors, { unit: false }));
    const meter = item.id === dragging ? null : (lay?.meter ?? null);
    if (!name && !meter) return null;
    const w = lay?.w ?? textWidth(name, NAME_FONT, labelSize) + labelSize * 0.7;
    const h = (name ? labelSize * 1.2 : 0) + (meter ? labelSize * 1.15 : 0);
    const picked = inMode(item, mode);
    return (
      <Group key={`${item.id}-label`} id={`${item.id}-label`} x={labelTop(item, item.pos, w).x - 200} y={labelTop(item, item.pos, w).y + (lay?.shift ?? 0)} listening={false}>
        <Rect x={200 - w / 2} y={-labelSize * 0.1} width={w} height={h} cornerRadius={labelSize * 0.35} fill={colors.labelBg} opacity={picked ? 1 : 0.7} />
        {name && (
          <Text
            width={400}
            align="center"
            text={name}
            fontSize={labelSize}
            fontFamily="'Barlow Semi Condensed', 'Arial Narrow', sans-serif"
            fontStyle="600"
            fill={colors.label}
            opacity={picked ? 1 : 0.6}
          />
        )}
        {meter && (
          <Text
            name="meter-label"
            y={name ? labelSize * 1.2 : 0}
            width={400}
            align="center"
            text={meter}
            fontSize={labelSize * 0.9}
            fontFamily="'IBM Plex Mono', monospace"
            fill={colors.meter}
          />
        )}
      </Group>
    );
  };

  return (
    <Stage
      ref={stageRef}
      width={width}
      height={height}
      x={view.x}
      y={view.y}
      scaleX={view.scale}
      scaleY={view.scale}
      onWheel={onWheel}
      onContextMenu={(e) => e.evt.preventDefault()} /* no browser menu on the plan (right-click, long-press) */
      onMouseMove={(e) => {
        if (rot.current) moveRotate(e.evt.shiftKey);
        else {
          // Catch an item the pointer is already over (e.g. right after switching tools from the bar).
          const el = stageRef.current?.container();
          if (el && !el.style.cursor && !space.current) {
            let n: Konva.Node | null = e.target;
            while (n && !all.some((i) => i.id === n!.id())) n = n.getParent();
            const c = n ? hoverCursor(n.id()) : '';
            if (n && c) {
              el.style.cursor = c;
              setHoverId(n.id());
            }
          }
        }
        const b = boxRef.current;
        const pt = stageRef.current?.getPointerPosition();
        if (b && pt) setBox({ ...b, x1: pt.x, y1: pt.y });
      }}
      onMouseUp={() => {
        endRotate();
        endBox();
      }}
      onTouchMove={(e) => {
        const b = boxRef.current;
        if (fingerPan.current) return; // (not far enough yet to move the plan)
        if (b && e.evt.touches.length === 1) {
          e.evt.preventDefault();
          const pt = stageRef.current?.getPointerPosition();
          if (pt) setBox({ ...b, x1: pt.x, y1: pt.y });
          return;
        }
        if (b) setBox(null); // a second finger: pinch or pan instead
        onTouchMove(e);
      }}
      onTouchEnd={() => {
        pinch.current = null;
        endRotate();
        endBox();
      }}
      onMouseLeave={() => {
        endRotate();
        endBox();
      }}
      onMouseDown={(e) => {
        if (e.target !== stageRef.current || e.evt.button !== 0) return;
        const pt = stageRef.current.getPointerPosition();
        if (pt) setBox({ x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y, add: e.evt.shiftKey || !!p.pickMode });
      }}
      onTouchStart={(e) => {
        // One finger on empty space: a tap picks what's close by, or clears. A drag moves the plan on
        // a phone, and boxes things in on a tablet or in Select mode.
        panned.current = false;
        if (e.evt.touches.length !== 1) return;
        const pt = stageRef.current?.getPointerPosition();
        const empty = e.target === stageRef.current;
        // (What can't be picked in this category is as good as empty.)
        if (pt && phone && !p.pickMode && !p.drawPen) fingerPan.current = { ...pt, view, on: false };
        if (pt && empty) setBox({ x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y, add: !!p.pickMode, touch: true });
      }}
    >
      <Layer listening={false}>
        {canvasShape}
        {scene.trace && !scene.trace.hidden && <TracedPicture trace={scene.trace} />}
        {showGrid && grid}
        {windowLit.map((wl) => daylight(wl))}
        <LightLayer items={lightsFrom} beamIds={beamIds} showShadows={p.showShadows} showBeams={p.showBeams !== false} extra={windowSources} moving={!!p.savedScene && p.savedScene !== scene} liveRef={shadowLive} />
        {ghosts.map((g) => beam(ghostOf(g)))}
      </Layer>
      <Layer>
        {ghosts.filter(rigOf).map((g) => (
          <Group key={`${g.id}~rig`} x={g.pos.x} y={g.pos.y} listening={false}>
            <RigShape item={g} c={colors} />
          </Group>
        ))}
        {ghosts.map((g) => (
          <Group key={`${g.id}~original`} x={g.pos.x} y={g.pos.y} rotation={g.rotationDeg} listening={false}>
            <ItemShape item={g} actors={actors} colors={colors} />
          </Group>
        ))}
        {ghosts.filter((g) => g.id === dragging).map((g) => label(ghostOf(g)))}
        {visible.map(blockingPath)}
        {[...visible].sort((a, b) => drawLayer(a) - drawLayer(b)).map(renderItem)}
        {visible.filter((i) => i.wall?.closed).map(roomTag)}
        {visible.map(label)}
        {tool === 'rotate' &&
          visible
            .filter((i) => selection.includes(i.id))
            .map((sel) => <RotateRing key={`${sel.id}-ring`} item={sel} scale={view.scale} color={colors.rotate} />)}
        {attachLinks()}
        {linkPreview()}
        {(() => {
          // Corner handles on a selected wall (Move tool): drag a corner to reshape the room.
          const sel = visible.find((i) => i.id === selected && i.wall);
          if (!sel || tool !== 'move' || p.wallTool || sel.locked || !inMode(sel, mode)) return null;
          const others = walls.filter((w) => w.id !== sel.id).flatMap(wallPoints);
          return wallPoints(sel).map((pt, idx) => (
            <Circle
              key={`${sel.id}-v${idx}`}
              name="ui-only"
              x={pt.x}
              y={pt.y}
              radius={7 / view.scale}
              fill={colors.canvas}
              stroke={colors.select}
              strokeWidth={2 / view.scale}
              draggable
              onMouseDown={(e) => (e.cancelBubble = true)}
              onTouchStart={(e) => (e.cancelBubble = true)}
              onDragStart={() => (gestureOn.current = true)}
              onDragMove={(e) => {
                const raw = { x: e.target.x(), y: e.target.y() };
                const at = snapOff(e.evt) ? raw : snapWallPoint(raw, { corners: others, radius: snapRadius, angle: 'free' }).point;
                e.target.position(at);
                const local = sel.wall!.points.slice();
                local[idx] = toLocal(sel, at);
                (node(sel.id) as Konva.Group | undefined)?.find<Konva.Line>('.wall-line').forEach((l) => l.points(local.flatMap((q) => [q.x, q.y])));
                liveOpenings({ ...sel, wall: { ...sel.wall!, points: local } });
                reportLive(sel.id, { wall: { ...sel.wall!, points: local } });
              }}
              onDragEnd={(e) => {
                endLive();
                const local = sel.wall!.points.slice();
                local[idx] = toLocal(sel, { x: e.target.x(), y: e.target.y() });
                dispatch({ type: 'update', id: sel.id, patch: { wall: { ...sel.wall!, points: local } } });
              }}
            />
          ));
        })()}
        {(() => {
          // Move tool: a rotate handle just in front of the selection. Drag the item to move it,
          // drag the handle to turn it (the rest of the selection turns with it): no tool switch.
          if (tool !== 'move' || p.scaleId || dragging || p.wallTool) return null;
          const sel = visible.filter((i) => selection.includes(i.id) && !i.locked && !i.wall && !i.inWall && !isFocusLocked(i, all) && inMode(i, mode) && !layer(i)?.locked);
          const lead = sel[0];
          if (!lead) return null;
          const front = -itemLocalBox(lead).y0;
          const r = (lead.rotationDeg * Math.PI) / 180;
          const dir = { x: Math.sin(r), y: -Math.cos(r) };
          const rr = (coarse ? 17 : 12) / view.scale;
          const reach = front + rr + 22 / view.scale;
          const at = { x: lead.pos.x + dir.x * reach, y: lead.pos.y + dir.y * reach };
          const grab = (e: KonvaEventObject<MouseEvent | TouchEvent>) => {
            e.cancelBubble = true;
            startRotate(lead, sel.slice(1));
          };
          return (
            <Group key="rotate-handle" name="ui-only">
              <Line points={[lead.pos.x + dir.x * front, lead.pos.y + dir.y * front, at.x - dir.x * rr, at.y - dir.y * rr]} stroke={colors.rotate} strokeWidth={1.5 / view.scale} dash={[4 / view.scale, 3 / view.scale]} listening={false} />
              <Circle
                name="rotate-handle"
                x={at.x}
                y={at.y}
                radius={rr}
                fill={colors.canvas}
                stroke={colors.rotate}
                strokeWidth={2.5 / view.scale}
                hitStrokeWidth={24 / view.scale}
                onMouseDown={grab}
                onTouchStart={grab}
                onMouseEnter={() => setCursor(ROTATE_CURSOR)}
                onMouseLeave={() => setCursor('')}
              />
              <Arc x={at.x} y={at.y} innerRadius={rr * 0.36} outerRadius={rr * 0.56} angle={280} rotation={-50} fill={colors.rotate} listening={false} />
            </Group>
          );
        })()}
        {(() => {
          // Scale: a handle on the drawing's corner; drag it out to enlarge, in to shrink (about its centre).
          const sel = p.scaleId ? visible.find((i) => i.id === p.scaleId) : undefined;
          if (!sel) return null;
          const look = itemLook(sel);
          const hw = look.w / 2;
          const hd = Math.max(look.d, 4) / 2;
          const r = (sel.rotationDeg * Math.PI) / 180;
          // The handle stays where it was grabbed from (the drawing as it was), while the drawing scales live.
          const base = scaleFrom.current?.item ?? sel;
          const [bw, bd] = [itemLook(base).w / 2, Math.max(itemLook(base).d, 4) / 2];
          const turn = (q: Vec2) => ({ x: base.pos.x + q.x * Math.cos(r) - q.y * Math.sin(r), y: base.pos.y + q.x * Math.sin(r) + q.y * Math.cos(r) });
          // Arrows: a frame round the line as drawn (bent or curved), and the handle on the tip.
          const arrow = libraryItem(sel.catalogId)?.shape === 'note-arrow';
          const pts = arrow ? arrowPoints(sel.note?.arrow, look.d).points : [];
          const pad = 18;
          const frame = arrow
            ? { x0: Math.min(...pts.map((q) => q.x)) - pad, x1: Math.max(...pts.map((q) => q.x)) + pad, y0: Math.min(...pts.map((q) => q.y)) - pad, y1: Math.max(...pts.map((q) => q.y)) + pad }
            : { x0: -hw, x1: hw, y0: -hd, y1: hd };
          const corner = turn(arrow ? arrowPoints(base.note?.arrow, itemLook(base).d).points.at(-1)! : { x: bw, y: bd });
          const start = Math.hypot(corner.x - base.pos.x, corner.y - base.pos.y) || 1;
          return (
            <Group key={`${sel.id}-scale`} name="ui-only">
              <Rect
                x={sel.pos.x}
                y={sel.pos.y}
                width={frame.x1 - frame.x0}
                height={frame.y1 - frame.y0}
                offsetX={-frame.x0}
                offsetY={-frame.y0}
                cornerRadius={arrow ? 12 : 0}
                rotation={sel.rotationDeg}
                stroke={colors.select}
                strokeWidth={1.5 / view.scale}
                dash={[6 / view.scale, 4 / view.scale]}
                listening={false}
                name="scale-box"
              />
              <Rect
                x={corner.x}
                y={corner.y}
                width={16 / view.scale}
                height={16 / view.scale}
                offsetX={8 / view.scale}
                offsetY={8 / view.scale}
                fill={colors.canvas}
                stroke={colors.select}
                strokeWidth={2.5 / view.scale}
                cornerRadius={3 / view.scale}
                hitStrokeWidth={30 / view.scale}
                draggable
                onMouseDown={(e) => (e.cancelBubble = true)}
                onTouchStart={(e) => (e.cancelBubble = true)}
                onMouseEnter={() => setCursor('nwse-resize')}
                onDragStart={() => {
                  gestureOn.current = true;
                  scaleFrom.current = { item: sel, start };
                }}
                onDragMove={(e) => {
                  const from = scaleFrom.current;
                  if (!from) return;
                  const at = { x: e.target.x(), y: e.target.y() };
                  const k = Math.max(0.05, Math.hypot(at.x - from.item.pos.x, at.y - from.item.pos.y) / from.start);
                  reportLive(sel.id, scaleItem(from.item, k));
                }}
                onDragEnd={(e) => {
                  const from = scaleFrom.current;
                  scaleFrom.current = null;
                  endLive();
                  if (!from) return;
                  const at = { x: e.target.x(), y: e.target.y() };
                  p.onScale?.(sel.id, Math.max(0.05, Math.hypot(at.x - from.item.pos.x, at.y - from.item.pos.y) / from.start));
                }}
              />
            </Group>
          );
        })()}
        {p.drawPen && (
          <>
            <Rect
              name="ui-only"
              x={-view.x / view.scale}
              y={-view.y / view.scale}
              width={width / view.scale}
              height={height / view.scale}
              fill="rgba(0,0,0,0)"
              onMouseEnter={() => setCursor('crosshair')}
              onPointerDown={(e) => {
                const ev = e.evt;
                pens.current.add(ev.pointerId);
                // A second finger: it's a pinch, not a stroke.
                if (pens.current.size > 1) {
                  stroke.current = null;
                  strokeLine.current?.points([]);
                  return;
                }
                if (ev.pointerType === 'mouse' && ev.button !== 0) return;
                e.cancelBubble = true;
                const pt = worldPointer();
                if (!pt) return;
                stroke.current = [pt];
                strokeLine.current?.points([pt.x, pt.y, pt.x + 0.01, pt.y]);
                strokeLine.current?.getLayer()?.batchDraw();
              }}
              onPointerMove={(e) => {
                const st = stroke.current;
                if (!st) return;
                e.evt.preventDefault();
                const pt = worldPointer();
                const last = st[st.length - 1]!;
                // Skip points closer than about a pixel apart.
                if (!pt || Math.hypot(pt.x - last.x, pt.y - last.y) < 1 / view.scale) return;
                st.push(pt);
                strokeLine.current?.points(st.flatMap((q) => [q.x, q.y]));
                strokeLine.current?.getLayer()?.batchDraw();
              }}
              onPointerUp={(e) => {
                pens.current.delete(e.evt.pointerId);
                const st = stroke.current;
                stroke.current = null;
                strokeLine.current?.points([]);
                if (st && st.length > 1) p.onDrawStroke?.(st, p.drawPen!.px / view.scale);
              }}
              onPointerCancel={(e) => {
                pens.current.delete(e.evt.pointerId);
                stroke.current = null;
                strokeLine.current?.points([]);
              }}
            />
            <Line
              ref={strokeLine}
              listening={false}
              stroke={p.drawPen.color}
              strokeWidth={p.drawPen.px / view.scale}
              lineCap="round"
              lineJoin="round"
              tension={0.35}
            />
          </>
        )}
        {p.wallTool && (
          <>
            <Rect
              x={-view.x / view.scale}
              y={-view.y / view.scale}
              width={width / view.scale}
              height={height / view.scale}
              fill="rgba(0,0,0,0)"
              onMouseDown={wallClick}
              onTap={(e: KonvaEventObject<MouseEvent | TouchEvent>) => !panned.current && wallClick(e)}
              onMouseMove={(e) => {
                const ptr = worldPointer();
                const act = ptr ? wallAction(ptr, e.evt) : null;
                setHover(!ptr ? null : act?.kind === 'continue' ? act.end.point : act ? act.hit.point : snapDraft(ptr, e.evt));
                setHoverHint(act?.kind === 'continue' ? 'Continue this wall' : act ? 'Add a corner' : null);
                setHoverSplit(act?.kind === 'insert' ? act.seg : null);
              }}
              onMouseEnter={() => setCursor('crosshair')}
              onMouseLeave={() => setHover(null)}
            />
            {/* Existing corners, so added ones are visible and can be clicked to start from. */}
            {walls.flatMap(wallPoints).map((q, i) => (
              <Circle key={`wc${i}`} name="ui-only" listening={false} x={q.x} y={q.y} radius={4 / view.scale} fill={colors.select} opacity={0.8} />
            ))}
            <WallDraft
              draft={p.wallDraft}
              hover={hover}
              hint={hoverHint}
              split={hoverSplit}
              closeAt={hover && closesRoom(hover) ? closeTarget() : null}
              scale={view.scale}
              colors={colors}
            />
          </>
        )}
        {openingGuide && <OpeningDims {...openingGuide} scale={view.scale} colors={colors} />}
        {box && (
          <Rect
            name="ui-only"
            listening={false}
            x={(Math.min(box.x0, box.x1) - view.x) / view.scale}
            y={(Math.min(box.y0, box.y1) - view.y) / view.scale}
            width={Math.abs(box.x1 - box.x0) / view.scale}
            height={Math.abs(box.y1 - box.y0) / view.scale}
            stroke={colors.select}
            strokeWidth={1.5 / view.scale}
            dash={[6 / view.scale, 4 / view.scale]}
            fill="rgba(128, 160, 255, 0.08)"
          />
        )}
        <Transformer
          ref={trRef}
          resizeEnabled={false}
          rotateEnabled={false}
          keepRatio={false}
          ignoreStroke
          boundBoxFunc={(oldBox, newBox) => (newBox.width < 20 ? oldBox : newBox)}
          borderEnabled={false}
          padding={6}
        />
      </Layer>
      {/* Stays in its corner while the plan is moved. */}
      <Layer name="stays" listening={false}>
        <PlanCorner told={cornerTold} raise={phone && isUpright() && p.selection.length > 0 ? 58 : 0} view={view} height={height} colors={colors} sun={scene.sun?.on ? scene.sun : undefined} />
      </Layer>
    </Stage>
  );
}

const OUTLINE_DIRS = Array.from({ length: 12 }, (_, i) => [Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)] as const);

/**
 * Selection outline that hugs the item's actual shape: the shape drawn a few times, shifted
 * outward in every direction and flattened to one colour, behind the item itself. A thin dark
 * ring inside the coloured one keeps it readable on items of the same colour.
 */
function SelectOutline(p: { item: Item; actors: readonly Actor[]; colors: CanvasColors; scale: number; color: string }) {
  return (
    <>
      <OutlineRing {...p} widthPx={6} />
      <OutlineRing {...p} color="#141518" widthPx={1.6} />
    </>
  );
}

function OutlineRing(p: Parameters<typeof ShapeRing>[0]) {
  const { item, scale, color, widthPx } = p;
  if (libraryItem(item.catalogId)?.shape !== 'note-arrow') return <ShapeRing {...p} />;
  // Arrows: the arrow itself stroked wider, a smooth ring along the line and round the head.
  const grow = Math.max(widthPx / scale, 1.5 / scale) * 2;
  const edge = item.note?.outline === false ? 5 : 10;
  return <Arrow name="ui-only" listening={false} {...arrowGeom(item, itemLook(item).d)} stroke={color} fill={color} strokeWidth={edge + grow} lineCap="round" lineJoin="round" />;
}

function ShapeRing({
  item,
  actors,
  colors,
  scale,
  color,
  widthPx,
}: {
  item: Item;
  actors: readonly Actor[];
  colors: CanvasColors;
  scale: number;
  color: string;
  widthPx: number;
}) {
  const ref = useRef<Konva.Group>(null);
  // widthPx on screen, but never more than a fifth of the item's size (zoomed out, a fixed
  // width would swamp small items); at least 1.5 px so it stays visible.
  const look = itemLook(item);
  const size = item.wall ? (item.wall.thicknessCm ?? DEFAULT_WALL_CM) * 2 : Math.max(look.w, look.d);
  const k = widthPx / 6;
  const d = Math.min(widthPx / scale, Math.max(size * 0.2 * k, (1.5 * k) / scale));
  const rgb = /^#?([0-9a-f]{6})$/i.exec(color);
  const n = rgb ? parseInt(rgb[1]!, 16) : 0xf0a23b;
  // The ring sits inside the item's group, so moving or turning the item carries it along:
  // only a change to the item's shape needs the (costly) cached bitmap redone, not every frame
  // of a drag.
  const { pos: _p, rotationDeg: _r, ...shapeOnly } = item;
  const shapeKey = JSON.stringify(shapeOnly, noRig);
  useEffect(() => {
    const g = ref.current;
    if (!g) return;
    g.clearCache();
    // Cache sharp at the current zoom (capped so huge walls don't make huge bitmaps).
    const box = g.getClientRect({ skipTransform: true });
    const ratio = Math.min(scale * Konva.pixelRatio, 4096 / Math.max(1, box.width, box.height));
    g.cache({ pixelRatio: Math.max(0.5, ratio) });
    g.getLayer()?.batchDraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shapeKey, scale, color, actors, widthPx]);
  return (
    <Group ref={ref} name="ui-only" listening={false} filters={TINT} red={n >> 16} green={(n >> 8) & 255} blue={n & 255} alpha={1}>
      {OUTLINE_DIRS.map(([dx, dy], i) => (
        <Group key={i} x={dx * d} y={dy * d}>
          <ItemShape item={item} actors={actors} colors={colors} bodyOnly />
        </Group>
      ))}
      {/* Cut the shape itself out, so see-through parts (diffusion, glass) don't pick up the colour. */}
      {[0, 1, 2, 3].map((i) => (
        <Group key={`cut${i}`} globalCompositeOperation="destination-out">
          <ItemShape item={item} actors={actors} colors={colors} bodyOnly />
        </Group>
      ))}
    </Group>
  );
}

const NOTE_FONT = "'Barlow Semi Condensed', 'Arial Narrow', sans-serif";

/** Dark edge for light text, light edge for dark text. */
function outlineFor(color: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(color);
  if (!m) return '#111';
  const n = parseInt(m[1]!, 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.55 ? '#16181b' : '#ffffff';
}

/** How a note's letters are drawn: its colour, with an edge round them unless turned off. */
const letters = (item: Item, color: string, size: number) =>
  item.note?.outline === false ? { fill: color } : { fill: color, stroke: outlineFor(color), strokeWidth: Math.max(1.5, size * 0.14), fillAfterStrokeEnabled: true, lineJoin: 'round' as const };

/** Measures wrapped note text (Konva's own layout), cm. */
function measureNote(text: string, size: number, width?: number): { w: number; h: number } {
  const t = new Konva.Text({ text, fontSize: size, fontFamily: NOTE_FONT, fontStyle: '600', lineHeight: 1.15, ...(width ? { width, align: 'center' } : {}) });
  const out = { w: width ?? t.width(), h: t.height() };
  t.destroy();
  return out;
}

/**
 * Where an arrow's label sits: past its tail, upright on screen whichever way the arrow points
 * (`rot`: the arrow's turn). Offsets of the label's centre from the tail, in screen-aligned axes.
 */
export function arrowLabelOffset(rot: number, tw: number, th: number): { x: number; y: number } {
  const r = (rot * Math.PI) / 180;
  const u = { x: -Math.sin(r), y: Math.cos(r) }; // away from the head, on screen
  const reach = 6 + Math.abs(u.x) * (tw / 2) + Math.abs(u.y) * (th / 2);
  return { x: u.x * reach, y: u.y * reach };
}

/** Keeps an arrow's label upright while the arrow is being turned (`rot`: its turn now). */
export function uprightArrowLabel(arrow: Konva.Node | undefined, rot: number) {
  const g = (arrow as Konva.Group | undefined)?.findOne?.('.upright') as Konva.Group | undefined;
  if (!g) return;
  g.rotation(-rot);
  const tw = g.getAttr('textW') as number;
  const th = g.getAttr('textH') as number;
  const off = arrowLabelOffset(rot, tw, th);
  g.findOne('.upright-text')?.position({ x: off.x - tw / 2, y: off.y - th / 2 });
  g.findOne('.upright-bg')?.position({ x: off.x - tw / 2 - 6, y: off.y - th / 2 - 4 });
}

/** Notes: text that grows its box, an arrow (straight, bent or curved) with an upright label, a freehand drawing, or an old marked area. */
/** An arrow note's line and head, in its own frame, `d` long. */
function arrowGeom(item: Item, d: number) {
  const { points, curved } = arrowPoints(item.note?.arrow, d);
  return {
    points: points.flatMap((q) => [q.x, q.y]),
    pointerLength: 22,
    pointerWidth: 22,
    pointerAtBeginning: item.note?.arrow === 'double',
    tension: curved ? 0.5 : 0,
  };
}

function NoteShape({ item, shape, w, d }: { item: Item; shape: string; w: number; d: number }) {
  const color = noteColor(item);
  const text = item.note?.text ?? '';
  const size = item.note?.fontSize ?? 24;
  /** Semi-transparent backing in the contrasting colour, so the text stands out on anything. */
  const backing = item.note?.background ? outlineFor(color) : null;
  if (shape === 'note-draw') {
    const strokes = item.note?.strokes ?? (item.note?.points ? [item.note.points] : []);
    const sw = item.note?.strokeCm ?? 4;
    return (
      <>
        {item.note?.outline !== false &&
          strokes.map((pts, k) => <Line key={`e${k}`} points={pts} stroke={outlineFor(color)} strokeWidth={sw * 1.9} lineCap="round" lineJoin="round" tension={0.35} opacity={0.6} listening={false} />)}
        {strokes.map((pts, k) => (
          <Line key={k} points={pts} stroke={color} strokeWidth={sw} lineCap="round" lineJoin="round" tension={0.35} hitStrokeWidth={Math.max(24, sw * 3)} />
        ))}
      </>
    );
  }
  if (shape === 'note-arrow') {
    const edge = item.note?.outline === false ? null : outlineFor(color);
    const head = arrowGeom(item, d);
    const label = text ? measureNote(text, size * 0.8, measureNote(text, size * 0.8).w > 300 ? 300 : undefined) : null;
    const off = label ? arrowLabelOffset(item.rotationDeg, label.w, label.h) : null;
    return (
      <>
        {/* The edge is the same arrow, stroked wider, so it follows the line and head evenly. */}
        {edge && <Arrow {...head} stroke={edge} fill={edge} strokeWidth={10} lineCap="round" lineJoin="round" listening={false} />}
        <Arrow {...head} stroke={color} fill={color} strokeWidth={5} hitStrokeWidth={30} lineCap="round" lineJoin="round" />
        {label && off && (
          <Group name="upright" x={0} y={d / 2} rotation={-item.rotationDeg} textW={label.w} textH={label.h}>
            {backing && <Rect name="upright-bg" x={off.x - label.w / 2 - 6} y={off.y - label.h / 2 - 4} width={label.w + 12} height={label.h + 8} fill={backing} opacity={0.55} cornerRadius={6} />}
            <Text
              name="upright-text"
              text={text}
              x={off.x - label.w / 2}
              y={off.y - label.h / 2}
              width={label.w}
              align="center"
              fontSize={size * 0.8}
              lineHeight={1.15}
              fontFamily={NOTE_FONT}
              fontStyle="600"
              {...letters(item, color, size * 0.8)}
            />
          </Group>
        )}
      </>
    );
  }
  if (shape === 'note-area') {
    return (
      <>
        <Rect x={-w / 2} y={-d / 2} width={w} height={d} stroke={color} strokeWidth={3} dash={[14, 8]} fill={color} opacity={1} fillEnabled={false} />
        <Rect x={-w / 2} y={-d / 2} width={w} height={d} fill={color} opacity={0.1} />
        {text && <Text text={text} x={-w / 2 + 10} y={-d / 2 + 8} width={w - 20} fontSize={size} fontFamily={NOTE_FONT} fontStyle="600" {...letters(item, color, size)} />}
      </>
    );
  }
  // Text: the box grows to fit however many lines the text wraps to.
  const inner = Math.max(10, w - NOTE_PAD_CM * 2);
  const h = measureNote(text || 'Note', size, inner).h + NOTE_PAD_CM * 2;
  return (
    <>
      <Rect x={-w / 2} y={-h / 2} width={w} height={h} fill={backing ?? 'rgba(0,0,0,0)'} opacity={backing ? 0.55 : 1} cornerRadius={6} />
      <Text text={text || 'Note'} x={-w / 2 + NOTE_PAD_CM} y={-h / 2 + NOTE_PAD_CM} width={inner} align="center" fontSize={size} lineHeight={1.15} fontFamily={NOTE_FONT} fontStyle="600" {...letters(item, color, size)} />
    </>
  );
}

/** A darker version of a #rrggbb colour (hair on the people icons). */
function shade(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1]!, 16);
  const ch = (v: number) => Math.round(v * (1 - amount));
  return `rgb(${ch(n >> 16)}, ${ch((n >> 8) & 255)}, ${ch(n & 255)})`;
}

/** Mouse cursor for the rotate tool: a circular arrow (hotspot in the middle). */
const ROTATE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28"><g fill="none" stroke-linecap="round"><path d="M22 14a8 8 0 1 1-2.3-5.6" stroke="#000" stroke-width="5"/><path d="M22 14a8 8 0 1 1-2.3-5.6" stroke="#fff" stroke-width="2.5"/></g><path d="M23.5 4.5l-.5 6.5-6.5-.5z" fill="#fff" stroke="#000" stroke-width="1"/></svg>',
)}") 14 14, crosshair`;

/** Someone lying down, from above, head up (-y): on their back, or on a side, propped on an elbow. */
function LyingShape({ pose, fill, hair, long, edge }: { pose: Pose; fill: string; hair: string; long: boolean; edge: string }) {
  const limb = (points: number[], width: number, color = fill) => (
    <>
      <Line points={points} stroke={edge} strokeWidth={width + 2.5} lineCap="round" lineJoin="round" />
      <Line points={points} stroke={color} strokeWidth={width} lineCap="round" lineJoin="round" />
    </>
  );
  const legs = shade(fill, 0.4);
  if (pose === 'lying')
    return (
      <>
        {limb([-9, 2, -10, 38, -12, 76], 14, legs)}
        {limb([9, 2, 10, 38, 12, 76], 14, legs)}
        {limb([-19, -49, -26, -26, -26, 0], 9)}
        {limb([19, -49, 26, -26, 26, 0], 9)}
        <Rect x={-19} y={-60} width={38} height={64} cornerRadius={[14, 14, 9, 9]} fill={fill} stroke={edge} strokeWidth={1.5} />
        <Ellipse y={long ? -76 : -78} radiusX={long ? 12.5 : 10.5} radiusY={long ? 14 : 12} fill={hair} />
        <Ellipse y={-74} radiusX={8.5} radiusY={10.5} fill={fill} stroke={edge} strokeWidth={1.5} />
        <Line points={[-2.5, -72, 0, -76, 2.5, -72]} stroke={edge} strokeWidth={1.8} lineCap="round" lineJoin="round" />
      </>
    );
  return (
    <Group scaleX={pose === 'side-right' ? 1 : -1}>
      {limb([0, -2, 9, 36, 0, 74, 8, 82], 13, legs)}
      {limb([-2, -48, 3, -80], 9)}
      <Rect x={-14} y={-58} width={27} height={64} cornerRadius={[12, 12, 11, 11]} fill={fill} stroke={edge} strokeWidth={1.5} />
      {limb([1, -42, 15, -33, 27, -35], 8)}
      <Ellipse x={long ? -3 : -1} y={-65} radiusX={long ? 13 : 11.5} radiusY={long ? 11.5 : 10.5} fill={hair} />
      <Ellipse x={2.5} y={-64} radiusX={9.5} radiusY={9} fill={fill} stroke={edge} strokeWidth={1.5} />
      <Line points={[13, -68, 20, -64, 13, -60]} closed fill={fill} />
    </Group>
  );
}

/** Rotate tool selection: a dashed ring with two curved arrows around the item. */
function RotateRing({ item, scale, color }: { item: Item; scale: number; color: string }) {
  const { w, d, shape } = itemLook(item);
  const px = 1 / scale;
  const r = (shape === 'person' && !isLying(item) ? 26 * ACTOR_SCALE : Math.max(w, d) / 2) + 14 * px;
  const arc = (from: number, to: number) => {
    const pts: number[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = ((from + ((to - from) * i) / 8) * Math.PI) / 180;
      pts.push(Math.sin(a) * r, -Math.cos(a) * r);
    }
    return pts;
  };
  const arrow = { stroke: color, fill: color, strokeWidth: 3 * px, pointerLength: 9 * px, pointerWidth: 9 * px, tension: 0.4 };
  return (
    <Group name="ui-only" x={item.pos.x} y={item.pos.y} listening={false}>
      <Circle radius={r} stroke={color} strokeWidth={1.5 * px} dash={[6 * px, 5 * px]} />
      <Arrow points={arc(20, 70)} {...arrow} />
      <Arrow points={arc(200, 250)} {...arrow} />
    </Group>
  );
}

/** The wall being drawn: placed corners, the next segment to the pointer and its length. */
function WallDraft({
  draft,
  hover,
  hint,
  split,
  closeAt,
  scale,
  colors: c,
}: {
  draft: Vec2[];
  hover: Vec2 | null;
  hint: string | null;
  split: [Vec2, Vec2] | null;
  closeAt: Vec2 | null;
  scale: number;
  colors: CanvasColors;
}) {
  const px = 1 / scale;
  const pts = hover && draft.length ? [...draft, hover] : draft;
  const last = draft[draft.length - 1];
  const len = hover && last ? Math.hypot(hover.x - last.x, hover.y - last.y) : 0;
  return (
    <Group name="ui-only" listening={false}>
      {pts.length > 1 && (
        <Line points={pts.flatMap((q) => [q.x, q.y])} stroke={c.select} strokeWidth={DEFAULT_WALL_CM} opacity={0.55} lineCap="square" lineJoin="miter" />
      )}
      {draft.map((q, i) => (
        <Circle key={i} x={q.x} y={q.y} radius={5 * px} fill={c.select} />
      ))}
      {closeAt && <Circle x={closeAt.x} y={closeAt.y} radius={13 * px} stroke={c.select} strokeWidth={3 * px} />}
      {hover && split && <Dims seg={split} parts={split.map((end) => [hover, end] as [Vec2, Vec2])} scale={scale} colors={c} />}
      {hover && hint && (
        <>
          <Circle x={hover.x} y={hover.y} radius={9 * px} stroke={c.select} strokeWidth={2 * px} />
          <Text x={hover.x + 14 * px} y={hover.y - 22 * px} text={hint} fontSize={13 * px} fontStyle="bold" fill={c.select} />
        </>
      )}
      {hover && <Circle x={hover.x} y={hover.y} radius={4 * px} stroke={c.select} strokeWidth={2 * px} />}
      {hover && last && len > 1 && (
        <Text
          x={(hover.x + last.x) / 2 + 10 * px}
          y={(hover.y + last.y) / 2 + 10 * px}
          text={dist(len, 2)}
          fontSize={13 * px}
          fontFamily="'IBM Plex Mono', monospace"
          fill={c.label}
        />
      )}
    </Group>
  );
}

/**
 * Measured parts along a wall segment `seg`: a line per part with its length beside it, pushed
 * off the wall to one side. Used when adding a corner and when moving or resizing doors and windows.
 */
function Dims({
  seg,
  parts,
  flip = [],
  scale,
  colors: c,
}: {
  seg: [Vec2, Vec2];
  parts: [Vec2, Vec2][];
  /** Parts whose label goes on the other side of the wall (so short neighbours don't overlap). */
  flip?: number[];
  scale: number;
  colors: CanvasColors;
}) {
  const px = 1 / scale;
  const segLen = Math.hypot(seg[1].x - seg[0].x, seg[1].y - seg[0].y) || 1;
  const nx = -(seg[1].y - seg[0].y) / segLen;
  const ny = (seg[1].x - seg[0].x) / segLen;
  const off = 22 * px;
  return (
    <Group name="ui-only" listening={false}>
      {parts.map(([from, to], i) => {
        const len = Math.hypot(to.x - from.x, to.y - from.y);
        if (len < 1) return null;
        const side = flip.includes(i) ? -1 : 1;
        return (
          <Group key={i}>
            <Line points={[from.x, from.y, to.x, to.y]} stroke={c.select} strokeWidth={2 * px} />
            <Circle x={from.x} y={from.y} radius={3.5 * px} fill={c.select} />
            <Circle x={to.x} y={to.y} radius={3.5 * px} fill={c.select} />
            <Text
              x={(from.x + to.x) / 2 + nx * off * side - 30 * px}
              y={(from.y + to.y) / 2 + ny * off * side - 7 * px}
              width={60 * px}
              align="center"
              text={dist(len, 2)}
              fontSize={13 * px}
              fontFamily="'IBM Plex Mono', monospace"
              fill={c.label}
            />
          </Group>
        );
      })}
    </Group>
  );
}

/** Measurements for a door or window at `center`, `w` wide, in wall segment `seg`: corner → edge, its width, edge → corner. */
function OpeningDims({ seg, center, w, scale, colors }: { seg: [Vec2, Vec2]; center: Vec2; w: number; scale: number; colors: CanvasColors }) {
  const [a, b] = seg;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  const e1 = { x: center.x - (u.x * w) / 2, y: center.y - (u.y * w) / 2 };
  const e2 = { x: center.x + (u.x * w) / 2, y: center.y + (u.y * w) / 2 };
  return <Dims seg={seg} parts={[[a, e1], [e1, e2], [e2, b]]} flip={[1]} scale={scale} colors={colors} />;
}

/** Doors, top down, centred, along x; the swing side is -y. */
function DoorShape({ style, w, d, c }: { style: string; w: number; d: number; c: CanvasColors }) {
  const hw = w / 2;
  const hd = Math.max(d, 6) / 2;
  const gap = <Rect x={-hw} y={-hd} width={w} height={hd * 2} fill={c.canvas} />;
  const jambs = (
    <>
      <Line points={[-hw, -hd, -hw, hd]} stroke={c.set} strokeWidth={3} />
      <Line points={[hw, -hd, hw, hd]} stroke={c.set} strokeWidth={3} />
    </>
  );
  const leaf = { stroke: c.label, strokeWidth: 3 };
  const swing = { stroke: c.label, strokeWidth: 1.2, dash: [6, 5], opacity: 0.7 };
  switch (style) {
    case 'double':
      return (
        <>
          {gap}
          {jambs}
          <Line points={[-hw, -hd, -hw, -hd - hw]} {...leaf} />
          <Line points={[hw, -hd, hw, -hd - hw]} {...leaf} />
          <Arc x={-hw} y={-hd} innerRadius={hw} outerRadius={hw} angle={90} rotation={-90} {...swing} />
          <Arc x={hw} y={-hd} innerRadius={hw} outerRadius={hw} angle={90} rotation={180} {...swing} />
        </>
      );
    case 'sliding':
      return (
        <>
          {gap}
          {jambs}
          <Rect x={-hw} y={-4} width={w * 0.55} height={4} fill={c.label} />
          <Rect x={hw - w * 0.55} y={0} width={w * 0.55} height={4} fill={c.label} />
        </>
      );
    case 'pocket':
      return (
        <>
          {gap}
          {jambs}
          <Rect x={hw} y={-hd + 2} width={w * 0.9} height={hd * 2 - 4} stroke={c.label} strokeWidth={1} dash={[5, 4]} opacity={0.7} />
          <Rect x={-hw * 0.3} y={-2} width={hw * 1.3 + w * 0.4} height={4} fill={c.label} />
        </>
      );
    case 'bifold':
      return (
        <>
          {gap}
          {jambs}
          <Line points={[-hw, -hd, -hw + w * 0.15, -hd - w * 0.22, -hw + w * 0.3, -hd]} {...leaf} lineJoin="round" />
          <Line points={[hw, -hd, hw - w * 0.15, -hd - w * 0.22, hw - w * 0.3, -hd]} {...leaf} lineJoin="round" />
        </>
      );
    case 'barn':
      return (
        <>
          {gap}
          {jambs}
          <Line points={[-hw - 10, -hd - 7, hw + w, -hd - 7]} stroke={c.set} strokeWidth={1.5} />
          <Rect x={-hw + w * 0.45} y={-hd - 12} width={w * 1.05} height={6} fill={c.label} />
        </>
      );
    case 'garage':
      return (
        <>
          {gap}
          {jambs}
          <Rect x={-hw} y={-2} width={w} height={4} fill={c.label} opacity={0.8} />
          <Rect x={-hw} y={hd} width={w} height={w * 0.75} stroke={c.label} strokeWidth={1.2} dash={[8, 6]} opacity={0.6} />
        </>
      );
    default: // single
      return (
        <>
          {gap}
          {jambs}
          <Line points={[-hw, -hd, -hw, -hd - w]} {...leaf} />
          <Arc x={-hw} y={-hd} innerRadius={w} outerRadius={w} angle={90} rotation={-90} {...swing} />
        </>
      );
  }
}

/** Windows, top down, centred, along x; the outside is -y. */
function WindowShape({ style, w, d, c }: { style: string; w: number; d: number; c: CanvasColors }) {
  const hw = w / 2;
  const hd = Math.max(d, 6) / 2;
  const frame = <Rect x={-hw} y={-hd} width={w} height={hd * 2} fill={c.canvas} stroke={c.set} strokeWidth={2} />;
  const glass = { stroke: c.label, strokeWidth: 2 };
  const swing = { stroke: c.label, strokeWidth: 1.2, dash: [5, 4], opacity: 0.7 };
  switch (style) {
    case 'casement':
      return (
        <>
          {frame}
          <Line points={[-hw, 0, hw, 0]} {...glass} />
          <Arc x={-hw} y={-hd} innerRadius={w} outerRadius={w} angle={90} rotation={-90} {...swing} />
        </>
      );
    case 'double-casement':
      return (
        <>
          {frame}
          <Line points={[-hw, 0, hw, 0]} {...glass} />
          <Arc x={-hw} y={-hd} innerRadius={hw} outerRadius={hw} angle={90} rotation={-90} {...swing} />
          <Arc x={hw} y={-hd} innerRadius={hw} outerRadius={hw} angle={90} rotation={180} {...swing} />
        </>
      );
    case 'sliding':
      return (
        <>
          {frame}
          <Line points={[-hw, -2, -hw + w * 0.55, -2]} {...glass} />
          <Line points={[hw - w * 0.55, 2, hw, 2]} {...glass} />
        </>
      );
    case 'picture':
      return (
        <>
          <Rect x={-hw} y={-hd} width={w} height={hd * 2} fill={c.canvas} stroke={c.set} strokeWidth={3.5} />
          <Line points={[-hw, 0, hw, 0]} stroke={c.label} strokeWidth={3} />
        </>
      );
    case 'bay': {
      const out = [-hw, -hd, -hw + w * 0.2, -hd - w * 0.25, hw - w * 0.2, -hd - w * 0.25, hw, -hd];
      return (
        <>
          {frame}
          <Line points={out} stroke={c.set} strokeWidth={hd * 2} lineJoin="miter" />
          <Line points={out} {...glass} lineJoin="miter" />
        </>
      );
    }
    case 'floor-to-ceiling':
      return (
        <>
          {frame}
          <Line points={[-hw, 0, hw, 0]} {...glass} />
          {[-0.25, 0, 0.25].map((f) => (
            <Line key={f} points={[f * w, -hd, f * w, hd]} stroke={c.set} strokeWidth={3} />
          ))}
        </>
      );
    default: // standard
      return (
        <>
          {frame}
          <Line points={[-hw, 0, hw, 0]} {...glass} />
        </>
      );
  }
}

/** Furniture and props, top down, front (-y) up. */
function PropShape({ style, w, d, c }: { style: string; w: number; d: number; c: CanvasColors }) {
  const hw = w / 2;
  const hd = d / 2;
  const base = { fill: c.prop };
  const detail = { stroke: c.canvas, strokeWidth: 2, opacity: 0.8 };
  const green = c.chroma;
  switch (style) {
    case 'table':
      return (
        <>
          <Rect x={-hw} y={-hd} width={w} height={d} cornerRadius={3} {...base} />
          <Rect x={-hw + 6} y={-hd + 6} width={w - 12} height={d - 12} cornerRadius={2} {...detail} />
        </>
      );
    case 'round-table':
      return (
        <>
          <Circle radius={hw} {...base} />
          <Circle radius={hw - 7} {...detail} />
        </>
      );
    case 'desk':
      return <Rect x={-hw} y={-hd} width={w} height={d} cornerRadius={2} {...base} />;
    case 'chair':
      return (
        <>
          <Rect x={-hw * 0.85} y={-hd * 0.85} width={w * 0.85} height={d * 0.75} cornerRadius={4} {...base} />
          <Rect x={-hw} y={hd - d * 0.22} width={w} height={d * 0.22} cornerRadius={3} {...base} />
        </>
      );
    case 'office-chair':
      return (
        <>
          {[0, 72, 144, 216, 288].map((a) => {
            const r = (a * Math.PI) / 180;
            return <Line key={a} points={[0, 0, Math.sin(r) * hw, -Math.cos(r) * hw]} stroke={c.prop} strokeWidth={4} lineCap="round" />;
          })}
          <Circle radius={hw * 0.6} {...base} />
          <Arc innerRadius={hw * 0.55} outerRadius={hw * 0.8} angle={140} rotation={20} {...base} />
        </>
      );
    case 'armchair':
    case 'sofa': {
      const arm = Math.min(w * 0.14, 22);
      const back = d * 0.25;
      return (
        <>
          <Rect x={-hw} y={-hd} width={w} height={d} cornerRadius={8} {...base} />
          <Rect x={-hw} y={hd - back} width={w} height={back} cornerRadius={6} fill={c.grip} opacity={0.35} />
          <Rect x={-hw} y={-hd} width={arm} height={d} cornerRadius={6} fill={c.grip} opacity={0.35} />
          <Rect x={hw - arm} y={-hd} width={arm} height={d} cornerRadius={6} fill={c.grip} opacity={0.35} />
          {style === 'sofa' && <Line points={[0, -hd + 4, 0, hd - back]} {...detail} />}
        </>
      );
    }
    case 'stool':
      return <Circle radius={hw} {...base} />;
    case 'product':
      return (
        <>
          <Circle radius={hw} {...base} />
          <Circle radius={hw * 0.45} {...detail} strokeWidth={Math.min(2, hw * 0.2)} />
        </>
      );
    case 'bench':
      return (
        <>
          <Rect x={-hw} y={-hd} width={w} height={d} cornerRadius={3} {...base} />
          <Line points={[-hw + 6, 0, hw - 6, 0]} {...detail} />
        </>
      );
    case 'bed': {
      const pillows = w > 120 ? 2 : 1;
      const pw = (w - 16 - (pillows - 1) * 8) / pillows;
      return (
        <>
          <Rect x={-hw} y={-hd} width={w} height={d} cornerRadius={4} {...base} />
          {Array.from({ length: pillows }, (_, i) => (
            <Rect key={i} x={-hw + 8 + i * (pw + 8)} y={-hd + 8} width={pw} height={d * 0.16} cornerRadius={6} fill={c.label} opacity={0.75} />
          ))}
          <Rect x={-hw} y={-hd + d * 0.3} width={w} height={d * 0.7} cornerRadius={4} fill={c.grip} opacity={0.3} />
        </>
      );
    }
    case 'cabinet':
      return (
        <>
          <Rect x={-hw} y={-hd} width={w} height={d} cornerRadius={2} {...base} />
          <Line points={[0, -hd, 0, hd]} {...detail} />
          <Line points={[-hw, -hd + 3, hw, -hd + 3]} stroke={c.grip} strokeWidth={3} />
        </>
      );
    case 'shelf':
      return (
        <>
          <Rect x={-hw} y={-hd} width={w} height={d} {...base} />
          {[-1 / 6, 1 / 6].map((f) => (
            <Line key={f} points={[f * w * 1.5, -hd, f * w * 1.5, hd]} {...detail} />
          ))}
        </>
      );
    case 'tv':
      return (
        <>
          <Rect x={-hw} y={-hd} width={w} height={d} cornerRadius={2} {...base} />
          <Rect x={-hw * 0.9} y={-hd - 2} width={w * 0.9} height={5} fill={c.grip} />
        </>
      );
    case 'counter':
      return (
        <>
          <Rect x={-hw} y={-hd} width={w} height={d} {...base} />
          <Rect x={-hw + w * 0.15} y={-hd + 10} width={w * 0.22} height={d - 20} cornerRadius={6} {...detail} />
          {[0, 1, 2, 3].map((i) => (
            <Circle key={i} x={hw - w * 0.32 + (i % 2) * w * 0.12} y={-hd + d * 0.32 + Math.floor(i / 2) * d * 0.36} radius={Math.min(d * 0.13, 9)} {...detail} />
          ))}
        </>
      );
    case 'fridge':
      return (
        <>
          <Rect x={-hw} y={-hd} width={w} height={d} cornerRadius={3} fill={c.label} opacity={0.8} />
          <Line points={[-hw, -hd + 6, hw, -hd + 6]} stroke={c.prop} strokeWidth={3} />
        </>
      );
    case 'plant':
      return (
        <>
          {[0, 60, 120, 180, 240, 300].map((a) => {
            const r = (a * Math.PI) / 180;
            return <Ellipse key={a} x={Math.sin(r) * hw * 0.5} y={-Math.cos(r) * hw * 0.5} radiusX={hw * 0.3} radiusY={hw * 0.5} rotation={a} fill={green} opacity={0.8} />;
          })}
          <Circle radius={hw * 0.3} fill={c.prop} />
        </>
      );
    case 'tree':
      return (
        <>
          {[0, 72, 144, 216, 288].map((a) => {
            const r = (a * Math.PI) / 180;
            return <Circle key={a} x={Math.sin(r) * hw * 0.4} y={-Math.cos(r) * hw * 0.4} radius={hw * 0.55} fill={green} opacity={0.45} />;
          })}
          <Circle radius={hw * 0.12} fill={c.grip} opacity={0.7} />
        </>
      );
    case 'car':
      return (
        <>
          <Rect x={-hw} y={-hd} width={w} height={d} cornerRadius={w * 0.22} {...base} />
          <Rect x={-hw + w * 0.12} y={-hd + d * 0.22} width={w * 0.76} height={d * 0.14} cornerRadius={8} fill={c.grip} opacity={0.6} />
          {[-1, 1].map((s) => (
            <Rect key={s} x={s * wheelAt(w, d).x - 25} y={-(wheelAt(w, d).ahead - WHEEL.ahead) - 22} width={50} height={56} cornerRadius={9} fill={c.grip} opacity={0.28} />
          ))}
          <Rect x={-w / 2 + 16} y={backSeat(w, d).back - 22} width={w - 32} height={56} cornerRadius={9} fill={c.grip} opacity={0.28} />
          <Circle x={wheelAt(w, d).x} y={-wheelAt(w, d).ahead} radius={WHEEL.r} scaleY={0.55} stroke={c.grip} strokeWidth={3} opacity={0.8} />
          <Rect x={-hw + w * 0.14} y={hd - d * 0.24} width={w * 0.72} height={d * 0.1} cornerRadius={8} fill={c.grip} opacity={0.6} />
          <Rect x={-hw - 8} y={-hd + d * 0.3} width={10} height={14} cornerRadius={3} {...base} />
          <Rect x={hw - 2} y={-hd + d * 0.3} width={10} height={14} cornerRadius={3} {...base} />
        </>
      );
    case 'piano':
      return (
        <>
          <Rect x={-hw} y={-hd} width={w} height={d} cornerRadius={3} fill={c.grip} opacity={0.85} />
          <Rect x={-hw + 6} y={-hd} width={w - 12} height={d * 0.3} fill={c.label} />
          {Array.from({ length: 12 }, (_, i) => (
            <Line key={i} points={[-hw + 6 + ((i + 1) * (w - 12)) / 13, -hd, -hw + 6 + ((i + 1) * (w - 12)) / 13, -hd + d * 0.3]} stroke={c.grip} strokeWidth={1} />
          ))}
        </>
      );
    default:
      return <Rect x={-hw} y={-hd} width={w} height={d} cornerRadius={4} {...base} />;
  }
}

/** A light meter's screen on the plan, in screen pixels (Sekonic-style: settings, big T-stop, light level, stop scale). */
function MeterCard({ r, title }: { r: Reading; title?: string }) {
  const { w, h } = METER_CARD;
  const f = meterFace(r, title);
  const { big } = f;
  const bigW = textWidth(big, "600 {px}px 'Barlow Semi Condensed', sans-serif", 28);
  const bar = { x: 8, y: h - 26, w: w - 16, h: 9 };
  const seg = bar.w / (SCALE_STOPS.length - 1);
  return (
    <Group>
      <Rect width={w} height={h} cornerRadius={9} fill="#121316" stroke="#34373d" strokeWidth={1} shadowColor="#000" shadowBlur={10} shadowOpacity={0.35} />
      <Text x={8} y={6} width={w - 16} text={f.title} fontSize={9.5} fontFamily="'IBM Plex Mono', monospace" fill="#a3a8ae" wrap="none" ellipsis />
      <Text x={8} y={24} text="T" fontSize={12} fontStyle="600" fontFamily="'Barlow Semi Condensed', sans-serif" fill="#e8e6e2" />
      <Text x={20} y={16} text={big} fontSize={28} fontStyle="600" fontFamily="'Barlow Semi Condensed', sans-serif" fill="#ffffff" />
      {f.frac && <Text x={22 + bigW} y={28} text={f.frac} fontSize={15} fontStyle="600" fontFamily="'Barlow Semi Condensed', sans-serif" fill="#ffffff" />}
      <Text x={w - 8 - 80} y={21} width={80} align="right" text={f.level} fontSize={11} fontFamily="'IBM Plex Mono', monospace" fill="#e8e6e2" />
      <Text x={w - 8 - 80} y={36} width={80} align="right" text="approx." fontSize={8.5} fontStyle="italic" fontFamily="'IBM Plex Mono', monospace" fill="#8d9298" />
      {SCALE_STOPS.slice(0, -1).map((_, k) => (
        <Rect key={k} x={bar.x + k * seg} y={bar.y} width={seg - 0.5} height={bar.h} fill={scaleColor(k)} />
      ))}
      {SCALE_STOPS.map((s, k) =>
        k % 2 === 0 ? <Text key={s} x={bar.x + k * seg - 10} y={bar.y + bar.h + 2} width={20} align="center" text={s} fontSize={7.5} fontFamily="'IBM Plex Mono', monospace" fill="#a3a8ae" /> : null,
      )}
      {f.needle !== null && <Rect x={bar.x + f.needle * seg - 1.5} y={bar.y - 3} width={3} height={bar.h + 6} cornerRadius={1} fill="#ffffff" stroke="#121316" strokeWidth={1} />}
    </Group>
  );
}

/** The photo or drawing being traced over, under everything else. */
function TracedPicture({ trace: t }: { trace: Trace }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let alive = true;
    void getImage(t.imageId).then((data) => {
      if (!data || !alive) return;
      const i = new Image();
      i.onload = () => alive && setImg(i);
      i.src = data;
    });
    return () => {
      alive = false;
    };
  }, [t.imageId]);
  if (!img) return null;
  const h = t.widthCm * t.ratio;
  return <Picture name="traced" image={img} x={t.pos.x} y={t.pos.y} width={t.widthCm} height={h} offsetX={t.widthCm / 2} offsetY={h / 2} rotation={t.rotationDeg} opacity={t.opacity} />;
}

/** Bottom-left of the plan (and of exports): a north arrow (with the sun when it's on) and a scale bar. */
function PlanCorner({ told, raise, view: drawnAt, height, colors: c, sun }: { told: MutableRefObject<((v: View | null) => void) | null>; /** Above the selection's buttons, px. */ raise: number; view: View; height: number; colors: CanvasColors; sun?: { azimuthDeg: number } }) {
  // While the plan is moved by finger the stage stays as it was drawn, and only the scale goes along.
  const [scale, setScale] = useState<number | null>(null);
  useEffect(() => {
    told.current = (v) => setScale(v && v.scale !== drawnAt.scale ? v.scale : null);
  });
  const view = { ...drawnAt, scale: scale ?? drawnAt.scale };
  let cm = scaleSteps().at(-1)!;
  for (const v of scaleSteps()) {
    if (v * view.scale >= 60) {
      cm = v;
      break;
    }
  }
  const px = cm * view.scale;
  const label = scaleLabel(cm);
  const r = 20;
  const sunAt = sun ? { x: Math.sin((sun.azimuthDeg * Math.PI) / 180) * r, y: -Math.cos((sun.azimuthDeg * Math.PI) / 180) * r } : null;
  return (
    <Group name="plan-corner" offsetY={raise} x={(16 - drawnAt.x) / drawnAt.scale} y={(height - 16 - drawnAt.y) / drawnAt.scale} scaleX={1 / drawnAt.scale} scaleY={1 / drawnAt.scale} listening={false}>
      {/* North: the top of the plan. */}
      <Group x={r + 2} y={-r - 40}>
        <Circle radius={r} fill={c.labelBg} stroke={c.label} strokeWidth={1} opacity={0.9} />
        <Line points={[0, -r + 4, 6, 6, 0, 2, -6, 6]} closed fill={c.label} />
        <Text x={-10} y={-r - 16} width={20} align="center" text="N" fontSize={12} fontStyle="700" fontFamily="'Barlow Semi Condensed', sans-serif" fill={c.label} />
        {sunAt && <Circle x={sunAt.x} y={sunAt.y} radius={5} fill="#f5c04a" stroke={c.labelBg} strokeWidth={1.5} />}
      </Group>
      {/* Scale: two halves, light and dark. */}
      <Group y={-8}>
        <Rect width={px} height={6} fill={c.labelBg} stroke={c.label} strokeWidth={1} />
        <Rect width={px / 2} height={6} fill={c.label} />
        <Text y={-15} text="0" fontSize={11} fontFamily="'IBM Plex Mono', monospace" fill={c.label} />
        <Text x={px - 60} y={-15} width={60} align="right" text={label} fontSize={11} fontFamily="'IBM Plex Mono', monospace" fill={c.label} />
      </Group>
    </Group>
  );
}

const attachRadiusCm = (i: Item) => Math.max(20, Math.max(itemLook(i).w, itemLook(i).d) / 2);

/** The item at `at` (plan cm) that `child` could hang on: any category, walls by their line; `tolCm` of slack. */
export function findAttachTarget(child: Item, at: Vec2, all: readonly Item[], tolCm: number): Item | null {
  let best: { item: Item; d: number } | null = null;
  for (const o of all) {
    if (o.hidden || !canAttach(child, o, all)) continue;
    let d: number;
    if (o.wall) {
      const t = (o.wall.thicknessCm ?? DEFAULT_WALL_CM) / 2;
      d = Math.min(...wallSegments(o).map(([a, b]) => distToSegment(at, a, b))) - t;
    } else d = Math.hypot(at.x - o.pos.x, at.y - o.pos.y) - attachRadiusCm(o) * 0.8;
    if (d <= tolCm && (!best || d < best.d)) best = { item: o, d };
  }
  return best?.item ?? null;
}

/**
 * Someone watching a monitor: a person in the camera colour, turned to face `look` (in the
 * item's frame; straight up when not given), optionally wearing headphones.
 */
function viewerShape(x: number, y: number, c: CanvasColors, scale = PERSON_SCALE, look?: Vec2, headphones = false) {
  const turn = look ? aimAt({ x, y }, look) : 0;
  return (
    <Group key={x} x={x} y={y} scaleX={scale} scaleY={scale} rotation={turn}>
      <Rect x={-22} y={-10} width={44} height={20} cornerRadius={10} fill={c.camera} opacity={0.85} />
      <Circle radius={9} fill={c.camera} stroke={c.canvas} strokeWidth={2} />
      <Line points={[-4, -11, 0, -18, 4, -11]} closed fill={c.camera} />
      {headphones && (
        <>
          {/* Band over the crown, ear cups on both sides. */}
          <Arc angle={180} rotation={0} innerRadius={8.5} outerRadius={11} fill={c.grip} />
          <Rect x={-13} y={-4.5} width={5} height={9} cornerRadius={2} fill={c.grip} stroke={c.canvas} strokeWidth={0.8} />
          <Rect x={8} y={-4.5} width={5} height={9} cornerRadius={2} fill={c.grip} stroke={c.canvas} strokeWidth={0.8} />
        </>
      )}
    </Group>
  );
}

/**
 * Drawing order on the plan, bottom to top: marked areas, walls, doors and windows, set pieces
 * and furniture, people, then lights, grip and camera gear (always on top of the actors), then notes.
 */
export function drawLayer(i: Item): number {
  const shape = itemLook(i).shape;
  if (shape === 'note-area') return 0;
  if (isRug(i)) return 0.5; // everything stands on it
  if (isBackdrop(i)) return 0.4; // and on its paper
  if (i.wall) return 1;
  if (i.inWall) return 2;
  if (i.kind === 'note') return 9;
  if (i.kind === 'person') return 4;
  if (isMeter(i)) return 8;
  // Cameras sit on top of everything they ride on (dolly, crane) and of grip.
  if (i.kind === 'camera') return 7;
  if (i.kind === 'light' || i.kind === 'modifier') return 6;
  if (i.kind === 'grip' || modeOf(i) === 'camera') return 5; // grip, dollies, cranes, monitors
  return 3; // set pieces, furniture, props
}

/** Distance from `p` to the segment a–b. */
function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

let measureCtx: CanvasRenderingContext2D | null = null;
/** Width of a line of text in plan units (`font` has {px} for the size). */
function textWidth(text: string, font: string, size: number): number {
  if (!text) return 0;
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) return text.length * size * 0.5;
  measureCtx.font = font.replace('{px}', '100');
  return (measureCtx.measureText(text).width / 100) * size;
}

function labelOffset(item: Item): number {
  if (itemLook(item).shape === 'person' && !isLying(item)) return 18 * ACTOR_SCALE;
  // Just below the lowest point of the item as turned (a light's softbox included).
  return Math.max(18, Math.max(...turnedCorners(item).map((q) => q.y)) + 8);
}

/** Grid lines for the visible area: 50 cm squares, stronger every 1 m and 5 m (or 1, 2 and 10 feet). */
/** The part of the plan the canvas being drawn on shows (also for one that shows more than the screen). */
function shownOn(ctx: Konva.Context) {
  const n = ctx._context;
  const back = n.getTransform().inverse();
  const [a, b] = [back.transformPoint(new DOMPoint(0, 0)), back.transformPoint(new DOMPoint(n.canvas.width, n.canvas.height))];
  return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
}
function ground(ctx: Konva.Context, color: string) {
  const { x0, y0, x1, y1 } = shownOn(ctx);
  ctx.setAttr('fillStyle', color);
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
}
function drawGrid(ctx: Konva.Context, scale: number, c: CanvasColors) {
  const { x0, y0, x1, y1 } = shownOn(ctx);
  // Skip lines that would be closer than ~6px on screen.
  // Counted in squares, so the stronger lines fall right whatever a square is.
  const cell = gridCm();
  let step = 1;
  while (step * cell * scale < 6) step *= step === 1 ? 2 : 5;
  const n = ctx._context;
  n.save();
  const lines = (from: number, to: number, draw: (at: number) => void) => {
    for (let k = Math.floor(from / cell / step) * step; k * cell <= to; k += step) {
      const major = k % 10 === 0;
      const meter = k % 2 === 0;
      n.strokeStyle = k === 0 ? c.origin : meter ? c.gridMajor : c.gridMinor;
      n.lineWidth = (major ? 1.5 : 1) / scale;
      n.globalAlpha = meter && !major ? 0.6 : 1;
      n.beginPath();
      draw(k * cell);
      n.stroke();
    }
  };
  lines(x0, x1, (x) => {
    n.moveTo(x, y0);
    n.lineTo(x, y1);
  });
  lines(y0, y1, (y) => {
    n.moveTo(x0, y);
    n.lineTo(x1, y);
  });
  n.restore();
}

/** Stands on the plan: a grey that shows on light and dark. */
const STAND_GREY = '#7f868e';

/** A stand from above: three legs and its top, with an arm to `arm`. */
function PlanStand({ x, y, r, color, arm }: { x: number; y: number; r: number; color: string; arm?: [number, number] }) {
  return (
    <>
      {[90, 210, 330].map((a) => {
        const q = (a * Math.PI) / 180;
        return <Line key={a} points={[x, y, x + Math.cos(q) * r, y + Math.sin(q) * r]} stroke={color} strokeWidth={3} lineCap="round" opacity={0.75} />;
      })}
      {arm && <Line points={[x, y, ...arm]} stroke={color} strokeWidth={3} lineCap="round" />}
      <Circle x={x} y={y} radius={4.5} fill={color} />
    </>
  );
}

/** Simple top-down symbols, drawn at real size facing up (-y). */
/** Kept: a new list on every render would have the outline's pixels read and coloured again each time. */
const TINT = [Konva.Filters.RGBA];

/** The crane dolly's arm from above: out to the camera's head, the weights behind. `arm`: as seen from the dolly. */
function CraneArm({ id, arm, c }: { id?: string; arm: { deg: number; cm: number }; c: CanvasColors }) {
  return (
    <Group id={id} rotation={arm.deg} scaleY={arm.cm / ARM_CM} listening={false}>
      <Rect x={-5} y={-ARM_CM} width={10} height={ARM_CM + 40} cornerRadius={2} fill={c.camera} stroke={c.canvas} strokeWidth={1.5} />
      <Rect x={-11} y={34} width={22} height={16} cornerRadius={2} fill={c.camera} stroke={c.canvas} strokeWidth={1.5} />
      <Circle radius={10} fill={c.camera} stroke={c.canvas} strokeWidth={2} />
      <Circle y={-ARM_CM} radius={9} fill={c.canvas} stroke={c.camera} strokeWidth={3} />
    </Group>
  );
}

export function ItemShape({
  item,
  actors,
  colors,
  bodyOnly,
  muted,
  tone,
  standless,
}: {
  item: Item;
  actors: readonly Actor[];
  colors: CanvasColors;
  /** Without the stands it comes with. */
  standless?: boolean;
  /** Leave out the camera's angle-of-view cone (for the selection outline). */
  bodyOnly?: boolean;
  /** Greyed out: not in the category being edited. */
  muted?: boolean;
  /** Sitting on this many items of its own kind: drawn in a shifted shade so it doesn't vanish into them. */
  tone?: number;
}) {
  const c = muted ? mutedColors(tonedColors(colors, tone ?? 0)) : tonedColors(colors, tone ?? 0);
  const { shape, w, d } = itemLook(item);
  const hw = w / 2;
  const hd = d / 2;
  if (item.kind === 'light') {
    return (
      // Not part of tap detection: the item's hit pad (its box, a bit bigger) catches taps, so
      // the many small parts of the drawing needn't be redrawn into the hit map every frame.
      <Group listening={false}>
        <FixtureShape item={item} w={w} d={d} c={c} muted={muted} glow={!bodyOnly} />
        <ModifierShapes item={item} front={modifierFront(shape, d)} lightW={w} c={c} muted={muted} glow={!bodyOnly} />
      </Group>
    );
  }
  const cloth = flagCloth(item);
  const on = gripStands(item);
  if (on && !standless)
    return (
      <>
        {/* The stands it comes with: one behind it (beside a flag), or one at each side. */}
        {on.count === 2 ? (
          <>
            <PlanStand x={-hw - 6} y={0} r={55} color={STAND_GREY} />
            <PlanStand x={hw + 6} y={0} r={55} color={STAND_GREY} />
          </>
        ) : (
          <PlanStand
            x={(cloth ? flagPin(cloth).x + (cloth.out ? ARM_OUT_CM : 0) : 0) + (cloth?.out ? 0 : ARM_BESIDE_CM)}
            y={cloth ? (cloth.floppy && cloth.deg === 90 ? 8 : 0) + (cloth.out ? 7 : 0) : 9}
            r={38}
            color={STAND_GREY}
            arm={cloth ? [flagPin(cloth).x - (cloth.deg === 90 ? 0 : 10), cloth.floppy && cloth.deg === 90 ? 6 : 0] : undefined}
          />
        )}
        <ItemShape item={item} actors={actors} colors={colors} muted={muted} tone={tone} bodyOnly={bodyOnly} standless />
      </>
    );
  if (cloth) {
    // Its cloth, however it's framed (just black for a solid); a floppy lying down shows its lean.
    const t = Math.max(d, 6);
    const look = FABRIC_FILL[cloth.kind];
    const fill = muted ? c.grip : look.fill;
    if (cloth.kind !== 'black') {
      // A net or silk in its coloured binding.
      const edge = cloth.binding && !muted ? BINDING[cloth.binding] : c.grip;
      return (
        <>
          <Rect x={-hw} y={-t / 2} width={w} height={t} fill={fill} opacity={cloth.double ? 0.65 : look.opacity} />
          <Rect x={-hw} y={-t / 2} width={w} height={t} stroke={edge} strokeWidth={cloth.binding ? 2.5 : 1} />
        </>
      );
    }
    if (cloth.floppy && cloth.deg === 0)
      return (
        <>
          <Rect x={0} y={-t / 2} width={hw} height={t} fill={fill} />
          <Rect x={0} y={0} offsetX={hw} offsetY={t / 2} width={hw} height={t} rotation={FLOPPY_LEAN_DEG} fill={fill} />
        </>
      );
    if (cloth.floppy && cloth.deg === 90)
      // Hanging: the frame leans out over the flap, so there are two edges to see, joined at the ends.
      return (
        <>
          <Rect x={-hw} y={-t / 2 - 7} width={w} height={t} fill={fill} />
          <Rect x={-hw + 2} y={t / 2 - 2} width={w - 4} height={3.5} fill={fill} />
          <Line points={[-hw + 1, -4, -hw + 3, t / 2]} stroke={fill} strokeWidth={1.5} />
          <Line points={[hw - 1, -4, hw - 3, t / 2]} stroke={fill} strokeWidth={1.5} />
        </>
      );
    return <Rect x={-hw} y={-t / 2} width={w} height={t} fill={fill} />;
  }
  switch (shape) {
    case 'goal-post':
      return (
        <>
          <PlanStand x={-hw} y={0} r={62} color={STAND_GREY} />
          <PlanStand x={hw} y={0} r={62} color={STAND_GREY} />
          <Rect x={-hw - 12} y={-4} width={w + 24} height={8} cornerRadius={4} fill={c.label} stroke={c.grip} strokeWidth={1.5} />
          {[-hw, hw].map((x) => (
            <Rect key={x} x={x - 7} y={-8} width={14} height={16} cornerRadius={3} fill={c.grip} />
          ))}
        </>
      );
    case 'backdrop': {
      // The paper out on the floor, the roll over it, and the bar from stand to stand.
      const b = backdropOf(item);
      const half = b.w / 2;
      const end = half + BAR_PAST_CM + 5;
      const fill = muted ? c.grip : b.color;
      return (
        <>
          {b.paper && b.sweep > 0 && <Rect x={-half} y={0} width={b.w} height={b.sweep} fill={fill} opacity={muted ? 0.25 : 0.55} stroke="#000" strokeWidth={1} />}
          {barStands(b.w).map((x) => (
            <PlanStand key={x} x={x} y={Math.abs(x) > half ? 0 : -14} r={45} color={STAND_GREY} />
          ))}
          <Rect x={-end} y={-2} width={end * 2} height={4} cornerRadius={2} fill={c.grip} />
          {b.paper && <Rect x={-half} y={-6} width={b.w} height={12} cornerRadius={2} fill={fill} stroke={c.label} strokeWidth={1.2} />}
        </>
      );
    }
    case 'mirror': {
      // Mirror board seen edge on: the silvered face at the front (it reflects that way), dark back.
      const t = Math.max(d, 4);
      return (
        <>
          <Rect x={-hw} y={-t / 2} width={w} height={t} fill="#4a4f57" cornerRadius={1} />
          <Rect x={-hw} y={-t / 2} width={w} height={t * 0.45} fill="#dfe8f1" />
          <Line points={[-hw * 0.7, -t / 2 + t * 0.12, -hw * 0.3, -t / 2 + t * 0.12]} stroke="#ffffff" strokeWidth={t * 0.12} opacity={0.9} />
        </>
      );
    }
    case 'polyboard':
      return <Rect x={-hw} y={-Math.max(hd, 3)} width={w} height={Math.max(d, 6)} fill="#ffffff" />;
    case 'frame': {
      const fabric = fabricById(item.grip?.fabric);
      if (fabric) {
        const look = FABRIC_FILL[fabric.kind];
        const h = Math.max(d, 6);
        return (
          <>
            <Rect x={-hw} y={-h / 2} width={w} height={h} fill={look.fill} opacity={look.opacity} />
            <Rect x={-hw} y={-h / 2} width={w} height={h} stroke={c.grip} strokeWidth={1.5} />
          </>
        );
      }
      return (
        <Rect x={-hw} y={-Math.max(hd, 3)} width={w} height={Math.max(d, 6)} fill={c.label} opacity={0.55} stroke={c.grip} strokeWidth={2} />
      );
    }
    case 'stand':
      return (
        <>
          {[0, 120, 240].map((a) => {
            const r = (a * Math.PI) / 180;
            return <Line key={a} points={[0, 0, Math.sin(r) * hw, -Math.cos(r) * hw]} stroke={c.grip} strokeWidth={4} lineCap="round" />;
          })}
          {item.catalogId === 'generic.grip.c-stand' && item.grip?.arm === 'out' && <Line points={[16, -7, -ARM_OUT_CM, -7]} stroke={c.grip} strokeWidth={3} lineCap="round" />}
          <Circle radius={5} fill={c.grip} />
        </>
      );
    case 'sandbag':
      return <Rect x={-hw} y={-hd} width={w} height={d} cornerRadius={hd} fill={c.prop} stroke={c.grip} strokeWidth={1} />;
    case 'camera':
      return (
        <>
          {!bodyOnly && (() => {
            // Angle of view from the lens; drawn 6.6 m long.
            const fov = horizontalFovDeg(item.camera?.focalMm ?? DEFAULT_LENS_MM);
            // A faint fill with dashed edges, so it doesn't cover the plan like a light's beam.
            const edge = (deg: number) => {
              const r = ((deg - 90) * Math.PI) / 180;
              return [0, 0, Math.cos(r) * CAMERA_CONE_CM, Math.sin(r) * CAMERA_CONE_CM];
            };
            return (
              <Group listening={false}>
                <Wedge radius={CAMERA_CONE_CM} angle={fov} rotation={-90 - fov / 2} fill={c.cameraFov} opacity={0.35} />
                {[-fov / 2, fov / 2].map((d) => (
                  <Line key={d} points={edge(d)} stroke={c.camera} strokeWidth={1.5} strokeScaleEnabled={false} dash={[7, 6]} opacity={0.8} />
                ))}
              </Group>
            );
          })()}
          {/* The prompter: its monitor in front, the hood from the glass back to the lens. */}
          {hasPrompter(item) && (
            <>
              <Rect x={-22} y={-70} width={44} height={38} cornerRadius={2} fill={c.canvas} stroke={c.camera} strokeWidth={2.5} />
              <Line points={[-14, -58, 14, -58, 9, -50, -9, -50]} stroke={c.camera} strokeWidth={2} opacity={0.6} />
              <Line closed points={[-22, -42, 22, -42, 9, -22, -9, -22]} fill={c.camera} opacity={0.75} />
            </>
          )}
          <Rect x={-13} y={-14} width={26} height={34} cornerRadius={3} fill={c.camera} />
          <Rect x={-8} y={-26} width={16} height={13} cornerRadius={2} fill={c.camera} />
          <Rect x={-9} y={-6} width={18} height={14} cornerRadius={2} fill={c.canvas} opacity={0.35} />
        </>
      );
    case 'meter':
      // Incident meter: a small body with the white dome facing the front (up).
      return (
        <>
          <Rect x={-7} y={-4} width={14} height={14} cornerRadius={3} fill={c.camera} />
          <Circle y={-5} radius={6} fill="#f4f2ee" stroke={c.camera} strokeWidth={1.5} />
        </>
      );
    case 'monitor': {
      // A monitor on a stand with one person in front of it, watching (the light edge is the screen).
      const top = -Math.max(hd, 30);
      return (
        <>
          <Rect x={-hw * 0.3} y={top} width={hw * 0.6} height={5} cornerRadius={2.5} fill={c.camera} opacity={0.7} />
          <Rect x={-hw} y={top + 5} width={w} height={8} cornerRadius={2} fill={c.camera} />
          <Line points={[-hw + 3, top + 13, hw - 3, top + 13]} stroke={c.label} strokeWidth={2} />
          {viewerShape(0, top + 48, c, PERSON_SCALE, undefined, true)}
        </>
      );
    }
    case 'video-village': {
      // Large monitor at the front, three people in front of it watching (facing it), one colour.
      const mw = Math.min(w * 0.7, 130);
      // Three side by side, each turned to the middle of the screen.
      const screen = { x: 0, y: -hd + 10 };
      const viewer = (x: number) => viewerShape(x, hd - 36, c, Math.min(PERSON_SCALE, (w * 0.32) / 46), screen);
      return (
        <>
          <Rect x={-hw} y={-hd} width={w} height={d} cornerRadius={8} stroke={c.camera} strokeWidth={1.5} dash={[6, 5]} opacity={0.6} />
          <Rect x={-mw / 2} y={-hd + 6} width={mw} height={9} cornerRadius={2} fill={c.camera} />
          <Line points={[-mw / 2 + 3, -hd + 15, mw / 2 - 3, -hd + 15]} stroke={c.label} strokeWidth={2} />
          <Rect x={-7} y={-hd + 15} width={14} height={14} fill={c.camera} opacity={0.7} />
          {viewer(-w * 0.34)}
          {viewer(0)}
          {viewer(w * 0.34)}
        </>
      );
    }
    case 'crane':
      // Base at the back, arm reaching forward to the head (the camera goes there), counterweight behind.
      return (
        <>
          <Circle x={0} y={hd - 45} radius={40} stroke={c.camera} strokeWidth={3} />
          <Rect x={-6} y={-hd + 20} width={12} height={d - 40} cornerRadius={4} fill={c.camera} opacity={0.75} />
          <Rect x={-16} y={hd - 26} width={32} height={22} cornerRadius={3} fill={c.camera} />
          <Circle x={0} y={-hd + 20} radius={10} stroke={c.camera} strokeWidth={3} />
        </>
      );
    case 'dolly': {
      // From above: four tyres, the deck between them with its side boards, the push bar at the back.
      const [tw, td] = [9, 27];
      const orange = muted ? c.camera : '#e8622a';
      const ends = w - tw * 2 - 10;
      const mid = d - td * 2 - 6;
      return (
        <>
          <Rect x={-ends / 2} y={-hd + 5} width={ends} height={d - 10} cornerRadius={4} fill={c.camera} opacity={0.35} stroke={c.camera} strokeWidth={2} />
          <Rect x={-hw + 2} y={-mid / 2} width={w - 4} height={mid} cornerRadius={4} fill={c.camera} opacity={0.35} stroke={c.camera} strokeWidth={2} />
          {[-1, 1].map((s) => (
            <Fragment key={s}>
              <Line points={[-hw + tw, s * (hd - td / 2), hw - tw, s * (hd - td / 2)]} stroke={orange} strokeWidth={4} />
              <Rect x={s < 0 ? -hw : hw - tw} y={-hd} width={tw} height={td} cornerRadius={tw * 0.35} fill={c.camera} />
              <Rect x={s < 0 ? -hw : hw - tw} y={hd - td} width={tw} height={td} cornerRadius={tw * 0.35} fill={c.camera} />
            </Fragment>
          ))}
          <Line points={[-w * 0.36, hd - 2, w * 0.36, hd - 2]} stroke={orange} strokeWidth={5} lineCap="round" />
          <Line points={[-11, -hd + 26, 0, -hd + 14, 11, -hd + 26]} stroke={c.camera} strokeWidth={3} />
          {/* In lists and outlines: a short arm says it's the one with the crane. */}
          {bodyOnly && isCraneDolly(item) && <CraneArm arm={{ deg: 0, cm: hd - 8 }} c={c} />}
        </>
      );
    }
    case 'person': {
      const actor = item.actorId ? actors.find((a) => a.id === item.actorId) : undefined;
      const fill = (actor?.color && (muted ? greyOf(actor.color, c.canvas) : actor.color)) ?? (item.catalogId === 'generic.person.crew' ? c.prop : c.person);
      // Seen from above, facing up (-y). Female: narrower rounded shoulders and long hair
      // falling down the back; male: broad shoulders, short hair.
      const hair = shade(fill, 0.45);
      if (isLying(item)) return <LyingShape pose={item.pose!} fill={fill} hair={hair} long={actor?.gender === 'female'} edge={c.canvas} />;
      return actor?.gender === 'female' ? (
        <Group scaleX={ACTOR_SCALE} scaleY={ACTOR_SCALE}>
          <Ellipse radiusX={21} radiusY={10.5} fill={fill} opacity={0.9} />
          <Line points={[-10, -1, -8.5, 9, -3.5, 17, 0, 19, 3.5, 17, 8.5, 9, 10, -1]} closed tension={0.4} fill={hair} />
          <Circle radius={9} fill={fill} stroke={c.canvas} strokeWidth={1.5} />
          <Arc radius={9} innerRadius={0} outerRadius={9.6} angle={200} rotation={-10} fill={hair} />
          <Line points={[-4, -9.5, 0, -16.5, 4, -9.5]} closed fill={fill} />
        </Group>
      ) : (
        <Group scaleX={ACTOR_SCALE} scaleY={ACTOR_SCALE}>
          <Rect x={-25} y={-11} width={50} height={22} cornerRadius={11} fill={fill} opacity={0.9} />
          <Circle radius={10} fill={fill} stroke={c.canvas} strokeWidth={2} />
          <Arc radius={10} innerRadius={0} outerRadius={8} angle={180} fill={hair} />
          <Line points={[-5, -12, 0, -20, 5, -12]} closed fill={fill} />
        </Group>
      );
    }
    case 'wall': {
      const chroma = item.catalogId?.includes('green-screen');
      return <Rect x={-hw} y={-hd} width={w} height={d} fill={chroma ? c.chroma : c.set} cornerRadius={1} />;
    }
    case 'walls': {
      const t = item.wall?.thicknessCm ?? DEFAULT_WALL_CM;
      const pts = (item.wall?.points ?? []).flatMap((q) => [q.x, q.y]);
      // Drawn like an architect's plan: a dark edge on both faces, a solid core.
      return (
        <>
          <Line name="wall-line" points={pts} closed={!!item.wall?.closed} fillEnabled={false} stroke={c.wallEdge} strokeWidth={t} lineJoin="miter" lineCap="square" hitStrokeWidth={Math.max(t, 24)} />
          <Line name="wall-line" points={pts} closed={!!item.wall?.closed} fillEnabled={false} stroke={item.wall?.color ?? c.set} strokeWidth={Math.max(t * 0.5, t - 5)} lineJoin="miter" lineCap="square" listening={false} />
        </>
      );
    }
    case 'door':
      return <DoorShape style={libraryItem(item.catalogId)?.style ?? 'single'} w={w} d={d} c={c} />;
    case 'window':
      return <WindowShape style={libraryItem(item.catalogId)?.style ?? 'standard'} w={w} d={d} c={c} />;
    case 'note-text':
    case 'note-arrow':
    case 'note-area':
    case 'note-draw':
      return <NoteShape item={item} shape={shape} w={w} d={d} />;
    case 'prop':
      if (isRug(item)) return <RugShape {...rugOf(item)} w={w} d={d} muted={muted} />;
      return <PropShape style={libraryItem(item.catalogId)?.style ?? 'box'} w={w} d={d} c={c} />;
    case 'round':
      return <Circle radius={hw} fill={c.prop} />;
    default:
      return <Rect x={-hw} y={-hd} width={w} height={d} fill={item.kind === 'set' ? c.set : c.prop} cornerRadius={4} />;
  }
}
