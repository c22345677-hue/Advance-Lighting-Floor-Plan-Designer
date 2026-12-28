import { isPhone, isUpright, usePhone } from './phone';
import type { PlanSlide } from './planSlide';
import { useBackCloses } from './backButton';
import { SectionNav } from './SectionNav';
import { adoptImages, imageIds, imagesOf, putImage, sweepImages, toJpeg } from './images';
import { download } from './download';
import { askToKeep, backupDue, backupLabel, backupOf, forgetBackup, noteChange, noteSaved, putOff, type Backup } from './backup';
import type { PdfPages } from './pdf';
import { sceneFor } from './camera3d/View3D';
import { flownCamera } from './flyCamera';
import { castTemplateItems } from '../templates/cast';
import { lookAt as turnTo } from '../model/lookAt';
import type { Trace } from '../model/trace';
import { isPdf, pdfPage, traceImage } from './traceFile';
import { GestureSheet } from './GestureSheet';
import { LooksMenu } from './LooksMenu';
import { SharedCard } from './SharedCard';
import { ShareDialog } from './ShareDialog';
import { ShotListPanel } from './ShotListPanel';
import { TraceBar } from './TraceBar';
import { takeLook } from '../model/looks';
import { SHARE_PREFIX, unpackProject } from '../model/share';
import { framingOf, shotCode, type SceneShot } from '../model/shots';
import { dist, setUnits, type Units } from './units';
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from 'react';
import { itemLook, nextUnitId } from '../model/gear';
import { assemblyOf, attachmentFor, canAttach, isMeter, withMeters } from '../model/attach';
import { gearUsage, type GearList } from '../model/gearList';
import {
  EDIT_MODES,
  focusScene,
  groupColor,
  groupMembers,
  modeOf,
  newActor,
  newProject,
  sceneItems,
  type EditMode,
  type Category,
  inMode,
  type Project,
  type ProjectKind,
  type SceneDoc,
} from '../model/project';
import type { CameraExposure, CastRole, Item, Vec2 } from '../model/types';
import { DEFAULT_CAMERA, type CameraSettings } from '../model/exposure';
import { circuitLoads, defaultBreakerA } from '../model/power';
import { PowerPanel } from './PowerPanel';
import { SchedulePanel } from './SchedulePanel';
import { ArrangeTools } from './ArrangeTools';
import { makeSetup, placeSetup } from '../model/setups';
import { LayersMenu } from './LayersMenu';
import { MenuButton } from './MenuButton';
import { clampInto, clearOf, placeBar, type Box } from './barPlacement';
import { rigOf, standPos } from '../model/rig';
import { itemLocalBox, turnedCorners } from './fixtureShapes';
import { isScalable, scaleItem } from '../model/scale';
import { type ArrowStyle, drawingFromStrokes, drawingNote, drawingStrokes, NOTE_DEFAULT_COLOR, noteColor, PEN_DEFAULT_COLOR, PEN_WIDTHS, strokesTouch } from '../model/notes';
import { parseProjectFile, projectFileName, toProjectFile } from '../model/projectFile';
import { extendWall, insertWallCorner, nearestWall, seatOpening, wallFromChain, wallPoints } from '../model/walls';
import { HelpPanel } from './HelpPanel';
import { isOpening, libraryItem } from '../library/items';
import { fixtureById } from '../model/gear';
import { dragToDolly, isDolly, mountOn } from '../model/dolly';
import { dragToPole, isGoalPost } from '../model/goalPost';
import { dragToProp } from '../model/poses';
import { applyTemplate, getTemplate, type TemplateDefinition, type TemplateValues } from '../templates';
import { CategoryPanel, DRAG_TYPE, type PlaceRequest } from './CategoryPanel';
import { GroupDock } from './GroupDock';
import { useConfirm } from './confirm';
import { Dialog } from './Dialog';
import { EquipmentPanel } from './EquipmentPanel';
import { aimed, liveScene, reducer, type Action, type SceneAction } from './doc';
import { GearListPanel } from './GearListPanel';
import type { GearScope } from './gearScope';
import {
  IconBack,
  IconChevron,
  IconEquipment,
  IconExport,
  IconWalk,
  IconTemplates,
  IconMore,
  IconFile,
  IconImage,
  IconOpen,
  IconSave,
  IconFit,
  IconHelp,
  IconMinus,
  IconMove,
  IconPlus,
  IconRedo,
  IconReset,
  IconSelect,
  IconLink,
  IconGrip,
  IconMoon,
  IconSun,
  IconAutoTheme,
  IconCopy,
  IconTrash,
  IconClose,
  IconRotate,
  IconScale,
  IconGrid,
  IconShadow,
  IconSliders,
  IconSchedule,
  IconMeter,
  IconUndo,
  IconShare,
  IconShot,
  IconTrace,
} from './icons';
import { Inspector } from './Inspector';
import { clampScale, displayLabel, findAttachTarget, meterName, itemName, PlanCanvas, zoomAt, type ExportPng, type LayerState, type Tool, type View, type WallExtend } from './PlanCanvas';
import { ProjectMenu } from './ProjectMenu';
import { Camera3DSettings } from './camera3d/View3D';
import { WalkView } from './WalkView';
import { CameraDock, cameraPictures } from './CameraView';
import { ExportPanel } from './ExportPanel';
import { cameraRow, composeImage, DEFAULT_EXPORT, exportPixelRatio, fileBase, fontsReady, imageExt, isoDate, saveImage, type ExportOptions } from './exportImage';
import { deleteProject, listProjects, loadGearLists, loadProject, loadStartProject, saveGearLists, saveProject, loadSetups, saveSetups } from './storage';
import { TemplatePanel } from './TemplatePanel';
import { useCanvasColors } from './theme';

const uid = () => crypto.randomUUID();

function sampleProject(): Project {
  const p: Project = { ...newProject('Sample interview'), kind: 'doc' };
  const t = getTemplate('interview');
  if (!t) return p;
  const r = applyTemplate(t, { interviewees: 1, interviewers: 1, cameras: 2 }, { origin: { x: 0, y: 0 } });
  const cast = castTemplateItems(r.shots.flatMap((s) => s.items), [], [], 'doc', r.setItems);
  p.actors = cast.added;
  const scene = focusScene({ ...p.scenes[0]!, setItems: r.setItems, items: cast.items });
  p.scenes[0] = { ...scene, baseline: structuredClone({ setItems: scene.setItems, items: scene.items }) };
  return p;
}

/** Half the on-screen width and height of an item's footprint, turned as it is (at least 8 px). */
/**
 * An item's box on screen around its position (px): left, top, right, bottom offsets. A light's
 * box reaches forward over its modifiers (a softbox, a lantern), turned with the light.
 */
function screenExtents(i: Item, scale: number): { l: number; t: number; r: number; b: number } {
  const xs = turnedCorners(i).map((q) => q.x * scale);
  const ys = turnedCorners(i).map((q) => q.y * scale);
  // At least 8 px each way, so tiny things still get room.
  return { l: Math.min(-8, ...xs), t: Math.min(-8, ...ys), r: Math.max(8, ...xs), b: Math.max(8, ...ys) };
}

/** Where the camera views window is over the plan, relative to it (null when closed or folded). */
function cameraWindowBox(): { x: number; y: number; w: number; h: number } | null {
  const dock = document.querySelector('.camera-dock:not(.folded)')?.getBoundingClientRect();
  const stage = document.querySelector('.stage')?.getBoundingClientRect();
  return dock && stage ? { x: dock.left - stage.left, y: dock.top - stage.top, w: dock.width, h: dock.height } : null;
}

/** The part of the plan's screen area the camera window leaves free. */
function freeArea(width: number, height: number): { x: number; y: number; w: number; h: number } {
  const all = { x: 0, y: 0, w: width, h: height };
  const b = cameraWindowBox();
  if (!b) return all;
  const right = b.x + b.w;
  const bottom = b.y + b.h;
  // Phones: the window spans the top.
  if (b.w > width * 0.6) return b.y < height * 0.2 && bottom < height * 0.7 ? { x: 0, y: bottom, w: width, h: height - bottom } : all;
  if (b.h <= height * 0.32) return all;
  if (b.x < width - right && right < width * 0.55) return { x: right, y: 0, w: width - right, h: height };
  if (b.x > width * 0.45) return { x: 0, y: 0, w: b.x, h: height };
  return all;
}

/** Fits the plan beside (or under) the camera window. */
function fitFree(items: Item[], width: number, height: number): View {
  const area = freeArea(width, height);
  const v = fitView(items, area.w, area.h);
  return { ...v, x: v.x + area.x, y: v.y + area.y };
}

function fitView(items: Item[], width: number, height: number, margin = 0.7): View {
  if (items.length === 0 || width === 0) return { x: width / 2, y: height / 2, scale: 0.8 };
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  const take = (x: number, y: number, r: number) => {
    minX = Math.min(minX, x - r);
    maxX = Math.max(maxX, x + r);
    minY = Math.min(minY, y - r);
    maxY = Math.max(maxY, y + r);
  };
  for (const i of items) {
    if (i.wall) {
      // Every corner of a room, not just the one it was started from.
      for (const q of wallPoints(i)) take(q.x, q.y, 30);
      continue;
    }
    for (const q of turnedCorners(i)) take(i.pos.x + q.x, i.pos.y + q.y, 15);
    // A light on an arm: its stand off to the side stays in view too. Room for name tags.
    for (const q of [i.pos, standPos(i)]) take(q.x, q.y, 60);
  }
  const scale = clampScale(Math.min(width / (maxX - minX), height / (maxY - minY)) * margin);
  return {
    scale,
    x: width / 2 - ((minX + maxX) / 2) * scale,
    y: height / 2 - ((minY + maxY) / 2) * scale,
  };
}



