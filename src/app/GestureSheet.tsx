// A clear sheet over the plan that takes every finger and the mouse, for when the plan itself
// shouldn't be touched: looking at a shared plan, or lining up the picture being traced. Two
// fingers, the wheel and the middle button always pan and zoom; one finger does what `drag` says.
import { useEffect, useRef, type MutableRefObject } from 'react';
import type { PlanSlide } from './planSlide';
import type { Vec2 } from '../model/types';
import { zoomAt, type View } from './PlanCanvas';

interface Props {
  view: View;
  onView: (v: View) => void;
  /** Phones: moves the plan without drawing it each time (see planSlide.ts). */
  slide?: MutableRefObject<PlanSlide | null>;
  /** One finger dragged: by how much on the plan, cm. Without it the plan pans. */
  drag?: (delta: Vec2) => void;
  dragEnd?: () => void;
  /** A tap, on the plan. */
  onTap?: (at: Vec2) => void;
  label: string;
  cursor?: string;
}

export function GestureSheet({ view, onView, slide, drag, dragEnd, onTap, label, cursor }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, Vec2>());
  const from = useRef<{ at: Vec2; moved: boolean; pan: boolean } | null>(null);
  // Several moves can come before the next drawing: each goes on from the last one's view.
  const now = useRef(view);
  now.current = slide?.current?.live ?? view;
  const go = (v: View) => {
    now.current = v;
    if (slide?.current && fingers.current.size) slide.current.to(v);
    else onView(v);
  };
  const local = (e: { clientX: number; clientY: number }): Vec2 => {
    const r = el.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  useEffect(() => {
    const box = el.current!;
    // Not passive: the page mustn't scroll or zoom along.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      go(zoomAt(now.current, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)), local(e)));
    };
    box.addEventListener('wheel', wheel, { passive: false });
    return () => box.removeEventListener('wheel', wheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const lift = (e: React.PointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return;
    const f = from.current;
    if (fingers.current.size) return;
    slide?.current?.release(!!f?.moved && e.type === 'pointerup');
    from.current = null;
    if (!f) return;
    if (f.moved) return void (!f.pan && dragEnd?.());
    if (e.type === 'pointerup' && onTap) {
      const v = now.current;
      onTap({ x: (f.at.x - v.x) / v.scale, y: (f.at.y - v.y) / v.scale });
    }
  };
  return (
    <div
      ref={el}
      className="gesture-sheet"
      role="application"
      aria-label={label}
      style={{ cursor }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const at = local(e);
        if (slide?.current?.live) {
          slide.current.hold();
          now.current = slide.current.live;
        }
        fingers.current.set(e.pointerId, at);
        if (fingers.current.size === 1) from.current = { at, moved: false, pan: !drag || e.button === 1 };
        else if (from.current) {
          // A second finger: from here on it's the plan that moves.
          if (from.current.moved && !from.current.pan) dragEnd?.();
          from.current = { ...from.current, moved: true, pan: true };
        }
      }}
      onPointerMove={(e) => {
        const was = fingers.current.get(e.pointerId);
        const f = from.current;
        if (!was || !f) return;
        const at = local(e);
        if (!f.moved && Math.hypot(at.x - f.at.x, at.y - f.at.y) < (e.pointerType === 'mouse' ? 3 : 8)) return;
        f.moved = true;
        fingers.current.set(e.pointerId, at);
        const v = now.current;
        if (fingers.current.size >= 2) {
          const other = [...fingers.current].find(([id]) => id !== e.pointerId)![1];
          const mid = { x: (at.x + other.x) / 2, y: (at.y + other.y) / 2 };
          const midWas = { x: (was.x + other.x) / 2, y: (was.y + other.y) / 2 };
          const k = Math.hypot(at.x - other.x, at.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y));
          const z = zoomAt(v, k, midWas);
          go({ ...z, x: z.x + mid.x - midWas.x, y: z.y + mid.y - midWas.y });
        } else if (f.pan) go({ ...v, x: v.x + at.x - was.x, y: v.y + at.y - was.y });
        else drag!({ x: (at.x - was.x) / v.scale, y: (at.y - was.y) / v.scale });
      }}
      onPointerUp={lift}
      onPointerCancel={lift}
    />
  );
}
