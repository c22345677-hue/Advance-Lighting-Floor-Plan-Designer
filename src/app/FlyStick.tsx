// Steering by thumb on touch screens: a stick to move with (further is faster), and buttons for
// the height, under the other hand.
import { useEffect, useRef, useState } from 'react';
import type { FlyKey } from './flyCamera';

interface Props {
  hold: (k: FlyKey, down: boolean) => void;
  /** Where the stick is pushed: right and ahead, each -1 to 1. */
  steer: (right: number, ahead: number) => void;
  /** On foot: crouching instead of going up and down. */
  walking?: boolean;
}

export function FlyStick({ hold, steer, walking }: Props) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const finger = useRef<number | null>(null);
  const [low, setLow] = useState(false);
  const push = (e: React.PointerEvent<HTMLElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const reach = b.width / 2 - 18;
    const [dx, dy] = [(e.clientX - b.left - b.width / 2) / reach, (e.clientY - b.top - b.height / 2) / reach];
    const far = Math.max(1, Math.hypot(dx, dy));
    const to = { x: dx / far, y: dy / far };
    setAt({ x: to.x * reach, y: to.y * reach });
    steer(to.x, -to.y);
  };
  const letGo = (e: React.PointerEvent) => {
    if (finger.current !== e.pointerId) return;
    finger.current = null;
    setAt(null);
    steer(0, 0);
  };
  // Leaving the app lets go of every key (flyCamera.ts): they stand again.
  useEffect(() => {
    const up = () => setLow(false);
    window.addEventListener('blur', up);
    return () => window.removeEventListener('blur', up);
  }, []);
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
      <div
        className="fly-stick"
        role="group"
        aria-label={walking ? 'Walk' : 'Move the camera'}
        onPointerDown={(e) => {
          if (finger.current !== null) return;
          finger.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          push(e);
        }}
        onPointerMove={(e) => finger.current === e.pointerId && push(e)}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className={`fly-knob ${at ? 'held' : ''}`} style={at ? { transform: `translate(${at.x}px, ${at.y}px)` } : undefined} />
      </div>
      <div className="fly-height">
        {walking ? (
          <button
            className={`btn ${low ? 'on' : ''}`}
            aria-pressed={low}
            onClick={() => {
              hold('c', !low);
              setLow(!low);
            }}
          >
            Crouch
          </button>
        ) : (
          <>
            {key('e', 'Up', 'Raise the camera')}
            {key('q', 'Down', 'Lower the camera')}
          </>
        )}
      </div>
    </div>
  );
}