/** Small per-device settings, kept in localStorage. */
interface Prefs {
  /** Lengths in metres or in feet and inches. */
  units?: Units;
  grid: boolean;
  volts: 230 | 120;
  /** Draw walls: snap corners and angles. */
  wallSnap: boolean;
  /** Shadows cast by the lights. */
  shadows: boolean;
  /** Light meter readings under each person on the plan. */
  meter: boolean;
  /** Camera settings the meter's T-stops are for. */
  camera: CameraSettings;
  /** Breaker size per circuit, A (default by voltage). */
  breakerA?: number;
  /** Hidden / locked categories on the plan. */
  layers?: Partial<Record<Category, LayerState>>;
  beams?: boolean;
  /** Light or dark, or follow the device; dark until chosen. */
  theme?: 'auto' | 'light' | 'dark';
  /** The 3D camera view (on unless turned off), and the haze of scenes that haven't set their own, 0–1. */
  camera3d?: boolean;
  haze?: number;
  /** Cameras whose live view was closed (every other camera's view is open). */
  closedViews?: string[];
  /** Image export settings. */
  exportOpts?: ExportOptions;
}
const PREFS_KEY = 'lfpd.prefs.v1';
function loadPrefs(): Prefs {
  try {
    return { grid: true, volts: 230, wallSnap: true, shadows: true, meter: true, camera: DEFAULT_CAMERA, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') };
  } catch {
    return { grid: true, volts: 230, wallSnap: true, shadows: true, meter: true, camera: DEFAULT_CAMERA };
  }
}

const MODE_LABEL: Record<EditMode, string> = { all: 'All', lights: 'Lights', grip: 'Grip', camera: 'Camera', scene: 'Scene', notes: 'Notes' };
const MODE_HINT: Record<EditMode, string> = {
  all: 'Everything can be picked and moved',
  lights: 'Only lights can be picked and moved',
  grip: 'Only grip can be picked and moved',
  camera: 'Only camera gear can be picked and moved',
  scene: 'Only people, set and props can be picked and moved',
  notes: 'Only notes, arrows and drawings can be picked and moved',
};

/** What can still be done to a shared plan (never kept). */
const LOOKING: SceneAction['type'][] = ['fly', 'exposure', 'haze', 'applyLook', 'recallShot'];

type DialogKind = 'share' | 'shots' | 'templates' | 'gear' | 'equipment' | 'help' | 'power' | 'schedule' | 'export' | 'walk' | null;

export function App() {
  const [history, act] = useReducer(reducer, undefined, () => ({
    past: [],
    present: aimed(loadStartProject() ?? sampleProject()),
    future: [],
  }));
  const project = history.present;
  /** A plan opened from a link: looked at, not changed, and not kept unless a copy is made. */
  const [viewOnly, setViewOnly] = useState(false);
  const looking = useRef(false);
  looking.current = viewOnly;
  // Looking at a shared plan, only what helps looking goes through: the cameras, haze and looks.
  const dispatch = useCallback((a: Action) => {
    if (looking.current && !(a.type === 'slideEnd' || (a.type === 'scene' && LOOKING.includes(a.action.type)))) return;
    act(a);
  }, []);
  const [sceneId, setSceneId] = useState(project.scenes[0]!.id);
  const savedScene: SceneDoc = project.scenes.find((s) => s.id === sceneId) ?? project.scenes[0]!;
  /** Mid-gesture changes from the plan (drag, turn, scale): everything shows them as they happen. */
  const [live, setLive] = useState<ReadonlyMap<string, Partial<Item>> | null>(null);
  const scene = useMemo(() => (live ? liveScene(savedScene, live, project.actors) : savedScene), [savedScene, live, project.actors]);
  // Safety net: once every finger and button is up, no gesture is under way, so nothing should
  // still be showing mid-gesture (the bar would stay faded).
  useEffect(() => {
    let down = 0;
    let timer = 0;
    const onDown = () => {
      down++;
      window.clearTimeout(timer);
    };
    const onUp = () => {
      down = Math.max(0, down - 1);
      if (down === 0) timer = window.setTimeout(() => setLive(null), 250);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
    };
  }, []);
  // (The same list for as long as nothing in it changed: panning the plan mustn't rebuild the camera views.)
  const items = useMemo(() => sceneItems(scene), [scene]);

  // Everything can be picked to start with; a category narrows it down once the plan is busy.
  const [mode, setMode] = useState<EditMode>('all');
  const [tool, setTool] = useState<Tool>('move');
  useEffect(() => {
    document.documentElement.dataset.mode = mode;
  }, [mode]);
  /** Select mode (for touch): taps add to the selection or take out, a drag boxes more in. */
  const [pickMode, setPickMode] = useState(false);
  /** Selected items (box-select and Shift+click select several). */
  const [picked, setSelection] = useState<string[]>([]);
  // Never anything that's gone (undone, deleted, in another scene), not even for one drawing of the screen.
  const selection = useMemo(() => {
    const there = picked.filter((id) => items.some((i) => i.id === id));
    return there.length === picked.length ? picked : there;
  }, [picked, items]);
  const selected = selection.length === 1 ? selection[0]! : null;
  /** The side panel shows the selection's settings only when asked (right-click, Configure, a list row); otherwise it stays on adding. */
  const [configuring, setConfiguring] = useState(false);
  useEffect(() => {
    if (!selection.length) setConfiguring(false);
  }, [selection.length]);
  const configure = (id?: string) => {
    if (id && !selection.includes(id)) setSelection([id]);
    setConfiguring(true);
    setSheetOpen(true);
  };
  const setSelected = (id: string | null) => setSelection(id ? [id] : []);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState<View | null>(null);
  const [sheetOpen, setSheet] = useState(false); // phones: side panel as a bottom sheet
  /** A phone on its side: the panel beside the plan is put away. */
  const [asideOff, setAsideOff] = useState(false);
  const setSheetOpen = (open: boolean) => {
    setSheet(open);
    if (open) setAsideOff(false);
  };
  /** Pulled up over nearly the whole plan. */
  const [sheetTall, setSheetTall] = useState(false);
  useEffect(() => {
    if (!sheetOpen) setSheetTall(false);
  }, [sheetOpen]);
  /** Phones: the sheet is pulled up and down by its header. */
  const pullSheet = (e: React.PointerEvent<HTMLElement>) => {
    const panel = e.currentTarget.closest<HTMLElement>('.panel');
    if (!panel || !isUpright() || !e.isPrimary) return;
    const [y0, h0] = [e.clientY, panel.offsetHeight];
    let dy = 0;
    let pulling = false;
    const move = (m: PointerEvent) => {
      dy = m.clientY - y0;
      if (!pulling && Math.abs(dy) < 8) return;
      pulling = true;
      panel.style.transition = 'none';
      panel.style.transform = dy > 0 ? `translateY(${dy}px)` : '';
      panel.style.height = dy < 0 ? `min(94%, ${h0 - dy}px)` : '';
    };
    const end = (u: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      for (const p of ['transition', 'transform', 'height']) panel.style.removeProperty(p);
      if (!pulling || u.type === 'pointercancel') return;
      // Letting go over a button isn't a press.
      const swallow = (c: MouseEvent) => c.stopPropagation();
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 60);
      if (dy < -40) setSheetTall(true);
      else if (dy > 60 && sheetTall && dy < h0 / 2) setSheetTall(false);
      else if (dy > 60) setSheetOpen(false);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const theme = prefs.theme ?? 'dark';
  // Before anything below draws a length.
  setUnits(prefs.units ?? 'metric');
  const [gearLists, setGearLists] = useState<GearList[]>(loadGearLists);
  const exportRef = useRef<ExportPng | null>(null);
  const planSlide = useRef<PlanSlide | null>(null);
  const [planImage, setPlanImage] = useState<string | null>(null);
  const [setups, setSetups] = useState(loadSetups);
  useEffect(() => saveSetups(setups), [setups]);
  const [setupName, setSetupName] = useState('');
  const stageBox = useRef<HTMLDivElement>(null);
  const colors = useCanvasColors();
  const confirm = useConfirm();

  const sd = (action: SceneAction) => dispatch({ type: 'scene', sceneId: scene.id, action });
  const kind: ProjectKind = project.kind ?? 'narrative';

  // Kept on this device shortly after each change (not on every frame of a slide or a flight),
  // and at once when the page is left or another project opens.
  const unsaved = useRef<Project | null>(null);
  const saveFailed = useRef(false);
  const kept = useRef<Project | null>(null);
  const askedToKeep = useRef(false);
  const [backup, setBackup] = useState<Backup>(() => backupOf(project.id));
  const saveNow = () => {
    if (!unsaved.current) return;
    const p = unsaved.current;
    const ok = saveProject(p);
    unsaved.current = null;
    // Counted for the reminder to save a file (opening a project isn't a change).
    if (kept.current?.id === p.id && kept.current !== p) {
      setBackup(noteChange(p.id));
      if (!askedToKeep.current) askToKeep();
      askedToKeep.current = true;
    } else if (kept.current?.id !== p.id) setBackup(backupOf(p.id));
    kept.current = p;
    if (!ok && !saveFailed.current) setToast("This device's storage is full, so changes aren't being kept. Save the project to a file.");
    saveFailed.current = !ok;
  };
  useEffect(() => {
    if (unsaved.current && unsaved.current.id !== project.id) saveNow();
    if (viewOnly) {
      unsaved.current = null;
      return;
    }
    unsaved.current = project;
    const t = setTimeout(saveNow, 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, viewOnly]);
  // Pictures of deleted projects and shots go once things are quiet.
  useEffect(() => {
    const t = setTimeout(() => void sweepImages(new Set(listProjects().flatMap((m) => {
      const p = loadProject(m.id);
      return p ? imageIds(p) : [];
    }))), 10_000);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const hide = () => saveNow();
    window.addEventListener('pagehide', hide);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('pagehide', hide);
      document.removeEventListener('visibilitychange', hide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => saveGearLists(gearLists), [gearLists]);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'auto') delete root.dataset.theme;
    else root.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Not kept between visits.
    }
  }, [prefs]);
  useEffect(() => {
    if (scene.id !== sceneId) setSceneId(scene.id);
  }, [scene.id, sceneId]);

  useLayoutEffect(() => {
    const el = stageBox.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      if (!e) return;
      setSize({ width: Math.floor(e.contentRect.width), height: Math.floor(e.contentRect.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!view && size.width > 0) setView(fitFree(items, size.width, size.height));
  }, [size, view, items]);

  const selectedItem: Item | undefined = items.find((i) => i.id === selected);
  const selectedItems = items.filter((i) => selection.includes(i.id));
  // ---- Selection bar: opens close to the selection where it covers least; drag its ends to move it ----
  const barRef = useRef<HTMLDivElement>(null);
  /** Name tags and meter screens on screen, reported by the plan. */
  const labelBoxes = useRef<{ id: string; x: number; y: number; w: number; h: number }[]>([]);
  const [barSize, setBarSize] = useState({ w: 380, h: 46 });
  useLayoutEffect(() => {
    const el = barRef.current;
    if (el && (Math.abs(el.offsetWidth - barSize.w) > 1 || Math.abs(el.offsetHeight - barSize.h) > 1)) setBarSize({ w: el.offsetWidth, h: el.offsetHeight });
  });
  /** Moved by hand: offset of its corner from the selection's centre (until the selection changes). */
  const [barNudge, setBarNudge] = useState<{ key: string; dx: number; dy: number } | null>(null);
  const selKey = selection.join(',');
  const toScreen = (q: Vec2) => (view ? { x: view.x + q.x * view.scale, y: view.y + q.y * view.scale } : q);
  const selBox = (() => {
    if (!view || !selectedItems.length) return null;
    let [l, t, r2, b] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const i of selectedItems) {
      const e = i.wall ? { l: 0, t: 0, r: 0, b: 0 } : screenExtents(i, view.scale);
      for (const q of (i.wall ? wallPoints(i) : [i.pos]).map(toScreen)) [l, t, r2, b] = [Math.min(l, q.x + e.l), Math.min(t, q.y + e.t), Math.max(r2, q.x + e.r), Math.max(b, q.y + e.b)];
    }
    // The Move tool's rotate handle in front of the first item: the bar keeps clear of it too.
    const lead = selectedItems[0];
    if (tool === 'move' && lead && !lead.wall && !lead.inWall) {
      const r = (lead.rotationDeg * Math.PI) / 180;
      const reach = -itemLocalBox(lead).y0 * view.scale + 52;
      const c = toScreen(lead.pos);
      const hx = c.x + Math.sin(r) * reach;
      const hy = c.y - Math.cos(r) * reach;
      [l, t, r2, b] = [Math.min(l, hx - 22), Math.min(t, hy - 22), Math.max(r2, hx + 22), Math.max(b, hy + 22)];
    }
    return { x: l, y: t, w: r2 - l, h: b - t };
  })();
  const barBounds = { x: 8, y: 56, w: size.width - 16, h: size.height - 56 - 64 };
  const selectionBarAt = (() => {
    if (!view || !selBox || !size.width) return null;
    const cx = selBox.x + selBox.w / 2;
    const cy = selBox.y + selBox.h / 2;
    if (barNudge?.key === selKey) {
      const p = clampInto({ x: cx + barNudge.dx, y: cy + barNudge.dy }, barSize, barBounds);
      return { left: p.x, top: p.y };
    }
    // What it shouldn't cover: other items and the name tags under them (and the selection's own tags).
    const obstacles: Box[] = items
      .filter((i) => !i.hidden && !i.wall && !selection.includes(i.id))
      .map((i) => {
        const q = toScreen(i.pos);
        const e = screenExtents(i, view.scale);
        return { x: q.x + e.l, y: q.y + e.t, w: e.r - e.l, h: e.b - e.t };
      });
    // Name tags and light meter screens (the selection's own too), as last drawn.
    obstacles.push(...labelBoxes.current.map((b) => ({ ...b, weight: 3 })));
    // Stands off to the side of their lights: they can be dragged too.
    for (const i of items) {
      if (i.hidden || !rigOf(i)) continue;
      const q = toScreen(standPos(i));
      obstacles.push({ x: q.x - 24, y: q.y - 24, w: 48, h: 48, weight: 3 });
    }
    // The camera views window lies over the bar: it stays off it whenever there's room.
    const cams = cameraWindowBox();
    if (cams) obstacles.push({ ...cams, weight: 3 });
    const best = placeBar(selBox, barSize, obstacles, barBounds);
    const p = cams ? clearOf(best, barSize, cams, barBounds) : best;
    return { left: p.x, top: p.y };
  })();
  /** Dragging the bar by one of its ends. */
  const barDrag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [barDragging, setBarDragging] = useState(false);
  const gripProps = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (!selectionBarAt) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      barDrag.current = { x: e.clientX, y: e.clientY, ...selectionBarAt };
      setBarDragging(true);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const d = barDrag.current;
      if (!d || !selBox) return;
      const p = clampInto({ x: d.left + e.clientX - d.x, y: d.top + e.clientY - d.y }, barSize, barBounds);
      setBarNudge({ key: selKey, dx: p.x - (selBox.x + selBox.w / 2), dy: p.y - (selBox.y + selBox.h / 2) });
    },
    onPointerUp: () => {
      barDrag.current = null;
      setBarDragging(false);
    },
    onPointerCancel: () => {
      barDrag.current = null;
      setBarDragging(false);
    },
  };

  // ---- Link: drag from the bar's Link button onto something, or tap it and then tap the target ----
  const [linkPreview, setLinkPreview] = useState<{ from: string; at: Vec2 | null; target: string | null } | null>(null);
  const [linkArmed, setLinkArmed] = useState(false);
  const linkGesture = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const coarse = typeof matchMedia === 'function' && matchMedia('(any-pointer: coarse)').matches;
  const toWorld = (clientX: number, clientY: number): Vec2 | null => {
    const rect = stageBox.current?.getBoundingClientRect();
    if (!rect || !view) return null;
    return { x: (clientX - rect.left - view.x) / view.scale, y: (clientY - rect.top - view.y) / view.scale };
  };
  /** What Link hangs: the selected item, or every item of a group / multi-selection (walls, doors and windows stay put). */
  const linkable = selectedItems.filter((i) => !i.wall && !i.inWall);
  const linkLead = linkable[0];
  const linkTargetAt = (clientX: number, clientY: number) => {
    const at = toWorld(clientX, clientY);
    if (!at || !linkLead || !view) return { at, target: null };
    // Never onto one of the items being linked.
    const others = items.filter((i) => !selection.includes(i.id));
    return { at, target: findAttachTarget(linkLead, at, others, (coarse ? 30 : 16) / view.scale) };
  };
  /** Link the selection to `parentId`: one item as before; a group hangs each of its items that
   * doesn't already hang on another of them, so the whole group follows as one. */
  /** A camera linked to a dolly goes where cameras go on it (if there isn't one yet). */
  const rides = (c: Item, on: Item) => c.kind === 'camera' && isDolly(on) && !items.some((i) => i.id !== c.id && i.kind === 'camera' && i.attachedTo?.to === on.id);
  const linkSelection = (parentId: string) => {
    if (linkable.length === 1) return attach(linkable[0]!.id, parentId);
    const parent = items.find((i) => i.id === parentId);
    if (!parent) return;
    const patches = linkable
      .filter((c) => !(c.attachedTo && selection.includes(c.attachedTo.to)) && canAttach(c, parent, items))
      .map((c) => ({ id: c.id, patch: rides(c, parent) ? mountOn(c, parent) : { attachedTo: attachmentFor(c, parent) } }));
    if (patches.length) sd({ type: 'updateMany', patches });
  };
  const canLink = linkable.length > 0;
  useEffect(() => {
    if (!linkArmed || !canLink) {
      if (linkArmed) setLinkArmed(false);
      return;
    }
    const el = stageBox.current;
    if (!el) return;
    // Armed: the next press on the plan picks what to attach to (and does nothing else).
    const move = (e: PointerEvent) => {
      const { at, target } = linkTargetAt(e.clientX, e.clientY);
      setLinkPreview({ from: linkLead!.id, at, target: target?.id ?? null });
    };
    const down = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const { target } = linkTargetAt(e.clientX, e.clientY);
      if (target) linkSelection(target.id);
      setLinkArmed(false);
      setLinkPreview(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setLinkArmed(false);
      setLinkPreview(null);
    };
    el.addEventListener('pointermove', move, true);
    el.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key);
    return () => {
      el.removeEventListener('pointermove', move, true);
      el.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key);
    };
  });
  useEffect(() => {
    setLinkArmed(false);
    setLinkPreview(null);
  }, [selKey]);
  const linkProps = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      linkGesture.current = { x: e.clientX, y: e.clientY, moved: false };
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const g = linkGesture.current;
      if (!g || !linkLead) return;
      if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) > 6) g.moved = true;
      if (!g.moved) return;
      const { at, target } = linkTargetAt(e.clientX, e.clientY);
      setLinkPreview({ from: linkLead.id, at, target: target?.id ?? null });
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const g = linkGesture.current;
      linkGesture.current = null;
      if (!g || !linkLead) return;
      if (g.moved) {
        const { target } = linkTargetAt(e.clientX, e.clientY);
        if (target) linkSelection(target.id);
        setLinkPreview(null);
      } else {
        // A tap: pick the target with the next tap on the plan.
        setLinkArmed((on) => !on);
        setLinkPreview(linkArmed ? null : { from: linkLead.id, at: null, target: null });
      }
    },
    onPointerCancel: () => {
      linkGesture.current = null;
      setLinkPreview(null);
    },
  };

  useEffect(() => {
    // Selection only lives inside the active category and scene.
    const keep = selection.filter((id) => items.some((i) => i.id === id && inMode(i, mode)));
    if (keep.length !== picked.length) setSelection(keep);
  }, [picked, selection, items, mode]);

  const activeList = gearLists.find((l) => l.id === project.gearListId) ?? null;
  const usage = useMemo(() => gearUsage(items), [items]);
  const gear: GearScope = { list: activeList, limit: !!project.gearLimit && !!activeList, usage };

  /** On a phone held upright a category's tab opens its sheet, goes back to it from an item's settings, and closes it. */
  const tapMode = (m: EditMode) => {
    if (!isUpright()) {
      // On its side: the open category's tab puts the panel away, any tab brings it back.
      setAsideOff(isPhone() && m === mode && !configuring && !asideOff);
      return m === mode && isPhone() ? setConfiguring(false) : switchMode(m);
    }
    if (m === mode && sheetOpen && !configuring) return setSheetOpen(false);
    if (m === mode) setConfiguring(false);
    else switchMode(m);
    setSheetOpen(true);
  };
  const switchMode = (m: EditMode) => {
    setMode(m);
    setSelected(null);
    setWallTool(false);
    setWallDraft([]);
  };

  // ---- Draw walls tool (SCENE) ----
  const [wallTool, setWallToolState] = useState(false);
  /** Drawing on the plan (Notes): on or off, and the pen. */
  const [drawing, setDrawingState] = useState(false);
  const [pen, setPen] = useState<{ color: string; width: (typeof PEN_WIDTHS)[number]['id'] }>({ color: PEN_DEFAULT_COLOR, width: 'medium' });
  /** Groups (Ctrl + number), with only the members still in the scene. */
  const groups = (scene.groups ?? []).map((g) => ({ ...g, ids: groupMembers(g, items) })).filter((g) => g.ids.length);
  const pickGroup = (slot: number) => {
    const g = groups.find((x) => x.slot === slot);
    if (g) {
      if (mode !== 'all' && g.ids.some((id) => { const it = items.find((i) => i.id === id); return it && !inMode(it, mode); })) setMode('all');
      setSelection(g.ids);
    }
  };
  const activeGroup = groups.find((g) => g.ids.length === selection.length && g.ids.every((id) => selection.includes(id)))?.slot ?? null;
  /** Drawings made since Draw was pressed, the latest last. */
  const drawSession = useRef<string[]>([]);
  const setDrawing = (on: boolean) => {
    setDrawingState(on);
    if (on) {
      if (isUpright()) setSheetOpen(false); // the plan is what's drawn on
      setWallToolState(false);
      setSelected(null);
      setPickMode(false);
    } else {
      // Finished: the last figure drawn is picked, ready to move (W), turn (R) or scale on its own.
      const last = drawSession.current.filter((id) => items.some((i) => i.id === id)).at(-1);
      if (last) setSelected(last);
    }
    drawSession.current = [];
  };
  const drawStroke = (points: Vec2[], strokeCm: number) => {
    // Each stroke is its own figure, unless its line meets one already on the plan (not just near it).
    const notesOff = prefs.layers?.notes?.hidden || prefs.layers?.notes?.locked;
    const touching = items.filter((i) => i.kind === 'note' && !i.hidden && !i.locked && !notesOff && drawingStrokes(i).some((st) => strokesTouch(st, points, (strokeCm + (i.note?.strokeCm ?? 4)) / 2)));
    if (!touching.length) {
      const id = uid();
      drawSession.current.push(id);
      sd({ type: 'add', setItems: [], items: [{ id, kind: 'note', catalogId: 'generic.note.draw', ...drawingNote(points, pen.color, strokeCm) }] });
      return;
    }
    // Joined into one figure with everything it crosses (in the first one's colour and width).
    const [keep, ...rest] = touching;
    const strokes = [...touching.flatMap(drawingStrokes), points];
    sd({ type: 'merge', id: keep!.id, patch: drawingFromStrokes(strokes, noteColor(keep!), keep!.note?.strokeCm ?? strokeCm), remove: rest.map((i) => i.id) });
    drawSession.current = [...drawSession.current.filter((id) => !touching.some((t) => t.id === id)), keep!.id];
  };
  const [wallDraft, setWallDraft] = useState<Vec2[]>([]);
  const [wallExtend, setWallExtend] = useState<WallExtend | null>(null);
  const setDraft = (points: Vec2[], extend?: WallExtend) => {
    setWallDraft(points);
    if (extend) setWallExtend(extend);
    else if (!points.length) setWallExtend(null);
  };
  const setWallTool = (on: boolean) => {
    setWallToolState(on);
    setDraft([]);
    if (on) {
      if (isUpright()) setSheetOpen(false);
      setMode('scene');
      setSelected(null);
      setTool('move');
    }
  };
  const finishWalls = (closed: boolean) => {
    const extending = wallExtend && items.find((i) => i.id === wallExtend.wallId);
    if (extending) {
      const patches = extendWall(extending, wallExtend.atStart, wallDraft, closed, items);
      if (patches.length) sd({ type: 'updateMany', patches });
    } else {
      const wall = wallFromChain(uid(), wallDraft, closed);
      if (wall) sd({ type: 'add', setItems: [wall], items: [] });
    }
    setDraft([]); // keep the tool on to draw the next room
  };
  const insertCorner = (wallId: string, seg: number, offsetCm: number) => {
    const wall = items.find((i) => i.id === wallId);
    if (wall) sd({ type: 'updateMany', patches: insertWallCorner(wall, seg, offsetCm, items) });
  };
  /** The Finish button: keep what was drawn and leave the tool. */
  const doneWalls = () => {
    finishWalls(false);
    setWallTool(false);
  };
  useBackCloses({ tool: () => (drawing ? setDrawing(false) : doneWalls()), sheet: () => setSheetOpen(false) });
  /** Any other action (selecting, adding, another tool, a dialog) ends wall drawing, keeping what was drawn. */
  const leaveWalls = () => wallTool && doneWalls();
  const chooseTool = (t: Tool) => {
    leaveWalls();
    setTool(t);
    setScaling(false);
  };
  /** Scale (drawings): a corner handle on the selected drawing resizes it. */
  const [scaling, setScaling] = useState(false);
  useEffect(() => {
    if (selection.length || dialog) leaveWalls();
  }, [selection, dialog]);
  // Scale is for the drawing it was turned on for.
  useEffect(() => setScaling(false), [selection.join(',')]);

  const deleteSelected = () => {
    if (selection.length) sd({ type: 'delete', ids: selection });
    setSelection([]);
  };

  const viewCenter = () => {
    const v = view ?? { x: 0, y: 0, scale: 1 };
    // The middle of what's free, so a new item isn't put under the camera window
    // (phones: near the top of it, above the selection bar).
    const f = aboveSheet();
    return { x: (f.x + f.w / 2 - v.x) / v.scale, y: (f.y + f.h * (f.y > 0 && !sheetOpen ? 0.2 : 0.5) - v.y) / v.scale };
  };

  const addItem = (added: Item) => {
    leaveWalls();
    // A new camera starts on the nearest actor already on the plan (it turns to keep them framed).
    let item = added;
    if (item.kind === 'camera' && !item.camera?.focusActorId && !item.camera?.twoShot) {
      const cast = items.filter((i) => i.kind === 'person' && i.actorId && !i.hidden);
      const near = cast.sort((a, b) => Math.hypot(a.pos.x - item.pos.x, a.pos.y - item.pos.y) - Math.hypot(b.pos.x - item.pos.x, b.pos.y - item.pos.y))[0];
      if (near) item = { ...item, camera: { ...item.camera, focusActorId: near.actorId } };
    }
    // Phones: the sheet covers most of the plan, so it gets out of the way to show what was added.
    if (isUpright()) setSheetOpen(false);
    const isSet = item.kind === 'set';
    sd({ type: 'add', setItems: isSet ? [item] : [], items: isSet ? [] : [item] });
    // A new camera's view opens in the camera window straight away.
    if (item.kind === 'camera' && prefs.camera3d !== false) camera3d.dock(item.id);
    // Adding from a category's panel stays there; in All it stays in All.
    if (mode !== 'all') setMode(modeOf(item));
    setSelected(item.id);
  };

  const place = (req: PlaceRequest, at?: Vec2) => {
    const pos = at ?? viewCenter();
    if ('library' in req && isOpening(req.library.id)) {
      // A door or window dropped on (or placed near) a wall goes into it.
      // Doors and windows only live in walls: they go into the nearest one.
      const hit = nearestWall(pos, items, Infinity);
      if (!hit) return;
      const base: Item = { id: uid(), kind: 'set', catalogId: req.library.id, pos, rotationDeg: 0, sizeCm: { ...req.library.sizeCm } };
      addItem({ ...base, ...seatOpening(base, hit, req.library.sizeCm.w) });
      return;
    }
    const added: Item =
      'fixture' in req
        ? { id: uid(), kind: 'light', catalogId: req.fixture.id, pos, rotationDeg: 0, light: { unitId: nextUnitId(items) } }
        : {
            id: uid(),
            kind: req.library.kind,
            catalogId: req.library.id,
            pos,
            rotationDeg: 0,
            ...(req.library.kind === 'light' ? { light: { unitId: nextUnitId(items) } } : {}),
            ...(req.library.kind === 'note'
              ? {
                  note: {
                    text: req.library.shape === 'note-arrow' ? '' : req.library.shape === 'note-area' ? 'Area' : 'Note',
                    color: NOTE_DEFAULT_COLOR,
                    // Quick-pick bent arrows come bent.
                    ...(req.library.shape === 'note-arrow' && req.library.style ? { arrow: req.library.style as ArrowStyle } : {}),
                  },
                }
              : {}),
          };
    // Dropped on a goal post, a light goes straight onto its pole; a person onto the prop there, a camera onto a dolly.
    addItem({ ...added, ...(at && (dragToPole(added, pos, items) ?? dragToDolly(added, pos, items) ?? dragToProp(added, 'standing', pos, items))) });
  };

  const placeActor = (actorId: string) =>
    addItem({ id: uid(), kind: 'person', catalogId: 'generic.person', actorId, pos: viewCenter(), rotationDeg: 180 });

  /** Create a new cast member and put them in the scene. */
  const newPerson = (role: CastRole) => {
    const actor = newActor(project.actors, { role });
    dispatch({ type: 'addActor', actor });
    placeActor(actor.id);
  };

  /** Ctrl+D (next to the original) or Alt + drag (`patch` = where it was dropped). */
  const duplicate = (src: Item, patch?: Partial<Item>) => {
    // Something with attachments is copied with everything attached to it.
    const group = assemblyOf(src, items);
    if ((group.length > 1 || isGoalPost(src)) && !patch) return duplicateMany(group.map((i) => i.id));
    // A copy dropped on the plan stands by itself; one made next to the original stays on the pole.
    const on = src.light?.onPole;
    if (src.actorId) return; // a person appears once per scene
    const copy: Item = structuredClone({
      ...src,
      id: uid(),
      locked: undefined,
      attachedTo: undefined,
      ...(patch ?? { pos: { x: src.pos.x + 50, y: src.pos.y + 50 } }),
    });
    if (copy.light) copy.light.unitId = nextUnitId(items);
    if (copy.light && on) copy.light.onPole = patch ? undefined : { ...on, atCm: on.atCm + (on.atCm > 0 ? -50 : 50) };
    copy.onProp = undefined;
    // A door or window copy goes next to the original in the same wall.
    if (!patch && copy.inWall) copy.inWall.offsetCm += (copy.sizeCm?.w ?? 90) + 20;
    // A wall copy brings its doors and windows.
    const openings = src.wall
      ? scene.setItems
          .filter((i) => i.inWall?.wallId === src.id)
          .map((i) => structuredClone({ ...i, id: uid(), inWall: { ...i.inWall!, wallId: copy.id } }))
      : [];
    const isSet = scene.setItems.some((i) => i.id === src.id);
    sd({ type: 'add', setItems: isSet ? [copy, ...openings] : [], items: isSet ? [] : [copy] });
    setSelected(copy.id);
  };

  /** Several items at once (Ctrl+D, or Alt + drag of a selection), moved by `delta`. */
  const duplicateMany = (ids: string[], delta: Vec2 = { x: 50, y: 50 }) => {
    const srcs = items.filter((i) => ids.includes(i.id) && !i.actorId);
    // New ids up front, so copies attached to each other stay attached (to the copies).
    const newIds = new Map(srcs.map((s) => [s.id, uid()]));
    const wallIds = new Map<string, string>();
    for (const s of srcs) if (s.wall) wallIds.set(s.id, newIds.get(s.id)!);
    const added: Item[] = [];
    const toSet = new Set<string>();
    const picked: string[] = [];
    const copyOf = (src: Item, id: string, inWall?: Item['inWall']): Item => {
      if (scene.setItems.some((x) => x.id === src.id)) toSet.add(id);
      const c: Item = structuredClone({ ...src, id, locked: undefined, pos: { x: src.pos.x + delta.x, y: src.pos.y + delta.y } });
      const to = src.attachedTo && newIds.get(src.attachedTo.to);
      c.attachedTo = to ? { ...src.attachedTo!, to } : undefined;
      if (inWall) c.inWall = inWall;
      if (c.light) c.light.unitId = nextUnitId([...items, ...added]);
      if (c.light?.onPole) c.light.onPole = newIds.has(c.light.onPole.to) ? { ...c.light.onPole, to: newIds.get(c.light.onPole.to)! } : undefined;
      if (c.onProp) c.onProp = newIds.has(c.onProp.to) ? { ...c.onProp, to: newIds.get(c.onProp.to)! } : undefined;
      added.push(c);
      return c;
    };
    for (const src of srcs) {
      if (src.inWall && wallIds.has(src.inWall.wallId)) continue; // comes with its wall
      if (src.wall) {
        const id = wallIds.get(src.id)!;
        picked.push(copyOf(src, id).id);
        for (const o of scene.setItems) if (o.inWall?.wallId === src.id) copyOf(o, uid(), { ...o.inWall, wallId: id });
      } else if (src.inWall) {
        picked.push(copyOf(src, uid(), { ...src.inWall, offsetCm: src.inWall.offsetCm + (src.sizeCm?.w ?? 90) + 20 }).id);
      } else picked.push(copyOf(src, newIds.get(src.id)!).id);
    }
    sd({ type: 'add', setItems: added.filter((i) => toSet.has(i.id)), items: added.filter((i) => !toSet.has(i.id)) });
    setSelection(picked);
  };

  const duplicateScene = (id: string) => {
    const src = project.scenes.find((s) => s.id === id);
    if (!src) return;
    const ids = new Map([...src.setItems, ...src.items].map((i) => [i.id, uid()]));
    const renew = (i: Item): Item => ({
      ...i,
      id: ids.get(i.id)!,
      ...(i.inWall ? { inWall: { ...i.inWall, wallId: ids.get(i.inWall.wallId) ?? i.inWall.wallId } } : {}),
      ...(i.attachedTo ? { attachedTo: { ...i.attachedTo, to: ids.get(i.attachedTo.to) ?? i.attachedTo.to } } : {}),
      ...(i.onProp ? { onProp: { ...i.onProp, to: ids.get(i.onProp.to) ?? i.onProp.to } } : {}),
      ...(i.light?.onPole ? { light: { ...i.light, onPole: { ...i.light.onPole, to: ids.get(i.light.onPole.to) ?? i.light.onPole.to } } } : {}),
    });
    const copy: SceneDoc = structuredClone({
      ...src,
      id: uid(),
      name: `${src.name} copy`,
      looks: src.looks?.map((l) => ({ ...l, id: uid(), lights: Object.fromEntries(Object.entries(l.lights).map(([k, v]) => [ids.get(k) ?? k, v])) })),
      shots: src.shots?.map((x) => ({ ...x, id: uid(), cameraId: ids.get(x.cameraId) ?? x.cameraId })),
      setItems: src.setItems.map(renew),
      items: src.items.map(renew),
    });
    dispatch({ type: 'addScene', scene: copy, afterId: id });
    setSceneId(copy.id);
  };

  const openProject = (p: Project) => {
    setTracing(null);
    act({ type: 'load', project: p });
    setSceneId(p.scenes[0]!.id);
    setSelected(null);
    setView(null);
  };

  /** Turn every selected item that can turn (not locked, not following a person). */
  /** Hang `childId` on `parentId` where it is now (a light meter far from a person goes in front of their face). */
  const attach = (childId: string, parentId: string) => {
    const child = items.find((i) => i.id === childId);
    const parent = items.find((i) => i.id === parentId);
    if (!child || !parent || !canAttach(child, parent, items)) return;
    if (rides(child, parent)) return void sd({ type: 'update', id: childId, patch: mountOn(child, parent) });
    const far = Math.hypot(child.pos.x - parent.pos.x, child.pos.y - parent.pos.y) > 150;
    const attachedTo = isMeter(child) && parent.kind === 'person' && far ? { to: parent.id, offset: { x: 0, y: -35 }, rotDeg: 0 } : attachmentFor(child, parent);
    sd({ type: 'update', id: childId, patch: { attachedTo } });
  };
  const detach = (ids: string[]) => {
    const patches = items.filter((i) => ids.includes(i.id) && i.attachedTo).map((i) => ({ id: i.id, patch: { attachedTo: undefined } }));
    if (patches.length) sd({ type: 'updateMany', patches });
  };


  /** Download the project (with its gear list) as a file. */
  const saveFile = async () => {
    const blob = new Blob([toProjectFile(project, gearLists, await imagesOf(project))], { type: 'application/json' });
    if ((await download(blob, projectFileName(project))) && !viewOnly) setBackup(noteSaved(project.id));
  };

  /** Open a project file as a new project on this device (its gear list comes along). */
  const openFile = async (file: File) => {
    const r = parseProjectFile(await file.text().catch(() => ''), uid());
    if (!r.ok) {
      await confirm({ title: "Couldn't open the file", message: r.error, confirm: 'OK' });
      return;
    }
    const list = r.gearList;
    if (list && !gearLists.some((l) => l.id === list.id)) setGearLists((ls) => [...ls, list]);
    openProject(await adoptImages(r.project, r.images, uid));
    if (r.dropped) setToast(`${r.dropped} damaged item${r.dropped > 1 ? 's' : ''} in this file couldn't be placed and ${r.dropped > 1 ? 'were' : 'was'} left out.`);
  };

  // ---- A plan opened from a link ----
  const leaveShared = () => window.history.replaceState(null, '', window.location.pathname + window.location.search);
  useEffect(() => {
    const open = async () => {
      if (!window.location.hash.startsWith(SHARE_PREFIX)) return;
      const r = await unpackProject(window.location.hash.slice(SHARE_PREFIX.length), uid);
      if (!r.ok) {
        leaveShared();
        await confirm({ title: "Couldn't open the link", message: r.error, confirm: 'OK' });
        return;
      }
      leaveWalls();
      setDialog(null);
      setMode('all');
      setViewOnly(true);
      openProject(r.project);
    };
    void open();
    const again = () => void open();
    window.addEventListener('hashchange', again);
    return () => window.removeEventListener('hashchange', again);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** Keep the shared plan as a project of one's own, to change. */
  const keepShared = () => {
    leaveShared();
    setViewOnly(false);
    setSelected(null);
    setToast('Your own copy, kept on this device.');
  };
  const closeShared = () => {
    leaveShared();
    openProject(loadStartProject() ?? sampleProject());
    setViewOnly(false);
  };
  /** A tap on a shared plan reads what's there. */
  const lookAt = (at: Vec2) => {
    const near = 22 / (view?.scale ?? 1);
    const hit = items
      .filter((i) => !i.hidden && !i.wall && !i.inWall)
      .map((i) => ({ i, d: Math.hypot(i.pos.x - at.x, i.pos.y - at.y), r: Math.max(near, Math.max(itemLook(i).w, itemLook(i).d) / 2) }))
      .filter((x) => x.d <= x.r)
      // Small things on big ones (a light over a table) come first.
      .sort((a, b) => a.r - b.r || a.d - b.d)[0];
    setSelected(hit?.i.id ?? null);
  };

  // ---- Tracing a picture of the real place ----
  const traceInput = useRef<HTMLInputElement>(null);
  const [tracing, setTracingState] = useState<{ pdf?: PdfPages; page: number; busy: boolean } | null>(null);
  const setTracing = (t: { pdf?: PdfPages; page: number; busy: boolean } | null) =>
    setTracingState((was) => {
      if (was?.pdf && was.pdf !== t?.pdf) was.pdf.close();
      return t;
    });
  // The picture being traced belongs to its scene.
  useEffect(() => setTracing(null), [scene.id]);
  const startTrace = async (file: File) => {
    leaveWalls();
    setDrawingState(false);
    setSelected(null);
    setSheetOpen(false);
    setToast('Opening the picture…');
    let pdf: PdfPages | undefined;
    try {
      if (isPdf(file)) pdf = await (await import('./pdf')).openPdf(await file.arrayBuffer());
      const src = pdf ? await pdfPage(pdf, 1, uid()) : await traceImage(file, uid());
      if (traceNow.current.sceneId !== scene.id) {
        // Gone to another scene meanwhile.
        pdf?.close();
        return setToast(null);
      }
      const v = view ?? { x: 0, y: 0, scale: 1 };
      const f = freeArea(size.width, size.height);
      // As big as fits what's free on screen, until its scale is set.
      const widthCm = Math.min(f.w, f.h / src.ratio) * 0.85 / v.scale;
      const pos = { x: (f.x + f.w / 2 - v.x) / v.scale, y: (f.y + f.h / 2 - v.y) / v.scale };
      sd({ type: 'trace', trace: { imageId: src.imageId, ratio: src.ratio, widthCm, pos, rotationDeg: 0, opacity: 0.6 } });
      setTracing({ pdf, page: 1, busy: false });
      setToast(src.temporary ? "This browser won't keep the picture: save the project to a file before you close it." : null);
    } catch {
      pdf?.close();
      setToast("Couldn't open that. Use a PDF, or a JPEG or PNG picture.");
    }
  };
  /** What's being traced now: a page takes a moment, and by then it may be moved, put away or another scene's. */
  const traceNow = useRef<{ pdf?: PdfPages; trace?: Trace; sceneId: string }>({ sceneId: scene.id });
  traceNow.current = { pdf: tracing?.pdf, trace: scene.trace, sceneId: scene.id };
  const tracePage = async (n: number) => {
    const t = tracing;
    if (!t?.pdf || !scene.trace) return;
    setTracing({ ...t, page: n, busy: true });
    try {
      const src = await pdfPage(t.pdf, n, uid());
      const now = traceNow.current;
      if (now.pdf !== t.pdf || !now.trace) return;
      sd({ type: 'trace', trace: { ...now.trace, imageId: src.imageId, ratio: src.ratio } });
      setTracing({ ...t, page: n, busy: false });
    } catch {
      if (traceNow.current.pdf !== t.pdf) return;
      setToast("Couldn't read that page.");
      setTracing({ ...t, busy: false });
    }
  };

  // ---- Shot list ----
  const keepShot = (cam: Item, picture: Promise<HTMLCanvasElement | null>) => {
    // On the list at once; its picture follows when the view has finished loading.
    const stillId = uid();
    void picture.then((c) => c && putImage(stillId, toJpeg(c, c.width, c.height, 640, 0.82).data));
    const shots = scene.shots ?? [];
    const label = displayLabel(cam, project.actors) || itemName(cam);
    const heightCm = cam.camera?.heightCm;
    const shot: SceneShot = {
      id: uid(),
      name: '',
      cameraId: cam.id,
      cameraLabel: label,
      catalogId: cam.catalogId,
      pos: { ...cam.pos },
      rotationDeg: cam.rotationDeg,
      camera: structuredClone({ ...cam.camera, ...(heightCm == null ? {} : { heightCm }) }),
      framing: framingOf(cam, items, project.actors, (i) => displayLabel(i, project.actors) || itemName(i)),
      stillId,
    };
    sd({ type: 'shots', shots: [...shots, shot] });
    setToast(`Kept as shot ${shotCode(project.scenes.findIndex((s) => s.id === scene.id) + 1, shots.length)} (Reports › Shot list)`);
  };
  const recall = (id: string, shot: SceneShot) => {
    const camId = project.scenes.find((s) => s.id === id)?.items.some((i) => i.id === shot.cameraId) ? shot.cameraId : uid();
    setDialog(null);
    if (id !== scene.id) setSceneId(id);
    dispatch({ type: 'scene', sceneId: id, action: { type: 'recallShot', id: shot.id, newId: camId } });
    if (prefs.camera3d !== false) camera3d.dock(camId);
  };

  const exportOpts = prefs.exportOpts ?? DEFAULT_EXPORT;
  /** While an image export runs (the plan may zoom out to fit, or step through scenes). */
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  /** Save this scene (or every scene) as an image, one click: named from the project and scene. */
  const exportImage = async (all = false) => {
    if (exporting || !size.width) return;
    leaveWalls();
    setExporting(true);
    const keepView = view;
    const keepScene = sceneId;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const saved: string[] = [];
    let folder: string | null = null;
    let failed = '';
    try {
      await fontsReady();
      // Every scene with something in it.
      const full = project.scenes.filter((s) => sceneItems(s).length);
      for (const s of all && full.length ? full : [savedScene]) {
        if (s.id !== sceneId) {
          setSceneId(s.id);
          await wait(400);
        }
        const v = exportOpts.area === 'plan' || s.id !== keepScene ? fitView(sceneItems(s), size.width, size.height, 0.85) : keepView;
        if (!v) continue;
        setView(v);
        await wait(300);
        const pr = exportPixelRatio(exportOpts);
        const plan = exportRef.current?.canvas(pr);
        if (!plan) continue;
        const cams = exportOpts.cameras === false || prefs.camera3d === false ? [] : openCams(sceneItems(s));
        const pictures = await cameraPictures(cams.map((c) => c.id), cameraRow(cams.length, plan.width, pr).w);
        const blob = await composeImage(plan, {
          cameras: pictures.map((p) => {
            const cam = cams.find((c) => c.id === p.id)!;
            return { name: displayLabel(cam, project.actors) || itemName(cam), picture: p.picture };
          }),
          mime: exportOpts.format === 'jpeg' ? 'image/jpeg' : 'image/png',
          title: exportOpts.title ? [project.name || 'Untitled project', s.name, isoDate()] : null,
          pxPerCm: v.scale * pr,
          bg: colors.canvas,
          ink: colors.label,
          k: pr,
        });
        const r = await saveImage(blob, fileBase(project.name, s.name), imageExt(exportOpts));
        // They said no.
        if (!r) break;
        saved.push(r.name);
        folder = r.folder;
      }
    } catch (e) {
      failed = `Couldn't save the image: ${(e as Error).message}`;
    } finally {
      setSceneId(keepScene);
      setView(keepView);
      setExporting(false);
    }
    if (failed) setToast(failed + (saved.length ? ` (${saved.length} saved before that)` : ''));
    else if (saved.length) setToast(`Saved ${saved.length > 1 ? `${saved.length} images` : saved[0]} to ${folder ?? 'Downloads'}`);
  };

  /** Back to the template layout (or an empty plan), after asking. */
  const resetScene = async () => {
    const ok = await confirm({
      title: `Reset ${scene.name}?`,
      message: scene.baseline
        ? 'The scene goes back to its template layout. Undo can bring your changes back.'
        : 'The scene goes back to an empty plan. Undo can bring your changes back.',
      confirm: 'Reset',
    });
    if (ok) {
      leaveWalls();
      sd({ type: 'reset' });
      setSelected(null);
      if (scene.baseline) setView(null);
    }
  };
  const nextTheme = () => setPrefs((p) => ({ ...p, theme: (p.theme ?? 'dark') === 'dark' ? 'light' : p.theme === 'light' ? 'auto' : 'dark' }));
  const openSchedule = async () => {
    if (exporting) return;
    leaveWalls();
    // The whole plan, whatever part of it is on screen.
    const keepView = view;
    if (size.width && items.length) {
      setExporting(true);
      setView(fitView(items, size.width, size.height, 0.85));
      await fontsReady();
      await new Promise((r) => setTimeout(r, 150));
    }
    setPlanImage(exportRef.current?.png() ?? null);
    setView(keepView);
    setExporting(false);
    setDialog('schedule');
  };

  // Camera views: every camera in the scene has its live view open, unless it was closed (kept
  // with the device's settings, so closed ones stay closed after a reload). Each live view is its
  // own 3D engine, so only the first few show (fewer on phones).
  const dockMax = usePhone() ? 2 : 4;
  const closedViews = prefs.closedViews ?? [];
  const sceneCams = items.filter((i) => i.kind === 'camera' && !i.hidden).map((i) => i.id);
  /** The cameras of a scene whose live views are open. */
  const openCams = (all: Item[]) => all.filter((i) => i.kind === 'camera' && !i.hidden && !closedViews.includes(i.id)).slice(0, dockMax);
  const dockedKey = openCams(items).map((c) => c.id).join(',');
  const keepShotNow = useRef(keepShot);
  keepShotNow.current = keepShot;
  const camera3d = useMemo(
    () => ({ on: prefs.camera3d !== false, haze: scene.haze ?? prefs.haze ?? 0.35, grid: prefs.grid !== false, feet: prefs.units === 'imperial',
      setHaze: (haze: number) => dispatch({ type: 'scene', sceneId: scene.id, action: { type: 'haze', haze } }),
      setExposure: (id: string, exposure: CameraExposure) => dispatch({ type: 'scene', sceneId: scene.id, action: { type: 'exposure', id, exposure } }),
      fly: (id: string, patch: Partial<Omit<Item, 'id'>>) => dispatch({ type: 'scene', sceneId: scene.id, action: { type: 'fly', id, patch } }),
      slideEnd: () => dispatch({ type: 'slideEnd' }),
      keepShot: viewOnly ? null : (cam: Item, picture: Promise<HTMLCanvasElement | null>) => keepShotNow.current(cam, picture),
      docked: dockedKey ? dockedKey.split(',') : [],
      dock: (id: string) => {
        // Phones: the views take the top of the plan, so the sheet makes way.
        if (isUpright()) setSheetOpen(false);
        setPrefs((p) => {
          const closed = (p.closedViews ?? []).filter((x) => x !== id);
          // Past the limit, the last open one makes room.
          const open = [...sceneCams.filter((x) => x !== id && !closed.includes(x)), id];
          if (open.length > dockMax) {
            const drop = open.filter((x) => x !== id).slice(dockMax - 1);
            closed.push(...drop);
          }
          return { ...p, closedViews: closed };
        });
      },
      // Closing one doesn't bring up another that was past the limit.
      undock: (id: string) =>
        setPrefs((p) => {
          const closed = p.closedViews ?? [];
          return { ...p, closedViews: [...new Set([...closed, ...sceneCams.filter((x) => !closed.includes(x)).slice(dockMax), id])] };
        }),
    }),
    [viewOnly, prefs.camera3d, prefs.haze, prefs.grid, prefs.units, scene.id, scene.haze, dockedKey, sceneCams.join(','), dockMax],
  );

  /** "Open project file…" from the File menu picks a file through this hidden input. */
  const openFileInput = useRef<HTMLInputElement>(null);
  const imageLabel = exportOpts.format === 'jpeg' ? 'JPEG' : 'PNG';

  const addTemplate = (t: TemplateDefinition, values: TemplateValues) => {
    // The template replaces the scene, so it starts from the middle, with the whole cast free
    // to be placed again and lights numbered from L1.
    const r = applyTemplate(t, values, { origin: { x: 0, y: 0 } });
    const cast = castTemplateItems(r.shots.flatMap((s) => s.items), project.actors, [], kind, r.setItems);
    const numbered: Item[] = [];
    for (const i of cast.items) {
      if (i.kind === 'light' && !i.light?.unitId) i.light = { ...i.light, unitId: nextUnitId(numbered) };
      numbered.push(i);
    }
    leaveWalls();
    setSelection([]);
    for (const actor of cast.added) dispatch({ type: 'addActor', actor });
    sd({ type: 'applyTemplate', setItems: r.setItems, items: cast.items });
    setDialog(null);
    setView(null); // fit the new layout
  };

  const saveList = (list: GearList) => setGearLists((ls) => ls.map((l) => (l.id === list.id ? list : l)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (viewOnly || tracing || dialog || document.querySelector('.dialog')) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      // Text boxes keep their own undo; a slider, tick box or colour just used has none, so there it's the plan's.
      const field = (e.target as HTMLElement).closest('input, textarea, select');
      const textless = field?.matches('input[type="range"], input[type="checkbox"], input[type="color"]');
      if (field && !(textless && mod && (k === 'z' || k === 'y'))) return;
      // Ctrl (or Ctrl+Shift, where the browser keeps Ctrl+number for tabs) + 1–9 groups the
      // selection; Shift + 1–9 picks that group.
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
      if (digit && mod) {
        e.preventDefault();
        if (selection.length) sd({ type: 'setGroup', slot: Number(digit), ids: selection });
        return;
      }
      if (digit && e.shiftKey) {
        e.preventDefault();
        pickGroup(Number(digit));
        return;
      }
      if (mod && k === 'z') {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? 'redo' : 'undo' });
      } else if (mod && k === 'y') {
        e.preventDefault();
        dispatch({ type: 'redo' });
      } else if (mod && k === 'd') {
        e.preventDefault();
        if (selectedItem) duplicate(selectedItem);
        else if (selection.length > 1) duplicateMany(selection);
      } else if (mod && k === 'a') {
        e.preventDefault();
        setSelection(items.filter((i) => !i.hidden && inMode(i, mode) && !prefs.layers?.[modeOf(i)]?.hidden && !prefs.layers?.[modeOf(i)]?.locked).map((i) => i.id));
      } else if (mod) {
        return;
      } else if (e.key === '?' || k === 'f1') {
        e.preventDefault();
        setDialog('help');
      } else if (k === 'w') {
        chooseTool('move');
      } else if (k === 'r') {
        chooseTool('rotate');
      } else if (k === 's') {
        setPickMode((on) => !on);
      } else if (k >= '0' && k <= '5') {
        switchMode(EDIT_MODES[Number(k)]!.id);
      } else if (k === 'escape') {
        if (drawing) setDrawing(false);
        else if (wallTool && wallDraft.length) setDraft([]);
        else if (wallTool) setWallTool(false);
        else if (pickMode) setPickMode(false);
        else setSelected(null);
      } else if (k === 'enter' && wallTool) {
        finishWalls(false);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        deleteSelected();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /** Glide to a view (zoom buttons, fit) instead of jumping. */
  const glide = useRef(0);
  const animateView = (to: View) => {
    const from = view;
    cancelAnimationFrame(glide.current);
    if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return setView(to);
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 220);
      const e = 1 - (1 - k) ** 3; // ease out
      // Scale moves in log space so zooming feels even; the point under the centre stays put.
      const scale = from.scale * (to.scale / from.scale) ** e;
      setView({ scale, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e });
      if (k < 1) glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  };
  /** What's free of the plan; on phones the settings open in a sheet over its lower part. */
  const aboveSheet = () => {
    const sheet = isUpright() ? document.querySelector<HTMLElement>('.panel.open:not(.tall)') : null;
    const area = freeArea(size.width, size.height);
    if (!sheet) return area;
    const top = size.height - sheet.offsetHeight;
    // With no room left between the cameras and the sheet, the space above the sheet will do.
    return top - area.y > 80 ? { ...area, h: top - area.y } : { x: 0, y: 0, w: size.width, h: top };
  };
  // Phones: the sheet opening doesn't hide the plan: that moves up above it, and back once it's closed.
  const moved = useRef<{ from: View; to: View; area: { h: number } } | null>(null);
  useEffect(() => {
    if (!isUpright() || !view || !items.length) return;
    if (!sheetOpen) {
      const m = moved.current;
      moved.current = null;
      if (!m) return;
      if (Math.abs(view.scale / m.to.scale - 1) < 0.01 && Math.hypot(view.x - m.to.x, view.y - m.to.y) < 4) animateView(m.from);
      // Looked elsewhere meanwhile: what was in the middle above the sheet is in the middle again.
      else animateView({ ...view, y: view.y + (freeArea(size.width, size.height).h - m.area.h) / 2 });
      return;
    }
    const area = aboveSheet();
    const seen = (i: Item) => {
      const [x, y] = [view.x + i.pos.x * view.scale, view.y + i.pos.y * view.scale];
      return x > area.x + 20 && x < area.x + area.w - 20 && y > area.y + 20 && y < area.y + area.h - 20;
    };
    moved.current = { from: view, to: view, area };
    if (selectedItem ? seen(selectedItem) : items.every(seen)) return;
    const to = selectedItem ? viewOf(selectedItem, area) : fitView(items, area.w, area.h);
    const at = selectedItem ? to : { ...to, x: to.x + area.x, y: to.y + area.y };
    moved.current = { from: view, to: at, area };
    animateView(at);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetOpen]);
  // On its side, the panel going away or coming back leaves what was in the middle there.
  const wide = useRef(size);
  useEffect(() => {
    const was = wide.current;
    wide.current = size;
    if (isPhone() && !isUpright() && was.width && was.width !== size.width && was.height === size.height) setView((v) => v && { ...v, x: v.x + (size.width - was.width) / 2 });
  }, [size]);
  const viewOf = (item: Item, area: { x: number; y: number; w: number; h: number }): View => {
    const fit = fitView([item], area.w, area.h);
    const at = { x: (area.w / 2 - fit.x) / fit.scale, y: (area.h / 2 - fit.y) / fit.scale };
    const scale = Math.min(view!.scale, fit.scale);
    return { scale, x: area.x + area.w / 2 - at.x * scale, y: area.y + area.h / 2 - at.y * scale };
  };
  /** Brings an item to the middle of what's free of the plan (zooming out only if it wouldn't fit). */
  const showItem = (id: string) => {
    const item = items.find((i) => i.id === id);
    if (!item || !view) return;
    animateView(viewOf(item, aboveSheet()));
  };
  /**
   * Turns the first open camera view to an item picked in the list, so it's in the middle of the
   * frame. Like flying the camera, it lets go of whoever it followed; one undo step.
   */
  const swing = useRef(0);
  const lookAtItem = (id: string) => {
    cancelAnimationFrame(swing.current);
    const item = items.find((i) => i.id === id);
    if (!item || item.hidden || item.kind === 'camera' || item.kind === 'note' || prefs.camera3d === false || !document.querySelector('.camera-dock:not(.folded)')) return;
    const cam = openCams(items).find((c) => !c.locked);
    // Already framing them, and keeps doing so.
    if (!cam || (item.actorId && cam.camera?.focusActorId === item.actorId) || cam.camera?.focusItemId === id) return;
    const scene3 = sceneFor(cam, items, project.actors);
    const to = turnTo(cam, item, scene3);
    if (!to) return;
    const from = { rotationDeg: cam.rotationDeg, pitchDeg: scene3.camera.pitchDeg };
    const turn = ((((to.rotationDeg - from.rotationDeg) % 360) + 540) % 360) - 180;
    const t0 = performance.now();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    camera3d.slideEnd();
    const step = (now: number) => {
      const k = still ? 1 : Math.min(1, Math.max(0, (now - t0) / 450));
      const e = k * k * (3 - 2 * k);
      const pose = { pos: cam.pos, heightCm: scene3.camera.heightCm, rotationDeg: (((from.rotationDeg + turn * e) % 360) + 360) % 360, pitchDeg: from.pitchDeg + (to.pitchDeg - from.pitchDeg) * e };
      camera3d.fly(cam.id, { rotationDeg: pose.rotationDeg, camera: flownCamera(cam.camera, pose) });
      if (k < 1) swing.current = requestAnimationFrame(step);
      else camera3d.slideEnd();
    };
    swing.current = requestAnimationFrame(step);
  };
  const zoomBy = (f: number) => view && animateView(zoomAt(view, f, { x: size.width / 2, y: size.height / 2 }));
  const power = circuitLoads(items, prefs.volts, prefs.breakerA ?? defaultBreakerA(prefs.volts));
  const powerWarn = power.circuits.some((c) => c.status === 'over');

  /** The File menu while looking at a shared plan. */
  const sharedEntries = (pre: string) => [
    { id: `${pre}-copy`, icon: <IconSave />, label: 'Make my own copy', hint: 'Kept on this device, to change', onClick: keepShared },
    { id: `${pre}-shared-image`, icon: <IconImage />, label: `Download image (${imageLabel})`, hint: 'This scene, named and numbered', onClick: () => void exportImage() },
    ...(pre === 'more'
      ? [
          { id: 'more-shared-walk', icon: <IconWalk />, label: 'Walk around the set', hint: 'In 3D, at eye level', disabled: items.length === 0, onClick: () => setDialog('walk') },
          { id: 'more-shared-shots', icon: <IconShot />, label: 'Shot list', hint: 'Camera set-ups', onClick: () => setDialog('shots') },
          { id: 'more-shared-schedule', icon: <IconSchedule />, label: 'Lighting schedule', hint: 'Printable', onClick: () => void openSchedule() },
          { id: 'more-shared-equipment', icon: <IconEquipment />, label: 'Equipment', hint: 'Everything to pack, with weights', onClick: () => setDialog('equipment') },
        ]
      : []),
    { id: `${pre}-close`, icon: <IconClose />, label: 'Close this plan', hint: 'Back to your own projects', onClick: closeShared },
  ];

  return (
    <Camera3DSettings.Provider value={camera3d}>
    <div className={`app ${viewOnly ? 'view-only' : ''} ${tracing && scene.trace ? 'is-tracing' : ''} ${dockedKey && prefs.camera3d !== false ? 'cam-window-open' : ''}`}>
      <header className="topbar">
        <div className="topbar-left">
          <span className="brand-mark" aria-hidden="true" />
          {viewOnly ? (
            <div className="shared-head">
              <span className="project-name">{project.name || 'Untitled project'}</span>
              {project.scenes.length > 1 && (
                <select
                  aria-label="Scene"
                  value={scene.id}
                  onChange={(e) => {
                    setSceneId(e.target.value);
                    setSelected(null);
                    setView(null);
                  }}
                >
                  {project.scenes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
              <span className="chip">View only</span>
            </div>
          ) : (
          <ProjectMenu
            backup={backupLabel(backup)}
            view3d={prefs.camera3d !== false}
            onView3d={(on) => setPrefs((p) => ({ ...p, camera3d: on }))}
            units={prefs.units ?? 'metric'}
            onUnits={(units) => setPrefs((p) => ({ ...p, units }))}
            project={project}
            scene={scene}
            onSelectScene={(id) => {
              setSceneId(id);
              setSelected(null);
            }}
            onAddScene={() => {
              const s = { id: uid(), name: `Scene ${project.scenes.length + 1}`, setItems: [], items: [] };
              dispatch({ type: 'addScene', scene: s });
              setSceneId(s.id);
              setSelected(null);
            }}
            gearList={activeList ? `${activeList.name}${gear.limit ? ' · picks limited to it' : ''}` : 'What you have or can rent for this job'}
            onGearList={() => setDialog('gear')}
            onRenameScene={(id, name) => dispatch({ type: 'renameScene', id, name })}
            onDuplicateScene={duplicateScene}
            onClearScene={(id) => dispatch({ type: 'scene', sceneId: id, action: { type: 'clear' } })}
            onDeleteScene={(id) => dispatch({ type: 'deleteScene', id })}
            onRename={(name) => dispatch({ type: 'setProject', patch: { name } })}
            onKind={(k) => dispatch({ type: 'setProject', patch: { kind: k } })}
            onSaveFile={saveFile}
            onOpenFile={openFile}
            onOpen={(id) => {
              const p = loadProject(id);
              if (p) openProject(p);
            }}
            onNew={() => {
              openProject(newProject(`Project ${listProjects().length + 1}`));
              setDialog('templates'); // start a new project by choosing narrative/doc and a layout
            }}
            onDelete={() => {
              deleteProject(project.id);
              const next = listProjects()[0];
              forgetBackup(project.id);
              openProject((next && loadProject(next.id)) || newProject());
            }}
          />
          )}
        </div>

        <div className="modes" role="tablist" aria-label="Category">
          {EDIT_MODES.map((m, i) => (
            <button
              key={m.id}
              id={`mode-${m.id}`}
              role="tab"
              aria-selected={mode === m.id}
              style={{ '--cat': `var(--cat-${m.id})` } as CSSProperties}
              onClick={() => tapMode(m.id)}
              title={`${MODE_HINT[m.id]} (${i})`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="tool-group" role="radiogroup" aria-label="Tool">
          <button
            id="tool-move"
            role="radio"
            aria-checked={tool === 'move'}
            className={`tool-btn ${tool === 'move' ? 'on' : ''}`}
            onClick={() => chooseTool('move')}
            title="Move: drag items (W)"
          >
            <IconMove /> <span className="lbl">Move</span> <kbd>W</kbd>
          </button>
          <button
            id="tool-rotate"
            role="radio"
            aria-checked={tool === 'rotate'}
            className={`tool-btn rotate ${tool === 'rotate' ? 'on' : ''}`}
            onClick={() => chooseTool('rotate')}
            title="Rotate: drag an item to turn it (R)"
          >
            <IconRotate /> <span className="lbl">Rotate</span> <kbd>R</kbd>
          </button>
        </div>

        <div className="btn-pair">
          <button id="undo" className="icon-btn" onClick={() => dispatch({ type: 'undo' })} disabled={!history.past.length} aria-label="Undo" title="Undo (Ctrl+Z)">
            <IconUndo />
          </button>
          <button id="redo" className="icon-btn" onClick={() => dispatch({ type: 'redo' })} disabled={!history.future.length} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">
            <IconRedo />
          </button>
        </div>

        <div className="topbar-right">
          <button id="walk-set" className="top-action" disabled={items.length === 0} onClick={() => setDialog('walk')} title="Walk around the set in 3D, at eye level (no camera moves)">
            <IconWalk /> <span className="lbl">Walk</span>
          </button>
          <button id="open-help" className="top-action" onClick={() => setDialog('help')} title="Help: keyboard shortcuts and mouse controls (?)" aria-label="Help">
            <IconHelp />
          </button>
          <button
            id="reset-scene"
            className="top-action"
            disabled={items.length === 0 && !scene.baseline}
            onClick={() => void resetScene()}
            title={scene.baseline ? 'Back to the template layout' : 'Back to an empty plan'}
          >
            <IconReset /> <span className="lbl">Reset</span>
          </button>
          <MenuButton
            id="open-file-menu"
            icon={<IconFile />}
            label="File"
            title="Save or open a project file, download the plan as an image"
            entries={viewOnly ? sharedEntries('file') : [
              { id: 'file-save', icon: <IconSave />, label: 'Save project file', hint: 'Download it, to open again later', onClick: () => void saveFile() },
              { id: 'file-open', icon: <IconOpen />, label: 'Open project file…', hint: 'A project saved from this app', onClick: () => openFileInput.current?.click() },
              { id: 'file-trace', icon: <IconTrace />, label: scene.trace ? 'Trace another picture…' : 'Trace a plan or photo…', hint: 'A PDF or picture of the place, to scale, under the plan', onClick: () => traceInput.current?.click() },
              { id: 'file-share', icon: <IconShare />, label: 'Share a link…', hint: 'For people who only need to look', onClick: () => setDialog('share') },
              { id: 'file-image', icon: <IconImage />, label: `Download image (${imageLabel})`, hint: 'This scene, named and numbered', disabled: items.length === 0, onClick: () => void exportImage() },
              { id: 'export-all-images', icon: <IconImage />, label: 'Download all scenes', hint: `One ${imageLabel} per scene`, onClick: () => void exportImage(true) },
              { id: 'export-settings', icon: <IconSliders />, label: 'Image settings', hint: 'Names, format, folder, area, quality, title', onClick: () => setDialog('export') },
            ]}
          />
          <input
            ref={openFileInput}
            id="file-open-input"
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void openFile(f);
            }}
          />
          <input
            ref={traceInput}
            id="trace-input"
            type="file"
            accept="image/*,.pdf,application/pdf"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void startTrace(f);
            }}
          />
          <button
            id="export-image"
            className="top-action"
            disabled={items.length === 0 || exporting}
            onClick={() => void exportImage()}
            title={`Download this scene as a ${imageLabel} image (settings in File › Image settings)`}
          >
            <IconExport /> <span className="lbl">{imageLabel}</span>
          </button>
          <MenuButton
            id="open-reports"
            icon={<IconSchedule />}
            label="Reports"
            title="Shot list, equipment list and lighting schedule"
            entries={[
              { id: 'open-shots', icon: <IconShot />, label: 'Shot list', hint: 'Camera set-ups with stills, printable as a storyboard', onClick: () => setDialog('shots') },
              { id: 'open-equipment', icon: <IconEquipment />, label: 'Equipment', hint: 'Everything to pack, with weights', onClick: () => setDialog('equipment') },
              {
                id: 'open-schedule',
                icon: <IconSchedule />,
                label: 'Lighting schedule',
                hint: 'Plan, lights, cameras, readings and power, printable',
                onClick: () => void openSchedule(),
              },
            ]}
          />
          <button
            id="theme-toggle"
            className="top-action icon-only"
            onClick={nextTheme}
            aria-label={`Theme: ${theme}`}
            title={`Theme: ${theme === 'dark' ? 'dark' : theme === 'light' ? 'light' : 'follows the device'} (click to change)`}
          >
            {theme === 'dark' ? <IconMoon /> : theme === 'light' ? <IconSun /> : <IconAutoTheme />}
          </button>
          {/* Phones: everything but the image button folds into one menu, so the bar keeps to one row. */}
          <MenuButton
            id="phone-more"
            icon={<IconMore />}
            label="More"
            title="More: project file, image settings, reports, help"
            entries={viewOnly ? sharedEntries('more') : [
              { id: 'more-walk', icon: <IconWalk />, label: 'Walk around the set', hint: 'In 3D, at eye level', disabled: items.length === 0, onClick: () => setDialog('walk') },
              { id: 'more-save', icon: <IconSave />, label: 'Save project file', hint: 'Download it, to open again later', onClick: () => void saveFile() },
              { id: 'more-open', icon: <IconOpen />, label: 'Open project file…', hint: 'A project saved from this app', onClick: () => openFileInput.current?.click() },
              { id: 'more-trace', icon: <IconTrace />, label: scene.trace ? 'Trace another picture…' : 'Trace a plan or photo…', hint: 'A PDF or picture of the place, to scale, under the plan', onClick: () => traceInput.current?.click() },
              { id: 'more-share', icon: <IconShare />, label: 'Share a link…', hint: 'For people who only need to look', onClick: () => setDialog('share') },
              { id: 'more-image', icon: <IconImage />, label: `Download image (${imageLabel})`, hint: 'This scene, named and numbered', disabled: items.length === 0 || exporting, onClick: () => void exportImage() },
              { id: 'more-all-images', icon: <IconImage />, label: 'Download all scenes', hint: `One ${imageLabel} per scene`, onClick: () => void exportImage(true) },
              { id: 'more-image-settings', icon: <IconSliders />, label: 'Image settings', hint: 'Names, format, area, quality, title', onClick: () => setDialog('export') },
              { id: 'more-shots', icon: <IconShot />, label: 'Shot list', hint: 'Camera set-ups with stills', onClick: () => setDialog('shots') },
              { id: 'more-equipment', icon: <IconEquipment />, label: 'Equipment', hint: 'Everything to pack, with weights', onClick: () => setDialog('equipment') },
              { id: 'more-schedule', icon: <IconSchedule />, label: 'Lighting schedule', hint: 'Printable', onClick: () => void openSchedule() },
              { id: 'more-templates', icon: <IconTemplates />, label: 'Templates', hint: 'Start the scene from a layout', onClick: () => setDialog('templates') },
              { id: 'more-reset', icon: <IconReset />, label: 'Reset scene', hint: scene.baseline ? 'Back to the template layout' : 'Back to an empty plan', disabled: items.length === 0 && !scene.baseline, onClick: () => void resetScene() },
              { id: 'more-theme', icon: theme === 'dark' ? <IconMoon /> : theme === 'light' ? <IconSun /> : <IconAutoTheme />, label: 'Light or dark', hint: `Now: ${theme === 'dark' ? 'dark' : theme === 'light' ? 'light' : 'follows the phone'}`, onClick: nextTheme },
              { id: 'more-help', icon: <IconHelp />, label: 'Help', hint: 'How to use the app', onClick: () => setDialog('help') },
            ]}
          />
        </div>
      </header>


      <main className="workspace">
        <CameraDock items={items} actors={project.actors} />
        <div
          className={`stage tool-${wallTool ? 'walls' : tool}`}
          ref={stageBox}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes(DRAG_TYPE)) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }
          }}
          onDrop={(e) => {
            // A tile dragged from the side panel lands where it is dropped.
            const ref = e.dataTransfer.getData(DRAG_TYPE);
            if (!ref || !view) return;
            e.preventDefault();
            const box = e.currentTarget.getBoundingClientRect();
            const at = { x: (e.clientX - box.left - view.x) / view.scale, y: (e.clientY - box.top - view.y) / view.scale };
            const [kindOf, id] = ref.split(':', 2) as [string, string];
            const fixture = kindOf === 'fixture' ? fixtureById(id) : undefined;
            const library = kindOf === 'lib' ? libraryItem(id) : undefined;
            if (fixture) place({ fixture }, at);
            else if (library) place({ library }, at);
          }}
        >
          {view && size.width > 0 && (
            <PlanCanvas
              width={size.width}
              height={size.height}
              view={view}
              onView={setView}
              scene={scene}
              savedScene={savedScene}
              actors={project.actors}
              dispatch={sd}
              selection={selection}
              onSelect={setSelected}
              onSelectMany={setSelection}
              groups={[...groups].sort((a, b) => b.ids.length - a.ids.length).map((g) => ({ ids: g.ids, color: groupColor(g) }))}
              onConfigure={configure}
              linkPreview={linkPreview}
              labelBoxesRef={labelBoxes}
              pickMode={pickMode && !wallTool}
              onDuplicateMany={duplicateMany}
              colors={colors}
              showGrid={prefs.grid}
              units={prefs.units ?? 'metric'}
              showShadows={prefs.shadows}
              meter={prefs.meter ? prefs.camera : null}
              layers={prefs.layers}
              showBeams={prefs.beams !== false}
              mode={mode}
              tool={tool}
              exportRef={exportRef}
              slideRef={planSlide}
              wallTool={wallTool}
              wallDraft={wallDraft}
              onWallDraft={setDraft}
              onWallFinish={finishWalls}
              onWallExit={() => setWallTool(false)}
              wallExtend={wallExtend}
              onWallInsert={insertCorner}
              wallSnap={prefs.wallSnap}
              onDuplicate={duplicate}
              drawPen={drawing ? { color: pen.color, px: PEN_WIDTHS.find((w) => w.id === pen.width)!.px } : null}
              onDrawStroke={drawStroke}
              onLive={setLive}
              scaleId={scaling && selectedItems.length === 1 && isScalable(selectedItems[0]!) ? selectedItems[0]!.id : null}
              onScale={(id, k) => {
                // Scale what's saved, not the live preview (which already shows the scale).
                const it = sceneItems(savedScene).find((i) => i.id === id);
                if (it && Math.abs(k - 1) > 0.01) sd({ type: 'update', id, patch: scaleItem(it, k) });
              }}
            />
          )}

          {viewOnly && view && (
            <>
              <GestureSheet label="Shared plan: drag to look around, tap anything to read how it's set" view={view} onView={setView} slide={planSlide} onTap={lookAt} cursor="grab" />
              {selectedItem && <SharedCard item={selectedItem} items={items} actors={project.actors} onClose={() => setSelected(null)} />}
            </>
          )}
          {!viewOnly && tracing && scene.trace && view && (
            <TraceBar
              key={scene.id}
              trace={scene.trace}
              view={view}
              onView={setView}
              onTrace={(trace, slide) => sd({ type: 'trace', trace, slide })}
              onSlideEnd={() => dispatch({ type: 'slideEnd' })}
              pages={tracing.pdf && { count: tracing.pdf.count, at: tracing.page, busy: tracing.busy, go: (n) => void tracePage(n) }}
              onDone={() => setTracing(null)}
            />
          )}

          {viewOnly || (tracing && scene.trace) ? null : drawing ? (
            <div className="canvas-topleft">
              <div className="tool-badge walls" role="status" aria-live="polite">
                Drawing<span className="mouse-only"> · pen, finger or mouse</span>
              </div>
              <div className="pick-bar on" role="toolbar" aria-label="Drawing">
                <button className="pick-btn done" onClick={() => setDrawing(false)}>
                  Finish drawing
                </button>
              </div>
            </div>
          ) : wallTool ? (
            <div className="canvas-topleft">
              <div className="tool-badge walls" role="status" aria-live="polite">
                {wallDraft.length ? (
                  `Draw walls · ${wallDraft.length} corner${wallDraft.length > 1 ? 's' : ''}`
                ) : (
                  <>
                    Draw walls · <span className="mouse-only">click</span>
                    <span className="touch-only">tap</span> to start
                  </>
                )}
              </div>
              {/* What the keyboard and right button do, for a finger. */}
              <div className="pick-bar on wall-bar" role="toolbar" aria-label="Drawing walls">
                {wallDraft.length > 0 && (
                  <button className="pick-btn" onClick={() => setDraft(wallDraft.slice(0, -1))}>
                    Undo corner
                  </button>
                )}
                {wallDraft.length > 1 && (
                  <button className="pick-btn" onClick={() => finishWalls(false)}>
                    New wall
                  </button>
                )}
                <button className="pick-btn done" onClick={doneWalls}>
                  Done
                </button>
              </div>
            </div>
          ) : (
            <div className="canvas-topleft">
              <div className={`tool-badge ${tool}`} role="status" aria-live="polite">
                {tool === 'move' ? <IconMove /> : <IconRotate />}
                {tool === 'move' ? 'Move' : 'Rotate'} <kbd>{tool === 'move' ? 'W' : 'R'}</kbd>
              </div>
              <div className={`pick-bar ${pickMode ? 'on' : ''}`} role="toolbar" aria-label="Select mode">
                <button
                  id="pick-toggle"
                  className="pick-toggle"
                  aria-label={pickMode ? 'Selecting' : 'Select'}
                  aria-pressed={pickMode}
                  onClick={() => setPickMode((on) => !on)}
                  title="Select mode (S): tap items to add or remove them, drag on empty space to box-select"
                >
                  <IconSelect /> <span className="lbl">{pickMode ? 'Selecting' : 'Select'}</span> <kbd>S</kbd>
                </button>
                {pickMode && (
                  <>
                    <button className="pick-btn" onClick={() => setSelection(items.filter((i) => !i.hidden && inMode(i, mode) && !prefs.layers?.[modeOf(i)]?.hidden && !prefs.layers?.[modeOf(i)]?.locked).map((i) => i.id))}>
                      {mode === 'all' ? 'Everything' : `All ${MODE_LABEL[mode].toLowerCase()}`}
                    </button>
                    {selection.length > 0 && (
                      <button className="pick-btn" onClick={() => setSelected(null)}>
                        Clear
                      </button>
                    )}
                    <button className="pick-btn done" onClick={() => setPickMode(false)}>
                      Done
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {selection.length > 0 && !wallTool && !viewOnly && (
            // Touch screens: the keyboard and Alt/Shift shortcuts as buttons, for the selection.
            <div ref={barRef} className={`selection-bar ${linkArmed ? 'linking' : ''} ${barDragging ? 'dragging' : ''} ${live ? 'faded' : ''}`} role="toolbar" aria-label="Selection" style={selectionBarAt ?? undefined}>
              <span className="bar-grip" title="Drag to move this bar" aria-hidden="true" {...gripProps}>
                <IconGrip />
              </span>
              <span className="selection-count">{selection.length > 1 ? (activeGroup ? `${groups.find((g) => g.slot === activeGroup)!.name ?? `Group ${activeGroup}`} · ${selection.length}` : `${selection.length} selected`) : (isMeter(selectedItems[0]) ? meterName(selectedItems[0]!, items, project.actors) : displayLabel(selectedItems[0]!, project.actors, { unit: true }) || itemName(selectedItems[0]!))}</span>
              <button id="configure" className={`btn small ${configuring ? 'on' : ''}`} onClick={() => (configuring ? setConfiguring(false) : configure())} title="Settings for the selection (or right-click it)">
                <IconSliders /> Configure
              </button>
              {/* The Move / Rotate tools, right by the selection. */}
              <span className="bar-tools" role="radiogroup" aria-label="Tool">
                <button id="bar-move" role="radio" aria-checked={tool === 'move' && !scaling} className={`icon-btn ${tool === 'move' && !scaling ? 'on' : ''}`} onClick={() => chooseTool('move')} title="Move: drag items (W)" aria-label="Move">
                  <IconMove />
                </button>
                <button id="bar-rotate" role="radio" aria-checked={tool === 'rotate' && !scaling} className={`icon-btn rotate ${tool === 'rotate' && !scaling ? 'on' : ''}`} onClick={() => chooseTool('rotate')} title="Rotate: drag an item to turn it (R)" aria-label="Rotate">
                  <IconRotate />
                </button>
                {selectedItems.length === 1 && isScalable(selectedItems[0]!) && (
                  <button
                    id="bar-scale"
                    role="radio"
                    aria-checked={scaling}
                    className={`icon-btn ${scaling ? 'on' : ''}`}
                    onClick={() => {
                      setTool('move');
                      setScaling((on) => !on);
                    }}
                    title="Scale: drag the corner handle to make it bigger or smaller"
                    aria-label="Scale"
                  >
                    <IconScale />
                  </button>
                )}
              </span>
              <button
                className="icon-btn"
                onClick={() => (selectedItem ? duplicate(selectedItem) : duplicateMany(selection))}
                aria-label="Duplicate"
                title="Duplicate"
              >
                <IconCopy />
              </button>
              {canLink && (
                <button
                  id="link"
                  className={`btn small link-btn ${linkArmed ? 'on' : ''}`}
                  title="Drag onto something to attach to it, or tap and then tap what to attach to"
                  style={{ touchAction: 'none' }}
                  {...linkProps}
                >
                  <IconLink /> {linkArmed ? 'Tap target…' : 'Link'}
                  {linkArmed && <IconClose />}
                </button>
              )}
              {selectedItems.some((i) => i.attachedTo) && (
                <button id="detach" className="btn small" onClick={() => detach(selection)} title="Take it off what it's attached to (it stays where it is)">
                  Detach
                </button>
              )}
              <button className="icon-btn danger" onClick={deleteSelected} aria-label="Delete" title="Delete">
                <IconTrash />
              </button>
              <button className="icon-btn" onClick={() => setSelected(null)} aria-label="Deselect" title="Deselect">
                <IconClose />
              </button>
              <span className="bar-grip" title="Drag to move this bar" aria-hidden="true" {...gripProps}>
                <IconGrip />
              </span>
            </div>
          )}

          <div className="view-controls" role="toolbar" aria-label="View">
            <button className="icon-btn zoom-btn" onClick={() => zoomBy(1 / 1.25)} aria-label="Zoom out" title="Zoom out">
              <IconMinus />
            </button>
            <button className="icon-btn" onClick={() => animateView(fitFree(items, size.width, size.height))} aria-label="Fit plan" title="Fit plan to screen">
              <IconFit />
            </button>
            <button className="icon-btn zoom-btn" onClick={() => zoomBy(1.25)} aria-label="Zoom in" title="Zoom in">
              <IconPlus />
            </button>
            <span className="vsep" aria-hidden="true" />
            <LooksMenu
              scene={scene}
              readOnly={viewOnly}
              onApply={(id) => sd({ type: 'applyLook', id })}
              onKeep={(name, id) => sd({ type: 'keepLook', look: takeLook(scene, id ?? uid(), name) })}
              onRename={(id, name) => sd({ type: 'renameLook', id, name })}
              onDelete={(id) => sd({ type: 'deleteLook', id })}
            />
            <LayersMenu
              trace={scene.trace}
              onTrace={viewOnly ? undefined : (trace) => sd({ type: 'trace', trace })}
              onAdjustTrace={() => {
                leaveWalls();
                setSelected(null);
                setTracing({ page: 1, busy: false });
              }}
              layers={prefs.layers ?? {}}
              beams={prefs.beams !== false}
              onLayers={(layers) => setPrefs((p) => ({ ...p, layers }))}
              onBeams={(beams) => setPrefs((p) => ({ ...p, beams }))}
              // On phones these buttons are in here.
              more={[
                { label: 'Light meter', on: !!prefs.meter, set: (meter) => setPrefs((p) => ({ ...p, meter })) },
                { label: 'Shadows', on: !!prefs.shadows, set: (shadows) => setPrefs((p) => ({ ...p, shadows })) },
                { label: 'Grid', on: !!prefs.grid, set: (grid) => setPrefs((p) => ({ ...p, grid })) },
              ]}
            />
            <button
              id="meter-toggle"
              className={`icon-btn ${prefs.meter ? 'on' : ''}`}
              aria-pressed={prefs.meter}
              onClick={() => setPrefs((p) => ({ ...p, meter: !p.meter }))}
              aria-label={prefs.meter ? 'Hide light meter' : 'Show light meter'}
              title={prefs.meter ? 'Hide light meter readings' : 'Show readings on the light meters'}
            >
              <IconMeter />
            </button>
            <button
              id="shadow-toggle"
              className={`icon-btn ${prefs.shadows ? 'on' : ''}`}
              aria-pressed={prefs.shadows}
              onClick={() => setPrefs((p) => ({ ...p, shadows: !p.shadows }))}
              aria-label={prefs.shadows ? 'Hide shadows' : 'Show shadows'}
              title={prefs.shadows ? 'Hide shadows' : 'Show shadows'}
            >
              <IconShadow />
            </button>
            <button
              id="grid-toggle"
              className={`icon-btn ${prefs.grid ? 'on' : ''}`}
              aria-pressed={prefs.grid}
              onClick={() => setPrefs((p) => ({ ...p, grid: !p.grid }))}
              aria-label={prefs.grid ? 'Hide grid' : 'Show grid'}
              title={prefs.grid ? 'Hide grid' : 'Show grid'}
            >
              <IconGrid />
            </button>
          </div>

          {items.length === 0 && !scene.trace && !viewOnly && (
            <div className="empty">
              <p>{scene.name} is empty.</p>
              <button className="btn primary" onClick={() => setDialog('templates')}>
                Start from a template
              </button>
              <p className="hint-text">or add items from the {MODE_LABEL[mode].toLowerCase()} panel.</p>
            </div>
          )}
        </div>

        <aside className={`panel ${sheetOpen ? 'open' : ''} ${sheetTall ? 'tall' : ''} ${asideOff ? 'aside-off' : ''}`} aria-label={`${MODE_LABEL[mode]} panel`}>
          <div className="panel-head" onPointerDown={pullSheet}>
            {configuring && selection.length ? (
              <button id="panel-back" className="back-btn" onClick={() => setConfiguring(false)}>
                <IconBack /> {MODE_LABEL[mode]}
              </button>
            ) : (
              <h2 className="panel-title">{MODE_LABEL[mode]}</h2>
            )}
            {/* Phones have no status line: the power is here. */}
            <button className={`stat-btn head-power ${powerWarn ? 'warn' : ''}`} onClick={() => setDialog('power')} title="Total light power in this scene. Tap for circuits and breakers.">
              {power.totalWatts} W · {power.totalAmps.toFixed(1)} A{powerWarn ? ' · over!' : ''}
            </button>
            <button className="sheet-toggle" onClick={() => (isUpright() ? setSheetOpen(false) : setAsideOff(true))} aria-label="Close the panel" aria-expanded={isUpright() ? sheetOpen : !asideOff}>
              <IconChevron up={false} />
            </button>
          </div>
          <SectionNav of={`${mode}-${configuring ? selection.join() : 'add'}`} />
          <div className="panel-body" key={`${mode}-${configuring ? 'settings' : 'add'}`}>
            {configuring && selectedItem ? (
              <Inspector
                key={selectedItem.id}
                item={selectedItem}
                sceneItems={items}
                actors={project.actors}
                kind={kind}
                gear={gear}
                onUpdate={(patch, slide) => sd({ type: 'update', id: selectedItem.id, patch, slide })}
                onSlideEnd={() => dispatch({ type: 'slideEnd' })}
                onUpdateActor={(id, patch) => dispatch({ type: 'updateActor', id, patch })}
                onDeleteActor={(id) => dispatch({ type: 'deleteActor', id })}
                onDuplicate={() => duplicate(selectedItem)}
                onDelete={deleteSelected}
                camera={prefs.camera}
                sun={scene.sun}
              />
            ) : configuring && selection.length > 1 ? (
              <section className="section">
                <h3 className="section-title">
                  Selected <span className="count">{selection.length}</span>
                </h3>
                <ul className="row-list">
                  {selectedItems.map((i) => (
                    <li key={i.id}>
                      <button className="row" onClick={() => setSelected(i.id)}>
                        <span className="row-main">
                          <span className="row-title">{displayLabel(i, project.actors) || itemName(i)}</span>
                        </span>
                        {i.locked && <span className="row-meta muted">Locked</span>}
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="hint-text">
                  Drag any of them to move them together.
                  <span className="mouse-only"> Alt + drag copies them. Shift + click adds or removes one.</span>
                  <span className="touch-only"> Hold a finger on an item to add or remove it.</span>
                </p>
                <div className="btn-row">
                  <button
                    className="btn"
                    onClick={() => {
                      const lock = !selectedItems.every((i) => i.locked);
                      sd({ type: 'updateMany', patches: selection.map((id) => ({ id, patch: { locked: lock || undefined } })) });
                    }}
                  >
                    {selectedItems.every((i) => i.locked) ? 'Unlock all' : 'Lock all'}
                  </button>
                  <button className="btn" onClick={() => duplicateMany(selection)}>
                    Duplicate
                  </button>
                  <button className="btn danger" onClick={deleteSelected}>
                    Delete
                  </button>
                </div>
                <form
                  className="save-setup"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const name = setupName.trim() || `Setup ${setups.length + 1}`;
                    setSetups((ss) => [...ss, makeSetup(uid(), name, selectedItems, scene)]);
                    setSetupName('');
                  }}
                >
                  <input className="text-input" aria-label="Setup name" placeholder="Name, e.g. Soft key + rim" value={setupName} onChange={(e) => setSetupName(e.target.value)} />
                  <button className="btn" type="submit">
                    Save as a setup
                  </button>
                </form>
                <ArrangeTools items={selectedItems} scene={items} actors={project.actors} onPatches={(patches) => patches.length && sd({ type: 'updateMany', patches })} />
              </section>
            ) : (
              <CategoryPanel
                mode={mode}
                onTemplates={() => setDialog('templates')}
                items={items}
                actors={project.actors}
                kind={kind}
                gear={gear}
                onSelect={(id) => {
                  configure(id);
                  showItem(id);
                  lookAtItem(id);
                }}
                canDelete={(i) => ['light', 'grip', 'note'].includes(i.kind) && !i.locked && !prefs.layers?.[modeOf(i)]?.locked}
                onDelete={(id) => {
                  sd({ type: 'delete', ids: [id] });
                  setSelection(selection.filter((s) => s !== id));
                }}
                onPlace={place}
                onPlaceActor={placeActor}
                onNewPerson={newPerson}
                wallTool={wallTool}
                wallDraftCount={wallDraft.length}
                onWallTool={setWallTool}
                onWallFinish={doneWalls}
                wallSnap={prefs.wallSnap}
                onWallSnap={(on) => setPrefs((p) => ({ ...p, wallSnap: on }))}
                hasWalls={items.some((i) => i.wall)}
                sun={scene.sun}
                onSun={(sun) => sd({ type: 'sun', sun })}
                onMode={switchMode}
                drawing={drawing}
                onDrawing={setDrawing}
                pen={pen}
                onPen={(patch) => setPen((p) => ({ ...p, ...patch }))}
                onMetersForAll={() => {
                  const added = withMeters(scene.items, uid).filter((i) => !scene.items.includes(i));
                  if (added.length) sd({ type: 'add', setItems: [], items: added });
                }}
              />
            )}
          </div>
          <GroupDock
            groups={groups}
            active={activeGroup}
            canCreate={selection.length > 1}
            onPick={pickGroup}
            onCreate={() => {
              const free = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => !groups.some((g) => g.slot === n));
              if (free && selection.length > 1) sd({ type: 'setGroup', slot: free, ids: selection });
            }}
            onRename={(slot, name) => sd({ type: 'renameGroup', slot, name })}
            onColor={(slot, color) => sd({ type: 'colorGroup', slot, color })}
            onDelete={(slot) => sd({ type: 'deleteGroup', slot })}
          />
        </aside>
      </main>

      <footer className="statusbar">
        <button
          className={`stat-btn ${powerWarn ? "warn" : ""}`}
          onClick={() => setDialog('power')}
          title="Total light power in this scene. Tap for circuits and breakers."
        >
          {power.totalWatts} W · {power.totalAmps.toFixed(1)} A @ {prefs.volts} V{powerWarn ? ' · circuit over!' : ''}
        </button>
        {gear.limit && <span className="stat accent">Available gear: {activeList?.name}</span>}
        {selection.length > 1 ? (
          <span className="stat accent">{selection.length} selected</span>
        ) : selectedItem ? (
          <span className="stat accent">
            {displayLabel(selectedItem, project.actors) || itemName(selectedItem)} · x {dist(selectedItem.pos.x, 2)} · y {dist(selectedItem.pos.y, 2)} · {Math.round(selectedItem.rotationDeg)}°
          </span>
        ) : (
          <span className="stat hint">
            {MODE_HINT[mode]}
            <span className="mouse-only"> · pan: middle mouse or Space + drag · W move · R rotate · drag on empty space to select · Alt + drag copy · 1–5 category</span>
            <span className="touch-only"> · two fingers to pan and zoom · tap to select</span>
          </span>
        )}
      </footer>

      {dialog === 'export' && (
        <Dialog
          title="Image settings"
          onClose={() => setDialog(null)}
          small
          footer={
            <button
              id="export-now"
              className="btn primary"
              disabled={items.length === 0}
              onClick={() => {
                setDialog(null);
                void exportImage();
              }}
            >
              Download {imageLabel}
            </button>
          }
        >
          <ExportPanel
            projectName={project.name}
            sceneName={scene.name}
            options={exportOpts}
            onProjectName={(name) => dispatch({ type: 'setProject', patch: { name } })}
            onSceneName={(name) => dispatch({ type: 'renameScene', id: scene.id, name })}
            onOptions={(o) => setPrefs((p) => ({ ...p, exportOpts: o }))}
          />
        </Dialog>
      )}
      {dialog === 'share' && <ShareDialog project={project} onClose={() => setDialog(null)} onSaveFile={() => void saveFile()} />}
      {dialog === 'shots' && (
        <Dialog
          title="Shot list"
          onClose={() => setDialog(null)}
          wide
          footer={
            <button className="btn primary" disabled={!project.scenes.some((s) => s.shots?.length)} onClick={() => window.print()}>
              Print / save as PDF
            </button>
          }
        >
          <ShotListPanel
            project={project}
            readOnly={viewOnly}
            onShots={(id, shots, slide) => dispatch({ type: 'scene', sceneId: id, action: { type: 'shots', shots, slide } })}
            onSlideEnd={() => dispatch({ type: 'slideEnd' })}
            onRecall={recall}
          />
        </Dialog>
      )}
      {!viewOnly && !dialog && !tracing && backupDue(backup) && (
        <div className="backup-bar" role="status">
          <span>
            {backup.savedAt ? `${backup.changes} changes since this project was last saved to a file.` : "This project is only on this device."} A file keeps it safe if the browser's data is cleared.
          </span>
          <button className="btn small primary" onClick={() => void saveFile()}>
            Save file
          </button>
          <button className="btn small" onClick={() => setBackup(putOff(project.id))}>
            Later
          </button>
        </div>
      )}
      {exporting && <div className="export-busy">Saving image…</div>}
      {toast && (
        <div className="export-toast" role="status">
          {toast}
        </div>
      )}

      {dialog === 'schedule' && (
        <Dialog
          title="Lighting schedule"
          onClose={() => setDialog(null)}
          wide
          footer={
            <button className="btn primary" onClick={() => window.print()}>
              Print / save as PDF
            </button>
          }
        >
          <SchedulePanel
            projectName={project.name}
            sceneName={scene.name}
            items={items}
            actors={project.actors}
            planImage={planImage}
            camera={prefs.camera}
            volts={prefs.volts}
            breakerA={prefs.breakerA ?? defaultBreakerA(prefs.volts)}
            sun={scene.sun}
          />
        </Dialog>
      )}
      {dialog === 'power' && (
        <Dialog title="Power & circuits" onClose={() => setDialog(null)}>
          <PowerPanel
            items={items}
            volts={prefs.volts}
            breakerA={prefs.breakerA ?? defaultBreakerA(prefs.volts)}
            onVolts={(volts) => setPrefs((p) => ({ ...p, volts, breakerA: p.breakerA ?? undefined }))}
            onBreaker={(breakerA) => setPrefs((p) => ({ ...p, breakerA }))}
            onCircuits={(patches) =>
              sd({
                type: 'updateMany',
                patches: patches.map(({ id, circuit }) => ({ id, patch: { light: { ...items.find((i) => i.id === id)?.light, circuit } } })),
              })
            }
          />
        </Dialog>
      )}
      {dialog === 'walk' && (
        <WalkView
          edit={
            viewOnly
              ? null
              : {
                  fixed: (i) => !!i.locked || !!prefs.layers?.[modeOf(i)]?.locked,
                  select: setSelected,
                  preview: (p) => sceneItems(liveScene(savedScene, p, project.actors)),
                  keep: (p) => sd({ type: 'updateMany', patches: [...p].map(([id, patch]) => ({ id, patch })) }),
                  undo: () => dispatch({ type: 'undo' }),
                }
          }
          camera={prefs.camera}
          sun={scene.sun}
          items={items}
          actors={project.actors}
          onClose={() => setDialog(null)}
          onFail={() => {
            setDialog(null);
            setToast("This device can't show the set in 3D.");
          }}
        />
      )}
      {dialog === 'help' && (
        <Dialog title="Help" onClose={() => setDialog(null)}>
          <HelpPanel />
        </Dialog>
      )}
      {dialog === 'templates' && (
        <Dialog title="Templates" onClose={() => setDialog(null)}>
          <TemplatePanel
            kind={kind}
            onKind={(k) => dispatch({ type: 'setProject', patch: { kind: k } })}
            onAdd={addTemplate}
            sceneName={scene.name}
            replaces={items.length > 0}
            setups={setups}
            onAddSetup={(id) => {
              const s = setups.find((x) => x.id === id);
              if (!s) return;
              const placed = placeSetup(s, viewCenter(), items, project.actors, uid);
              sd({ type: 'add', ...placed });
              setDialog(null);
            }}
            onDeleteSetup={(id) => setSetups((ss) => ss.filter((s) => s.id !== id))}
          />
        </Dialog>
      )}
      {dialog === 'equipment' && (
        <Dialog title="Equipment" onClose={() => setDialog(null)} wide>
          <EquipmentPanel
            project={project}
            scene={scene}
            volts={prefs.volts}
            gearList={activeList}
            onChange={(equipment) => dispatch({ type: 'setProject', patch: { equipment } })}
          />
        </Dialog>
      )}
      {dialog === 'gear' && (
        <Dialog title="Available gear list" onClose={() => setDialog(null)}>
          <GearListPanel
            lists={gearLists}
            active={activeList}
            limit={!!project.gearLimit}
            usage={usage}
            onSelect={(id) => dispatch({ type: 'setProject', patch: { gearListId: id } })}
            onLimit={(on) => dispatch({ type: 'setProject', patch: { gearLimit: on } })}
            onSave={saveList}
            onCreate={() => {
              const list: GearList = { id: uid(), name: `Gear list ${gearLists.length + 1}`, entries: [] };
              setGearLists((ls) => [...ls, list]);
              dispatch({ type: 'setProject', patch: { gearListId: list.id } });
            }}
            onDelete={(id) => {
              setGearLists((ls) => ls.filter((l) => l.id !== id));
              dispatch({ type: 'setProject', patch: { gearListId: undefined, gearLimit: false } });
            }}
          />
        </Dialog>
      )}
    </div>
    </Camera3DSettings.Provider>
  );
}
