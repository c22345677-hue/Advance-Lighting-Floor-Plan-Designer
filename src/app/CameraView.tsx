// What a camera sees: a real 3D view with its lights, shadows and haze (camera3d/), or, with
// 3D turned off or not available, a flat sketch (see model/cameraView.ts) with gear in shot
// outlined in red. Either way, gear that's in shot is listed.
import { usePhone } from './phone';
import { useEffect, useMemo, useRef, useState } from 'react';
import { blobOf, download } from './download';
import { IRIS, ISO, luxOf, ND, nearest, settingsFor, settingsLabel, SHUTTER, STOPS_MAX, STOPS_MIN, stopsOf, type Settings } from '../model/cameraExposure';
import { cameraFrame, type FrameShape } from '../model/cameraView';
import { lightColor, rgbCss } from '../model/color';
import type { Actor, Item } from '../model/types';
import { safeName } from './exportImage';
import { flownCamera, useFly, type FlyKey } from './flyCamera';
import { displayLabel, itemName } from './PlanCanvas';
import { sceneFor, useCamera3D, View3D } from './camera3d/View3D';
import type { CameraViewer } from './camera3d/viewer';
import { FALSE_COLORS, ratioLabel, stopsLabel } from './camera3d/falseColor';
import { IconChevron, IconClose, IconExport, IconFalseColor, IconFit, IconPilot, IconShot } from './icons';

const W = 320;
const H = 180;

export function CameraView({ cam, items, actors }: { cam: Item; items: Item[]; actors: Actor[] }) {
  const label = (i: Item) => {
    const base = displayLabel(i, actors) || itemName(i);
    return i.light?.unitId ? `${i.light.unitId} ${itemName(i)}` : base;
  };
  const frame = cameraFrame(cam, items, label);
  const byId = new Map(items.map((i) => [i.id, i]));
  const fill = (s: FrameShape) => {
    const item = byId.get(s.id.split('#')[0]!);
    switch (s.kind) {
      case 'person':
        return actors.find((a) => a.id === item?.actorId)?.color ?? '#9aa0a7';
      case 'light':
        return item ? rgbCss(lightColor(item).rgb) : '#f5c04a';
      case 'stand':
        return '#b9bec4';
      case 'grip':
        return '#1c1e21';
      case 'camera':
        return '#3ec7b0';
      case 'wall':
        return '#5b6168';
      default:
        return '#80868d';
    }
  };
  const pt = ([x, y]: [number, number]) => `${((x + 1) / 2) * W},${((1 - y) / 2) * H}`;
  const { on, docked, dock, undock } = useCamera3D();
  const [failed, setFailed] = useState(false);
  const shown = useRef<CameraViewer | null>(null);
  const use3d = on && !failed;
  const out = docked.includes(cam.id);
  return (
    <div className="camera-view">
      {use3d && !out && <View3D cam={cam} items={items} actors={actors} onFail={() => setFailed(true)} viewerRef={(v) => (shown.current = v)} />}
      {use3d && out && <div className="view3d view3d-away">Open in the camera window</div>}
      {use3d && (
        <ExposureControls cam={cam} items={items} actors={actors} full />
      )}
      {use3d && (
        <div className="view3d-tools">
          {out ? (
            <button className="btn" onClick={() => undock(cam.id)}>
              Back here
            </button>
          ) : (
            <>
              <button className="btn" onClick={() => saveView(shown.current, label(cam))}>
                Save view
              </button>
              <button id="view3d-popout" className="btn" onClick={() => dock(cam.id)} title="Open this camera's live view in the camera window, where it stays while you work">
                Open live view
              </button>
            </>
          )}
        </div>
      )}
      {!use3d && <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="What this camera sees">
        <rect width={W} height={H / 2} fill="#2a2e33" />
        <rect y={H / 2} width={W} height={H / 2} fill="#3b3f44" />
        {frame.shapes.map((s) => (
          <polygon
            key={s.id}
            points={s.points.map(pt).join(' ')}
            fill={fill(s)}
            stroke={s.gear ? '#e5484d' : s.kind === 'wall' ? '#3b3f44' : 'none'}
            strokeWidth={s.gear ? 1.5 : 1}
            opacity={s.kind === 'wall' ? 0.9 : 1}
          />
        ))}
      </svg>}
      {frame.inShot.length > 0 ? (
        <p className="hint-text warn-text">In shot: {frame.inShot.map((g) => g.label).join(', ')}</p>
      ) : (
        <p className="hint-text">{use3d ? 'No gear in shot. From eye height, with this lens.' : 'No gear in shot. Rough sketch from eye height for this lens.'}</p>
      )}
    </div>
  );
}

