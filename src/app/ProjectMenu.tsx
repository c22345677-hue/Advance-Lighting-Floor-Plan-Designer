import { useEffect, useRef, useState } from 'react';
import type { Project, ProjectKind, SceneDoc } from '../model/project';
import { useConfirm } from './confirm';
import { IconChevron, IconGearList } from './icons';
import { listProjects } from './storage';
import type { Units } from './units';

interface Props {
  project: Project;
  scene: SceneDoc;
  onRename: (name: string) => void;
  onKind: (kind: ProjectKind) => void;
  onOpen: (id: string) => void;
  onNew: () => void;
  onDelete: () => void;
  onSelectScene: (id: string) => void;
  onAddScene: () => void;
  onRenameScene: (id: string, name: string) => void;
  onDuplicateScene: (id: string) => void;
  onClearScene: (id: string) => void;
  onDeleteScene: (id: string) => void;
  /** The gear available on this job: which list is in use, and opening it. */
  gearList: string;
  onGearList: () => void;
  /** Project file: save this project to a file, or open one. */
  onSaveFile: () => void;
  onOpenFile: (file: File) => void;
  /** When it was last saved to a file. */
  backup: string;
  units: Units;
  onUnits: (u: Units) => void;
  /** The 3D camera view (on unless turned off here). */
  view3d: boolean;
  onView3d: (on: boolean) => void;
}

/**
 * "Project › Scene" in the top bar. Its menu holds the scenes (switch, add, rename, duplicate,
 * clear, delete), the project's settings and the other projects.
 */
