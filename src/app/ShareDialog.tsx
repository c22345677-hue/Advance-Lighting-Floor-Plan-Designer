// A link with the whole project in it, for people who only need to look.
import { useEffect, useState } from 'react';
import type { Project } from '../model/project';
import { LONG_LINK, packProject, SHARE_PREFIX } from '../model/share';
import { Dialog } from './Dialog';

/** Where links open: this app's own address, or (from the single-file build, which has none) the public one. */
const HOME = __SINGLE_FILE__ ? 'https://c22345677-hue.github.io/Advance-Lighting-Floor-Plan-Designer/' : `${window.location.origin}${window.location.pathname}`;

export function ShareDialog({ project, onClose, onSaveFile }: { project: Project; onClose: () => void; onSaveFile: () => void }) {
  const [link, setLink] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let alive = true;
    packProject(project)
      .then((p) => alive && setLink(`${HOME}${SHARE_PREFIX}${p}`))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [project]);
  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // Not allowed here: pick the text so it can be copied by hand.
      document.querySelector<HTMLTextAreaElement>('#share-link')?.select();
    }
  };
  const pictures = project.scenes.some((s) => s.trace || s.shots?.some((x) => x.stillId));
  return (
    <Dialog
      title="Share a link"
      onClose={onClose}
      small
      footer={
        <>
          {typeof navigator.share === 'function' && link && (
            <button className="btn" onClick={() => void navigator.share({ title: project.name, url: link }).catch(() => undefined)}>
              Send…
            </button>
          )}
          <button id="copy-link" className="btn primary" disabled={!link} onClick={() => void copy()}>
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </>
      }
    >
      <p>Whoever opens it sees every scene, the camera views and the reports, but can't change your plan. They can make their own copy.</p>
      {failed ? <p className="warn-text">This browser can't make links. Send the project file instead.</p> : <textarea id="share-link" className="text-input share-link" readOnly rows={3} aria-label="Link" value={link ?? 'Making the link…'} onFocus={(e) => e.target.select()} />}
      <p className="hint-text">
        The plan is inside the link itself; nothing is put on a server. It's the project as it is now: after changes, send a new link. Anyone who gets the link can open it.
        {pictures ? ' The traced picture and shot list stills are left out: they only go in the project file.' : ''}
      </p>
      {link && link.length > LONG_LINK && (
        <p className="hint-text warn-text">
          This link is long ({Math.round(link.length / 1000)}k characters), and some apps cut long links short.{' '}
          <button className="btn small" onClick={onSaveFile}>
            Save the project file
          </button>{' '}
          to send instead if it doesn't open.
        </p>
      )}
    </Dialog>
  );
}