/** Haze in the air, for every camera view of the scene. */
export function HazeSlider() {
  const { haze, setHaze, slideEnd } = useCamera3D();
  return (
    <label className="view3d-slider">
      <span>Haze</span>
      <input type="range" min={0} max={100} value={Math.round(haze * 100)} onChange={(e) => setHaze(Number(e.target.value) / 100)} onPointerUp={slideEnd} onBlur={slideEnd} aria-label="Haze" />
    </label>
  );
}

/**
 * A camera's exposure: one slider that opens and closes the iris first, blending into ISO near
 * its ends (then ND when it's too bright, the shutter last when it's too dark), and a tick box to follow the light on what it points at.
 * `full` adds the three settings themselves.
 */
export function ExposureControls({ cam, items, actors, full }: { cam: Item; items: Item[]; actors: Actor[]; full?: boolean }) {
  const { setExposure, slideEnd } = useCamera3D();
  const now = sceneFor(cam, items, actors).settings;
  const { auto, ...own } = now;
  const set = (s: Settings) => setExposure(cam.id, { ...s, auto: false });
  const pick = (label: string, key: 'iris' | 'iso' | 'shutter', marks: typeof IRIS, before: string) => (
    <label className="exposure-pick">
      <span>{label}</span>
      <select
        aria-label={label}
        value={nearest(own[key], marks).label}
        onChange={(e) => {
          set({ ...own, [key]: marks.find((m) => m.label === Number(e.target.value))!.value });
          slideEnd();
        }}
      >
        {marks.map((m) => (
          <option key={m.label} value={m.label}>
            {before}
            {m.label}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="exposure" role="group" aria-label="Exposure settings">
      <div className="exposure-row">
        <label className="view3d-slider">
          <span>Exposure</span>
          <input
            type="range"
            min={Math.ceil(STOPS_MIN * 10) / 10}
            max={STOPS_MAX}
            step={0.1}
            value={stopsOf(own)}
            onChange={(e) => set(settingsFor(Number(e.target.value)))}
            onPointerUp={slideEnd}
            onBlur={slideEnd}
            aria-label="Exposure"
            aria-valuetext={settingsLabel(own)}
          />
        </label>
        <label className="exposure-auto" title="Follow the light on the person it points at, or the middle of the frame">
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => {
              setExposure(cam.id, { ...own, auto: e.target.checked });
              slideEnd();
            }}
            aria-label="Auto exposure"
          />
          <span>Auto</span>
        </label>
      </div>
      {full && (
        <div className="exposure-picks">
          {pick('Iris', 'iris', IRIS, 'T')}
          {pick('ISO', 'iso', ISO, '')}
          {pick('Shutter', 'shutter', SHUTTER, '1/')}
          <label className="exposure-pick">
            <span>ND</span>
            <select
              aria-label="ND"
              value={own.nd}
              onChange={(e) => {
                set({ ...own, nd: Number(e.target.value) });
                slideEnd();
              }}
            >
              {ND.map((n) => (
                <option key={n.stops} value={n.stops}>
                  {n.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}

export function saveView(v: CameraViewer | null, name: string) {
  const url = v?.snapshot();
  return url ? download(blobOf(url), `${safeName(name) || 'Camera'} view.png`) : Promise.resolve(false);
}

/**
 * The camera views window: floating over the plan, the views of the cameras kept open, every one
 * live (they follow each change as it happens). Drag it by its header; fold it down to just the
 * header. Each view can go full screen or close; each has its own exposure.
 * On phones it's a row of small pictures in the plan's corner; tapping one opens it over the plan
 * with its buttons and exposure.
 */
export function CameraDock({ items, actors }: { items: Item[]; actors: Actor[] }) {
  const { on, docked } = useCamera3D();
  // Where it was left and whether it was folded come back after a reload.
  const [at, setAtState] = useState<{ x: number; y: number } | null>(() => saved()?.at ?? null);
  const [folded, setFoldedState] = useState(() => saved()?.folded ?? false);
  const setAt = (v: { x: number; y: number }) => {
    setAtState(v);
    remember({ at: v, folded });
  };
  const setFolded = (f: (v: boolean) => boolean) =>
    setFoldedState((v) => {
      const next = f(v);
      remember({ at, folded: next });
      return next;
    });
  const phone = usePhone();
  const box = useRef<HTMLElement>(null);
  const cams = docked.map((id) => items.find((i) => i.id === id && i.kind === 'camera')).filter((c): c is Item => !!c);
  if (!on || !cams.length) return null;
  /** Moved up when it has grown past the bottom of the work area. */
  const keepInside = () => {
    const el = box.current;
    const area = el?.parentElement?.getBoundingClientRect();
    if (!el || !area || !at || phone) return;
    const over = el.getBoundingClientRect().bottom - area.bottom;
    if (over > 0) setAt({ x: at.x, y: Math.max(0, el.offsetTop - over - 8) });
  };
  /** Dragging the header moves the window (kept inside the work area). */
  const drag = (e: React.PointerEvent) => {
    if (phone || (e.target as HTMLElement).closest('button, input')) return;
    const el = box.current;
    const area = el?.parentElement?.getBoundingClientRect();
    if (!el || !area) return;
    const r = el.getBoundingClientRect();
    const dx = e.clientX - r.left;
    const dy = e.clientY - r.top;
    const move = (m: PointerEvent) =>
      setAt({
        x: Math.min(area.width - r.width, Math.max(0, m.clientX - area.left - dx)),
        y: Math.min(area.height - 48, Math.max(0, m.clientY - area.top - dy)),
      });
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <aside ref={box} className={`camera-dock ${folded ? 'folded' : ''}`} aria-label="Camera views" style={at && !phone ? { left: `max(0px, min(${at.x}px, calc(100% - 260px)))`, top: `max(0px, min(${at.y}px, calc(100% - 60px)))` } : undefined}>
      <div className="camera-dock-head" onPointerDown={drag}>
        <span className="camera-dock-title">Cameras</span>
        <button className="icon-btn" onClick={() => setFolded((f) => !f)} aria-label={folded ? 'Show the camera views' : 'Fold the camera views'} aria-expanded={!folded} title={folded ? 'Show' : 'Fold'}>
          <span className={`fold-caret ${folded ? 'down' : ''}`}>
            <IconChevron />
          </span>
        </button>
      </div>
      <div className="camera-dock-list">
        {cams.map((cam) => (
          <DockedView key={cam.id} cam={cam} items={items} actors={actors} folded={folded} phone={phone} onGrow={keepInside} />
        ))}
      </div>
    </aside>
  );
}

const DOCK_KEY = 'lfpd.cameraWindow.v1';
function saved(): { at: { x: number; y: number } | null; folded: boolean } | null {
  try {
    return JSON.parse(localStorage.getItem(DOCK_KEY) ?? 'null');
  } catch {
    return null;
  }
}
function remember(v: { at: { x: number; y: number } | null; folded: boolean }) {
  try {
    localStorage.setItem(DOCK_KEY, JSON.stringify(v));
  } catch {
    // Without storage it simply opens in its usual place next time.
  }
}

/** The live views in the camera window right now, by camera. */
const openViews = new Map<string, CameraViewer>();

/**
 * Pictures of the cameras showing in the camera window, for the image export (none while it's
 * folded). Waits for views that are still loading; one that can't be drawn is left out.
 */
export async function cameraPictures(ids: string[], width: number): Promise<{ id: string; picture: HTMLCanvasElement }[]> {
  if (!ids.length || !document.querySelector('.camera-dock:not(.folded)')) return [];
  const until = Date.now() + 8000;
  while (Date.now() < until && !ids.every((id) => openViews.get(id)?.settled)) await new Promise((r) => setTimeout(r, 100));
  const out: { id: string; picture: HTMLCanvasElement }[] = [];
  for (const id of ids) {
    const v = openViews.get(id);
    if (!v?.settled) continue;
    try {
      out.push({ id, picture: v.picture(width) });
    } catch {
      // The plan is still worth saving without it.
    }
  }
  return out;
}

/** What the false colours mean, and how each face in the frame is lit. */
function FalseColorKey({ cam, items, actors }: { cam: Item; items: Item[]; actors: Actor[] }) {
  const scene = sceneFor(cam, items, actors);
  const faces = useMemo(() => scene.faces(), [scene]);
  const at = luxOf(scene.settings);
  const nameOf = (id: string) => {
    const i = items.find((x) => x.id === id);
    return i ? displayLabel(i, actors) || itemName(i) : '?';
  };
  return (
    <div className="false-key">
      <div className="false-scale" role="img" aria-label="Stops from middle grey, minus five to plus four">
        {FALSE_COLORS.map((c) => (
          <span key={c.stops} style={{ background: c.color, color: [-1, 0, 1, 2, 3].includes(c.stops) ? '#111' : '#fff' }}>
            {c.label}
          </span>
        ))}
      </div>
      {faces.map((f) => (
        <p key={f.id} className="false-face">
          <b>{nameOf(f.id)}</b> {f.lux < 1 ? 'no light on the face' : `${stopsLabel(Math.log2(f.lux / at))} stops · key:fill ${ratioLabel(f.ratio)}`}
        </p>
      ))}
      {!faces.length && <p className="false-face">Nobody in the frame.</p>}
    </div>
  );
}

/** The buttons that move a flown camera on touch screens. */
export function FlyPad({ hold, lower, higher, crouch }: { hold: (k: FlyKey, down: boolean) => void; lower?: string; higher?: string; crouch?: string }) {
  const key = (k: FlyKey, label: string, does: string) => (
    <button
      className="btn"
      aria-label={does}
      onPointerDown={(e) => {
        hold(k, true);
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerUp={() => hold(k, false)}
      onPointerCancel={() => hold(k, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );
  return (
    <div className="fly-pad">
      {crouch ? key('c', 'Crouch', crouch) : key('q', 'Down', lower!)}
      {key('w', '↑', 'Forward')}
      {crouch ? <span /> : key('e', 'Up', higher!)}
      {key('a', '←', 'Left')}
      {key('s', '↓', 'Back')}
      {key('d', '→', 'Right')}
    </div>
  );
}

function DockedView({ cam, items, actors, folded, phone, onGrow }: { cam: Item; items: Item[]; actors: Actor[]; folded: boolean; phone: boolean; onGrow: () => void }) {
  const { undock, fly, slideEnd, keepShot } = useCamera3D();
  const [falseColor, setFalseColor] = useState(false);
  const [keeping, setKeeping] = useState(false);
  const still = async () => {
    // The view, people and gear may still be loading: the still waits for them.
    setKeeping(true);
    const until = Date.now() + 8000;
    while (Date.now() < until && !shown.current?.settled) await new Promise((r) => setTimeout(r, 100));
    const v = shown.current;
    let picture: HTMLCanvasElement | null = null;
    try {
      // Always the picture itself, whatever is showing.
      v?.setFalseColor(false);
      picture = v?.picture(640) ?? null;
    } catch {
      // The shot is still worth keeping without it.
    }
    v?.setFalseColor(falseColor);
    setKeeping(false);
    return picture;
  };
  const [full, setFull] = useState(false);
  const shown = useRef<CameraViewer | null>(null);
  const picture = useRef<HTMLDivElement>(null);
  const seen = sceneFor(cam, items, actors).camera;
  const manual = useFly(picture, {
    pose: () => ({ pos: cam.pos, rotationDeg: cam.rotationDeg, heightCm: seen.heightCm, pitchDeg: seen.pitchDeg }),
    hfovDeg: seen.hfovDeg,
    move: (q) => shown.current?.fly({ pos: q.pos, rotationDeg: q.rotationDeg, heightCm: q.heightCm, pitchDeg: q.pitchDeg }),
    keep: (q) => fly(cam.id, { pos: q.pos, rotationDeg: q.rotationDeg, camera: flownCamera(cam.camera, q) }),
    // Redrawing the plan takes longer than the 3D picture; behind a full screen view it can wait.
    every: full ? 250 : 80,
    settle: () => {
      shown.current?.fly(null);
      slideEnd();
    },
  });
  const mouse = matchMedia('(pointer: fine)').matches;
  const help = useRef<HTMLDivElement>(null);
  // How to steer has to be readable the whole time: the window makes room for it, and folding ends it.
  useEffect(() => {
    if (!manual.on) return;
    if (folded || cam.locked) return manual.setOn(false);
    onGrow();
    help.current?.closest('.camera-window')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manual.on, folded, cam.locked]);
  const name = displayLabel(cam, actors) || itemName(cam);
  // On a phone the big view is for looking and exposure too: it only flies when asked to.
  const small = phone && !full;
  const back = () => {
    setFull(false);
    manual.setOn(false);
  };
  return (
    <div className={`camera-window ${full ? 'full' : ''} ${manual.on ? 'fly-on' : ''}`} role="group" aria-label={`${name}: camera view`}>
      <div className="camera-window-head">
        <span className="camera-window-title">{name}</span>
        <button
          className={`icon-btn ${manual.on ? 'on' : ''}`}
          aria-pressed={manual.on}
          disabled={cam.locked}
          onClick={(e) => {
            e.currentTarget.blur();
            manual.setOn(!manual.on);
          }}
          aria-label="Manual control"
          title={cam.locked ? 'Manual control: unlock the camera first' : 'Manual control: fly this camera by hand. It stops following its actor.'}
        >
          <IconPilot />
        </button>
        {keepShot && (
          <button
            className="icon-btn"
            disabled={keeping}
            onClick={() => keepShot(cam, still())}
            aria-label={`Keep ${name} as a shot`}
            title="Keep this set-up in the shot list"
          >
            <IconShot />
          </button>
        )}
        <button className={`icon-btn ${falseColor ? 'on' : ''}`} aria-pressed={falseColor} onClick={() => setFalseColor((f) => !f)} aria-label="False colour" title="False colour: how many stops over or under everything is">
          <IconFalseColor />
        </button>
        <button className="icon-btn" onClick={() => saveView(shown.current, name)} aria-label="Save this view as an image" title="Save view">
          <IconExport />
        </button>
        {!phone && <button
          className="icon-btn"
          onClick={(e) => {
            // Full screen is for flying: manual control comes with it, and goes with it.
            e.currentTarget.blur();
            setFull(!full);
            if (!cam.locked) manual.setOn(!full);
          }}
          aria-label={full ? 'Smaller' : 'Full screen'} title={full ? 'Smaller' : cam.locked ? 'Full screen' : 'Full screen, with manual control'}
        >
          <IconFit />
        </button>}
        {phone ? (
          <button className="icon-btn camera-back" onClick={back} aria-label="Back to the plan" title="Back to the plan">
            <IconClose />
          </button>
        ) : (
          <button className="icon-btn" onClick={() => undock(cam.id)} aria-label={`Close ${name}'s view`} title="Close">
            <IconClose />
          </button>
        )}
      </div>
      <div ref={picture} className="camera-window-picture">
      <View3D cam={cam} items={items} actors={actors} falseColor={falseColor} onFail={() => undock(cam.id)} viewerRef={(v) => {
          shown.current = v;
          if (v) openViews.set(cam.id, v);
          else openViews.delete(cam.id);
        }}
      />
      </div>
      {/* On the picture, like a viewfinder. */}
      {small && (
        <button className="camera-tile" onClick={() => setFull(true)} aria-label={`Open ${name}'s view`}>
          <span>{name}</span>
        </button>
      )}
      {!full && !phone && (
        <div className="exposure-now">
          <span>{settingsLabel(sceneFor(cam, items, actors).settings)}</span>
        </div>
      )}
      {falseColor && !small && <FalseColorKey cam={cam} items={items} actors={actors} />}
      {/* On screen for as long as the camera is flown. */}
      {manual.on && (
        <div className="fly-row" ref={help} role="group" aria-label="How to fly the camera">
          <button className="fly-exit" onClick={() => manual.setOn(false)}>
            {mouse ? (
              <>
                Press <kbd>Esc</kbd> to exit manual control
              </>
            ) : (
              'Tap here or press Esc to exit manual control'
            )}
          </button>
          {mouse ? (
            <dl className="fly-keys">
              <dt>W A S D</dt>
              <dd>Move</dd>
              <dt>Q / E</dt>
              <dd>Lower / raise</dd>
              <dt>Mouse</dt>
              <dd>Pan and tilt</dd>
              <dt>Shift</dt>
              <dd>Faster</dd>
            </dl>
          ) : (
            <p className="hint-text">Drag the picture to pan and tilt. Hold the buttons to move.</p>
          )}
          <FlyPad hold={manual.hold} lower="Lower the camera" higher="Raise the camera" />
        </div>
      )}
      {!small && <ExposureControls cam={cam} items={items} actors={actors} full={full} />}
      {phone && full && !manual.on && (
        <button className="btn camera-hide" onClick={() => undock(cam.id)} title="Bring it back with Open live view in the camera's settings">
          Take this view off the plan
        </button>
      )}
      {full && <p className="view3d-turn">Turn your phone sideways for a bigger view.</p>}
    </div>
  );
}