export function ProjectMenu(props: Props) {
  const { project, scene, onRename, onKind, onOpen, onNew, onDelete } = props;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const others = open ? listProjects().filter((m) => m.id !== project.id) : [];
  const kind = project.kind ?? 'narrative';
  const isEmpty = scene.items.length + scene.setItems.length === 0;
  const close = () => setOpen(false);
  const confirm = useConfirm();
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', outside);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('mousedown', outside);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div className="project-menu" ref={box}>
      <button
        id="project-btn"
        className="project-btn"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Scenes, project settings and other projects"
      >
        <span className="project-name">{project.name || 'Untitled project'}</span>
        <span className="crumb-sep" aria-hidden="true">
          ›
        </span>
        <span className="scene-name">{scene.name || 'Untitled scene'}</span>
        <IconChevron />
      </button>

      {open && (
        <div className="popover" role="dialog" aria-label="Project and scenes">
          <section className="section">
            <h3 className="section-title">
              Scenes<span className="count">{project.scenes.length}</span>
            </h3>
            <ul className="row-list scroll short">
              {project.scenes.map((s) => {
                const on = s.id === scene.id;
                const n = s.items.length + s.setItems.length;
                return (
                  <li key={s.id}>
                    <button
                      className={`row ${on ? 'current' : ''}`}
                      aria-current={on}
                      onClick={() => {
                        props.onSelectScene(s.id);
                        if (!on) close();
                      }}
                    >
                      <span className="row-main">
                        <span className="row-title">{s.name || 'Untitled scene'}</span>
                        <span className="row-sub">{n === 1 ? '1 item' : `${n} items`}</span>
                      </span>
                      {on && <span className="row-meta accent">Current</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            <button id="add-scene" className="btn" onClick={props.onAddScene}>
              + Add scene
            </button>
            <button
              id="open-gear"
              className="row"
              onClick={() => {
                props.onGearList();
                close();
              }}
            >
              <IconGearList />
              <span className="row-main">
                <span className="row-title">Available gear list</span>
                <span className="row-sub">{props.gearList}</span>
              </span>
            </button>
          </section>

          <section className="section">
            <h3 className="section-title">Current scene</h3>
            <label className="field">
              <span className="field-label">Name</span>
              <input
                className="text-input"
                aria-label="Scene name"
                value={scene.name}
                onChange={(e) => props.onRenameScene(scene.id, e.target.value)}
              />
            </label>
            <div className="btn-row">
              <button className="btn" onClick={() => props.onDuplicateScene(scene.id)}>
                Duplicate
              </button>
              <button
                className="btn"
                disabled={isEmpty}
                onClick={async () =>
                  (await confirm({
                    title: `Clear ${scene.name}?`,
                    message: 'Everything in this scene is removed. Undo can bring it back.',
                    confirm: 'Clear scene',
                    danger: true,
                  })) && props.onClearScene(scene.id)
                }
              >
                Clear
              </button>
              <button
                className="btn danger"
                disabled={project.scenes.length < 2}
                onClick={async () =>
                  (await confirm({ title: `Delete ${scene.name}?`, message: 'Undo can bring it back.', confirm: 'Delete scene', danger: true })) &&
                  props.onDeleteScene(scene.id)
                }
              >
                Delete
              </button>
            </div>
          </section>

          <section className="section">
            <h3 className="section-title">Project</h3>
            <label className="field">
              <span className="field-label">Name</span>
              <input className="text-input" aria-label="Project name" value={project.name} onChange={(e) => onRename(e.target.value)} />
            </label>
            <div className="field">
              <span className="field-label">Production</span>
              <div className="segmented" role="radiogroup" aria-label="Production type">
                {(['narrative', 'doc'] as ProjectKind[]).map((k) => (
                  <button key={k} role="radio" aria-checked={kind === k} onClick={() => onKind(k)}>
                    {k === 'doc' ? 'Doc' : 'Narrative'}
                  </button>
                ))}
              </div>
            </div>
            <div className="btn-row">
              <button
                className="btn primary"
                onClick={() => {
                  onNew();
                  close();
                }}
              >
                New project
              </button>
              <button
                className="btn danger"
                onClick={async () => {
                  close();
                  const ok = await confirm({
                    title: `Delete "${project.name || 'Untitled project'}"?`,
                    message: 'The project and all its scenes are removed from this device. This cannot be undone.',
                    confirm: 'Delete project',
                    danger: true,
                  });
                  if (ok) onDelete();
                }}
              >
                Delete project
              </button>
            </div>
          </section>

          <section className="section">
            <h3 className="section-title">Settings</h3>
            <div className="field">
              <span className="field-label">Lengths</span>
              <div className="segmented" role="radiogroup" aria-label="Units">
                {(['metric', 'imperial'] as Units[]).map((u) => (
                  <button key={u} id={`units-${u}`} role="radio" aria-checked={props.units === u} onClick={() => props.onUnits(u)}>
                    {u === 'metric' ? 'Metres' : 'Feet'}
                  </button>
                ))}
              </div>
            </div>
            <label className="field toggle">
              <span className="field-label">3D camera view</span>
              <input id="setting-3d" type="checkbox" checked={props.view3d} onChange={(e) => props.onView3d(e.target.checked)} />
            </label>
            <p className="hint-text">A camera's view shows the set in 3D with its lights, shadows and haze. The 3D engine only loads when a camera's view is open; turn it off for the plain sketch.</p>
          </section>

          <section className="section">
            <h3 className="section-title">Project file</h3>
            <p className="hint-text">Move a project to another device (by Drive, email or USB), or keep a backup. {props.backup}</p>
            <div className="btn-row">
              <button
                id="save-file"
                className="btn"
                onClick={() => {
                  props.onSaveFile();
                  close();
                }}
              >
                Save to file
              </button>
              <button id="open-file" className="btn" onClick={() => fileInput.current?.click()}>
                Open file…
              </button>
              <input
                ref={fileInput}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) {
                    props.onOpenFile(f);
                    close();
                  }
                }}
              />
            </div>
          </section>

          {others.length > 0 && (
            <section className="section">
              <h3 className="section-title">Open another project</h3>
              <ul className="row-list scroll short">
                {others.map((m) => (
                  <li key={m.id}>
                    <button
                      className="row"
                      onClick={() => {
                        onOpen(m.id);
                        close();
                      }}
                    >
                      <span className="row-main">
                        <span className="row-title">{m.name || 'Untitled project'}</span>
                        <span className="row-sub">Edited {new Date(m.updated).toLocaleDateString()}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <p className="hint-text">Projects are kept on this device automatically. To move one to another device, save it to a file and open it there.</p>
        </div>
      )}
    </div>
  );
}
