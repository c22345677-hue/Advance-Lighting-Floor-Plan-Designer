// The shot list as a storyboard: every shot kept in the project, scene by scene, with its still,
// lens and framing. Names and notes are typed here; it prints (or saves as PDF) on its own.
import { useEffect, useState } from 'react';
import { DEFAULT_LENS_MM } from '../model/lens';
import type { Project } from '../model/project';
import { shotCode, type SceneShot } from '../model/shots';
import { settingsLabel, type Settings } from '../model/cameraExposure';
import { getImage, onImage } from './images';
import { small } from './units';

interface Props {
  project: Project;
  readOnly?: boolean;
  onShots: (sceneId: string, shots: SceneShot[], slide?: string) => void;
  onSlideEnd: () => void;
  onRecall: (sceneId: string, shot: SceneShot) => void;
}

function Still({ id, alt }: { id?: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setSrc(null);
    if (id) void getImage(id).then((d) => alive && setSrc(d));
    // A shot just kept: its picture may still be on the way.
    const stop = onImage((got, data) => got === id && setSrc(data));
    return () => {
      alive = false;
      stop();
    };
  }, [id]);
  return src ? <img className="shot-still" src={src} alt={alt} /> : <div className="shot-still none">No picture</div>;
}

const lensOf = (s: SceneShot) => `${s.camera.focalMm ?? DEFAULT_LENS_MM} mm${s.camera.zoom ? ` (${s.camera.zoom.minMm}–${s.camera.zoom.maxMm})` : ''}`;
const exposureOf = (s: SceneShot) => {
  const e = s.camera.exposure;
  return e && !e.auto && e.iris && e.iso && e.shutter ? settingsLabel({ nd: 0, ...e } as Settings) : null;
};

export function ShotListPanel({ project, readOnly, onShots, onSlideEnd, onRecall }: Props) {
  const scenes = project.scenes.map((s, k) => ({ s, no: k + 1 })).filter(({ s }) => s.shots?.length);
  if (!scenes.length)
    return (
      <div className="hint-text">
        <p>No shots yet. Frame a camera, then press the camera button with a + in the heading of its live view: the shot is kept with its position, lens, exposure and a still.</p>
      </div>
    );
  return (
    <div className="shot-list print-area">
      <header className="schedule-head">
        <h2>{project.name || 'Untitled project'}</h2>
        <p>Shot list · {new Date().toLocaleDateString()}</p>
      </header>
      {scenes.map(({ s, no }) => (
        <section key={s.id} aria-label={s.name}>
          <h3 className="section-title">
            {s.name} <span className="count">{s.shots!.length}</span>
          </h3>
          <ol className="shots">
            {s.shots!.map((shot, k) => {
              const code = shotCode(no, k);
              const patch = (p: Partial<SceneShot>, slide: string) => onShots(s.id, s.shots!.map((x) => (x.id === shot.id ? { ...x, ...p } : x)), `${slide} ${shot.id}`);
              const swap = (to: number) => {
                const next = [...s.shots!];
                next.splice(to, 0, ...next.splice(k, 1));
                onShots(s.id, next);
              };
              return (
                <li key={shot.id} className="shot">
                  <Still id={shot.stillId} alt={`Shot ${code}`} />
                  <div className="shot-body">
                    <div className="shot-head">
                      <strong className="shot-code">{code}</strong>
                      {readOnly ? <span>{shot.name}</span> : <input className="text-input" aria-label={`Name of shot ${code}`} placeholder="Name" value={shot.name} onChange={(e) => patch({ name: e.target.value }, 'shot name')} onBlur={onSlideEnd} />}
                    </div>
                    <p className="shot-facts">
                      {shot.framing}
                      <br />
                      {lensOf(shot)} · camera at {small(shot.camera.heightCm ?? 150)}
                      {shot.cameraLabel ? ` · ${shot.cameraLabel}` : ''}
                      {exposureOf(shot) ? ` · ${exposureOf(shot)}` : ''}
                    </p>
                    {readOnly ? shot.note && <p>{shot.note}</p> : <textarea className="text-input shot-note" aria-label={`Notes for shot ${code}`} placeholder="Action, movement, sound…" rows={2} value={shot.note ?? ''} onChange={(e) => patch({ note: e.target.value || undefined }, 'shot note')} onBlur={onSlideEnd} />}
                    <div className="btn-row shot-tools">
                      <button className="btn small" onClick={() => onRecall(s.id, shot)} title="Put the camera back where it was for this shot">
                        Go to shot
                      </button>
                      {!readOnly && (
                        <>
                          <button className="btn small" disabled={k === 0} onClick={() => swap(k - 1)} aria-label={`Move shot ${code} earlier`}>
                            ↑
                          </button>
                          <button className="btn small" disabled={k === s.shots!.length - 1} onClick={() => swap(k + 1)} aria-label={`Move shot ${code} later`}>
                            ↓
                          </button>
                          <button className="btn small danger" onClick={() => onShots(s.id, s.shots!.filter((x) => x.id !== shot.id))} aria-label={`Delete shot ${code}`}>
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
