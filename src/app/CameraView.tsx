// What a camera sees: a real 3D view with its lights, shadows and haze (camera3d/), or, with
// 3D turned off or not available, a flat sketch (see model/cameraView.ts) with gear in shot
// outlined in red. Either way, gear that's in shot is listed.
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cameraFrame, type FrameShape } from '../model/cameraView';
import { lightColor, rgbCss } from '../model/color';
import type { Actor, Item } from '../model/types';
import { displayLabel, itemName } from './PlanCanvas';
import { useCamera3D, View3D } from './camera3d/View3D';
import type { CameraViewer } from './camera3d/viewer';
import { IconClose } from './icons';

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
  const { on, haze, setHaze } = useCamera3D();
  const [failed, setFailed] = useState(false);
  const [big, setBig] = useState(false);
  const shown = useRef<CameraViewer | null>(null);
  const use3d = on && !failed;
  const save = () => {
    const url = shown.current?.snapshot();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${label(cam)} view.png`;
    a.click();
  };
  const tools = (
    <div className="view3d-tools">
      <label className="view3d-haze">
        <span>Haze</span>
        <input type="range" min={0} max={100} value={Math.round(haze * 100)} onChange={(e) => setHaze(Number(e.target.value) / 100)} aria-label="Haze" />
      </label>
      <button className="btn" onClick={save}>
        Save view
      </button>
      {big ? (
        <button className="btn" onClick={() => setBig(false)} aria-label="Close the full screen view">
          <IconClose /> Close
        </button>
      ) : (
        <button className="btn" onClick={() => setBig(true)}>
          Full screen
        </button>
      )}
    </div>
  );
  const view3d = <View3D cam={cam} items={items} actors={actors} onFail={() => setFailed(true)} viewerRef={(v) => (shown.current = v)} />;
  return (
    <div className="camera-view">
      {use3d && !big && view3d}
      {use3d && big && <div className="view3d view3d-away">Showing full screen</div>}
      {use3d && !big && tools}
      {use3d &&
        big &&
        createPortal(
          <div className="view3d-full" role="dialog" aria-label={`${label(cam)}: camera view`}>
            {view3d}
            {tools}
            <p className="view3d-turn">Turn your phone sideways for a bigger view.</p>
          </div>,
          document.body,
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
