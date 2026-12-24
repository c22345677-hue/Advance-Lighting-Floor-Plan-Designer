// An item's drawing on the plan, kept as a ready-made picture. A light is dozens of small shaded
// shapes with a soft glow, and every item is redrawn on every frame of a drag: copying a picture
// takes a fraction of the time. The picture is made a moment after the drawing last changed (until
// then the shapes themselves are drawn) and again, sharper or smaller, when the zoom settles.
import Konva from 'konva';
import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import { Group } from 'react-konva';
import type { Actor, Item } from '../model/types';
import type { CanvasColors } from './theme';
import { ItemShape } from './PlanCanvas';

/** Wait this long after a change before making its picture, ms: it may well change again. */
const SETTLE = 140;
/** Pictures are made a few at a time, this long a turn, ms. */
const TURN = 5;
/** Sharper than the screen, so a turned one stays crisp; up to this many dots across. */
const OVER = 1.5;
const MOST = 1600;

const waiting = new Map<object, () => void>();
let timer = 0;
function work() {
  timer = 0;
  const end = performance.now() + TURN;
  for (const [who, make] of waiting) {
    waiting.delete(who);
    make();
    if (performance.now() > end) break;
  }
  if (waiting.size) timer = window.setTimeout(work, 16);
}
function later(who: object, make: () => void) {
  waiting.delete(who);
  waiting.set(who, make);
  window.clearTimeout(timer);
  timer = window.setTimeout(work, SETTLE);
}

const drawn = new Set<{ clear: () => void; again: () => void }>();
/** Draws with the shapes themselves (for a picture at another size), then goes back to pictures. */
export function withShapes<T>(draw: () => T): T {
  drawn.forEach((d) => d.clear());
  try {
    return draw();
  } finally {
    drawn.forEach((d) => d.again());
  }
}

/** What's drawn this way: not walls and notes (big, or mostly text), nor cameras (their view cone is huge). */
export const hasPicture = (i: Item): boolean => i.kind === 'light' || i.kind === 'person' || i.kind === 'prop' || (i.kind === 'grip' && !i.wall);

/** All that a drawing depends on: not where it is or which way it's turned. */
const keys = new WeakMap<Item, string>();
function keyOf(i: Item): string {
  let k = keys.get(i);
  if (k === undefined) {
    const { pos: _p, rotationDeg: _r, ...rest } = i;
    keys.set(i, (k = JSON.stringify(rest)));
  }
  return k;
}

interface Props {
  item: Item;
  actors: readonly Actor[];
  colors: CanvasColors;
  muted: boolean;
  tone?: number;
  /** Zoom, px per cm. */
  scale: number;
}

export const Art = memo(
  function Art({ item, actors, colors, muted, tone, scale }: Props) {
    const outer = useRef<Konva.Group>(null);
    const key = keyOf(item);
    // The zoom the picture was made at: until there's a new one it grows and shrinks with the plan.
    const at = useRef(scale);
    const bake = useRef(() => {});
    bake.current = () => {
      const g = outer.current;
      if (!g?.getLayer()) return;
      g.clearCache();
      at.current = scale;
      g.scale({ x: 1 / scale, y: 1 / scale });
      g.getChildren()[0]?.scale({ x: scale, y: scale });
      const box = g.getClientRect({ skipTransform: true });
      const across = Math.max(box.width, box.height);
      const ratio = Math.min(Konva.pixelRatio * OVER, MOST / Math.max(1, across));
      // Zoomed far in, a picture would be huge or blurred: the shapes are drawn instead.
      if (across >= 1 && ratio >= Konva.pixelRatio) g.cache({ pixelRatio: ratio });
      g.getLayer()?.batchDraw();
    };
    // Drawn anew: the old picture is wrong straight away.
    useLayoutEffect(() => {
      outer.current?.clearCache();
      later(outer, () => bake.current());
    }, [key, actors, colors, muted, tone]);
    // Only the zoom: the old one will do until it settles.
    useEffect(() => later(outer, () => bake.current()), [scale]);
    useEffect(() => {
      const me = { clear: () => void outer.current?.clearCache(), again: () => later(outer, () => bake.current()) };
      drawn.add(me);
      return () => {
        drawn.delete(me);
        waiting.delete(outer);
      };
    }, []);
    // The picture is made in screen dots, so lines of a fixed width on screen keep it.
    return (
      <Group ref={outer} scaleX={1 / at.current} scaleY={1 / at.current}>
        <Group scaleX={at.current} scaleY={at.current}>
          <ItemShape item={item} actors={actors} colors={colors} muted={muted} tone={tone} />
        </Group>
      </Group>
    );
  },
  (a, b) => a.scale === b.scale && a.muted === b.muted && a.tone === b.tone && a.colors === b.colors && a.actors === b.actors && (a.item === b.item || keyOf(a.item) === keyOf(b.item)),
);
