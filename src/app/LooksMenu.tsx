// Lighting looks of the scene: keep how the lights are set now, and switch between versions.
import { useEffect, useRef, useState } from 'react';
import { showsLook } from '../model/looks';
import type { SceneDoc } from '../model/project';
import { IconLooks, IconTrash } from './icons';

interface Props {
  scene: SceneDoc;
  readOnly?: boolean;
  onApply: (id: string) => void;
  /** Keep the lights as they are now: as a new look, or in place of look `id`. */
  onKeep: (name: string, id?: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
}

export function LooksMenu({ scene, readOnly, onApply, onKeep, onRename, onDelete }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  /** The look last switched to: what "Update" goes to once the lights are changed. */
  const [last, setLast] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', out);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', out);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  const looks = scene.looks ?? [];
  const now = open ? looks.find((l) => showsLook(scene, l)) : undefined;
  const changed = !now && looks.find((l) => l.id === last);
  if (readOnly && !looks.length) return null;
  return (
    <div className="layers" ref={box}>
      <button id="looks" className={`icon-btn ${looks.length ? 'on' : ''}`} aria-expanded={open} onClick={() => setOpen((o) => !o)} aria-label="Lighting looks" title="Lighting looks: day, night, cues of the same set-up">
        <IconLooks />
      </button>
      {open && (
        <div className="layers-pop looks-pop" role="dialog" aria-label="Lighting looks">
          {looks.length === 0 && <p className="hint-text">Light the scene, then keep it as a look. Change the lights and keep another: day and night, or one per cue.</p>}
          <ul className="row-list">
            {looks.map((l) => (
              <li key={l.id} className="look-row">
                {renaming === l.id ? (
                  <input
                    className="text-input"
                    autoFocus
                    aria-label="Look name"
                    defaultValue={l.name}
                    onBlur={(e) => {
                      if (e.target.value.trim() !== l.name) onRename(l.id, e.target.value);
                      setRenaming(null);
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  />
                ) : (
                <button
                  className={`row ${now?.id === l.id ? 'current' : ''}`}
                  aria-pressed={now?.id === l.id}
                  onClick={() => {
                    setLast(l.id);
                    onApply(l.id);
                  }}
                >
                  <span className="row-main">
                    <span className="row-title">{l.name}</span>
                  </span>
                  {now?.id === l.id && <span className="row-meta accent">On</span>}
                </button>
                )}
                {!readOnly && renaming !== l.id && (
                  <button className="btn small" onClick={() => setRenaming(l.id)} aria-label={`Rename ${l.name}`}>
                    Rename
                  </button>
                )}
                {!readOnly && (
                  <button className="icon-btn danger" onClick={() => onDelete(l.id)} aria-label={`Delete ${l.name}`} title="Delete this look (the lights stay as they are)">
                    <IconTrash />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!readOnly && changed && (
            <button className="btn" onClick={() => onKeep(changed.name, changed.id)}>
              Update “{changed.name}”
            </button>
          )}
          {!readOnly && (
            <form
              className="save-setup"
              onSubmit={(e) => {
                e.preventDefault();
                onKeep(name.trim() || `Look ${looks.length + 1}`);
                setName('');
              }}
            >
              <input className="text-input" aria-label="Look name" placeholder={`Name, e.g. ${looks.length ? 'Night' : 'Day'}`} value={name} onChange={(e) => setName(e.target.value)} />
              <button className="btn" type="submit">
                Keep look
              </button>
            </form>
          )}
          <p className="hint-text">A look keeps each light's level, colour, gels, focus and doors, with the haze and daylight. Where things stand is the same in all of them.</p>
        </div>
      )}
    </div>
  );
}
