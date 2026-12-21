// What a camera sees: a real 3D view with its lights, shadows and haze (camera3d/), or, with
// 3D turned off or not available, a flat sketch (see model/cameraView.ts) with gear in shot
// outlined in red. Either way, gear that's in shot is listed.
import { useRef, useState } from 'react';
import { cameraFrame, type FrameShape } from '../model/cameraView';
import { lightColor, rgbCss } from '../model/color';
import type { Actor, Item } from '../model/types';
import { displayLabel, itemName } from './PlanCanvas';
import { useCamera3D, View3D } from './camera3d/View3D';
import type { CameraViewer } from './camera3d/viewer';
import { IconClose, IconFit } from './icons';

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
  const { on, popped, setPopped } = useCamera3D();
  const [failed, setFailed] = useState(false);
  const shown = useRef<CameraViewer | null>(null);
  const use3d = on && !failed;
  const out = popped === cam.id;
  return (
    <div className="camera-view">
      {use3d && !out && <View3D cam={cam} items={items} actors={actors} onFail={() => setFailed(true)} viewerRef={(v) => (shown.current = v)} />}
      {use3d && out && <div className="view3d view3d-away">Showing in its own window</div>}
      {use3d && (
        <div className="view3d-tools">
          <HazeSlider />
          {out ? (
            <button className="btn" onClick={() => setPopped(null)}>
              Back here
            </button>
          ) : (
            <>
              <button className="btn" onClick={() => saveView(shown.current, label(cam))}>
                Save view
              </button>
              <button id="view3d-popout" className="btn" onClick={() => setPopped(cam.id)} title="Keep this view open in a window while you work on the plan">
                Pop out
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

function HazeSlider() {
  const { haze, setHaze } = useCamera3D();
  return (
    <label className="view3d-haze">
      <span>Haze</span>
      <input type="range" min={0} max={100} value={Math.round(haze * 100)} onChange={(e) => setHaze(Number(e.target.value) / 100)} aria-label="Haze" />
    </label>
  );
}

function saveView(v: CameraViewer | null, name: string) {
  const url = v?.snapshot();
  if (!url) return;
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name} view.png`;
  a.click();
}

/**
 * A camera's 3D view in its own window over the plan, so it stays open while lights are moved
 * and changed: it follows every change as it happens. Small in a corner, or full screen.
 */
export function CameraWindow({ items, actors }: { items: Item[]; actors: Actor[] }) {
  const { on, popped, setPopped } = useCamera3D();
  const [full, setFull] = useState(false);
  const shown = useRef<CameraViewer | null>(null);
  const cam = items.find((i) => i.id === popped && i.kind === 'camera');
  if (!on || !cam) return null;
  const name = displayLabel(cam, actors) || itemName(cam);
  return (
    <div className={`camera-window ${full ? 'full' : ''}`} role="dialog" aria-label={`${name}: camera view`}>
      <div className="camera-window-head">
        <span className="camera-window-title">{name}</span>
        <button className="icon-btn" onClick={() => setFull((f) => !f)} aria-label={full ? 'Smaller' : 'Full screen'} title={full ? 'Smaller' : 'Full screen'}>
          <IconFit />
        </button>
        <button className="icon-btn" onClick={() => setPopped(null)} aria-label="Close the camera view" title="Close">
          <IconClose />
        </button>
      </div>
      <View3D cam={cam} items={items} actors={actors} onFail={() => setPopped(null)} viewerRef={(v) => (shown.current = v)} />
      <div className="view3d-tools">
        <HazeSlider />
        <button className="btn" onClick={() => saveView(shown.current, name)}>
          Save view
        </button>
      </div>
      {full && <p className="view3d-turn">Turn your phone sideways for a bigger view.</p>}
    </div>
  );
}
