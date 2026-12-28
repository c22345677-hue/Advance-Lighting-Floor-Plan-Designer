// Moving the plan by finger on a phone. Drawing the plan takes longer than a frame there (every
// light with its shadows), so while a finger moves it the picture already drawn is moved instead,
// which costs the phone nothing, and it's drawn afresh once it comes to rest. What comes in at the
// edges meanwhile is a rougher picture of the surroundings, made beforehand when there was time.
import type Konva from 'konva';
import { flushSync } from 'react-dom';
import { restViews } from './camera3d/pace';
import type { View } from './PlanCanvas';

const same = (a: View, b: View) => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && Math.abs(a.scale / b.scale - 1) < 1e-6;
/** How a picture drawn at `drawn` is moved and sized to look like `now` (`at`: its corner, screen px). */
export function shift(drawn: View, now: View, at = { x: 0, y: 0 }): { x: number; y: number; k: number } {
  const k = now.scale / drawn.scale;
  return { k, x: now.x + (at.x - drawn.x) * k, y: now.y + (at.y - drawn.y) * k };
}

/** Speed left after `ms` of coasting, as a share, and how far it went, px for each px/ms at the start. */
const COAST_MS = 325;
export const coast = (ms: number) => ({ speed: Math.exp(-ms / COAST_MS), far: COAST_MS * (1 - Math.exp(-ms / COAST_MS)) });
/** Slower than this (px/ms) it stands still. */
const STILL = 0.04;
const FASTEST = 4;

const AROUND_RES = 0.6;

export class PlanSlide {
  /** Where the plan is while it's moved; null: where it's drawn. */
  live: View | null = null;
  private held = false;
  /** Fingers are on the plan. */
  touched = false;
  /** Speed it's coasting at, px/ms. */
  private speed = 0;
  private sent: View | null = null;
  private drawn = new Map<Konva.Layer, View>();
  private frame = 0;
  private rest = 0;
  private later = 0;
  private track: { x: number; y: number; t: number }[] = [];
  private around: { view: View; canvas: HTMLCanvasElement; w: number; h: number } | null = null;
  private drawingAround = false;
  private readonly offDraw: (() => void)[] = [];

  constructor(
    private stage: Konva.Stage,
    /** The layers that move (not what stays in its corner). */
    private layers: Konva.Layer[],
    private keep: (v: View) => void,
    /** What stays in its place hears where the plan is. */
    private tell: (v: View | null) => void,
    /** Something on the plan is being dragged. */
    private busy: () => boolean,
  ) {
    for (const l of layers) {
      const drew = () => {
        if (this.drawingAround) return;
        this.drawn.set(l, this.at());
        if (this.live) this.apply();
        this.stale();
      };
      l.on('draw.slide', drew);
      this.offDraw.push(() => l.off('draw.slide'));
      this.drawn.set(l, this.at());
    }
    stage.container().style.position = 'relative';
    stage.container().style.overflow = 'hidden';
    this.stale();
  }

  destroy() {
    this.offDraw.forEach((f) => f());
    cancelAnimationFrame(this.frame);
    clearTimeout(this.rest);
    clearTimeout(this.later);
    this.around?.canvas.remove();
    this.live = null;
    this.done(true);
  }

  private at = (): View => ({ x: this.stage.x(), y: this.stage.y(), scale: this.stage.scaleX() });

  /** The finger moved the plan here. */
  to(v: View, t = performance.now()) {
    cancelAnimationFrame(this.frame);
    this.held = true;
    this.live = v;
    restViews(true);
    this.track.push({ x: v.x, y: v.y, t });
    while (this.track.length > 1 && t - this.track[0]!.t > 90) this.track.shift();
    this.apply();
    // Resting under the finger: time to draw it properly.
    clearTimeout(this.rest);
    this.rest = window.setTimeout(this.send, 250);
  }

  /** Visibly moving on by itself: a finger then stops it, rather than tapping something. */
  get coasting() {
    return this.speed > 0.15;
  }

  /** Draws it where it is right now, so a tap finds what is under it. */
  settle() {
    if (!this.live) return;
    cancelAnimationFrame(this.frame);
    this.speed = 0;
    this.held = false;
    flushSync(this.send);
    for (const l of this.layers) l.draw();
  }

  /** A finger is on it again: it stops where it is. */
  hold() {
    cancelAnimationFrame(this.frame);
    this.speed = 0;
    clearTimeout(this.rest);
    this.held = true;
    this.track = [];
  }

  /** Let go: it coasts on, if it was still moving (`coasting`), and is then drawn afresh. */
  release(coasting: boolean, t = performance.now()) {
    if (!this.live) return void (this.held = false);
    clearTimeout(this.rest);
    const [a, b] = [this.track[0], this.track[this.track.length - 1]];
    this.track = [];
    let [vx, vy] = [0, 0];
    if (coasting && a && b && b.t - a.t > 10 && t - b.t < 60 && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      vx = (b.x - a.x) / (b.t - a.t);
      vy = (b.y - a.y) / (b.t - a.t);
    }
    const speed = Math.hypot(vx, vy);
    if (speed < 0.1) return this.stop();
    const k = Math.min(1, FASTEST / speed);
    const from = this.live;
    let start = 0;
    const step = (now: number) => {
      start ||= now;
      const c = coast(now - start);
      this.speed = speed * k * c.speed;
      this.live = { ...from, x: from.x + vx * k * c.far, y: from.y + vy * k * c.far };
      this.apply();
      if (this.speed > STILL) this.frame = requestAnimationFrame(step);
      else this.stop();
    };
    this.frame = requestAnimationFrame(step);
  }

  private stop() {
    this.speed = 0;
    this.held = false;
    this.rest = window.setTimeout(this.send, 40);
  }

  /** Has it drawn where it is now. */
  send = () => {
    clearTimeout(this.rest);
    if (!this.live) return;
    if (same(this.live, this.at())) return this.done();
    this.sent = this.live;
    this.keep(this.live);
  };

  /** The view the plan is given changed: by this, or by something else (then that goes). */
  given(v: View) {
    if (!this.live || (this.sent && same(v, this.sent))) return;
    cancelAnimationFrame(this.frame);
    clearTimeout(this.rest);
    this.speed = 0;
    this.live = this.sent = v;
    this.held = false;
  }

  private done(gone = false) {
    if (this.held && !gone) return;
    restViews(false);
    this.live = this.sent = null;
    for (const l of this.layers) {
      const s = l.getNativeCanvasElement().style;
      s.transform = s.transformOrigin = s.willChange = '';
    }
    if (this.around) this.around.canvas.style.display = 'none';
    this.tell(null);
    if (!gone) this.stale();
  }

  private apply() {
    const now = this.live;
    if (!now) return;
    // Drawn where it is, and nothing is moving it: over.
    if (!this.held && this.sent && same(now, this.sent) && this.layers.every((l) => same(this.drawn.get(l)!, now))) return this.done();
    const put = (el: HTMLElement, m: { x: number; y: number; k: number }) => {
      el.style.transformOrigin = '0 0';
      el.style.willChange = 'transform';
      el.style.transform = `translate3d(${m.x}px, ${m.y}px, 0) scale(${m.k})`;
    };
    for (const l of this.layers) put(l.getNativeCanvasElement(), shift(this.drawn.get(l)!, now));
    const a = this.around;
    if (a) {
      a.canvas.style.display = '';
      put(a.canvas, shift(a.view, now, { x: -a.w, y: -a.h }));
    }
    this.tell(now);
  }

  /** The plan was drawn anew: its surroundings follow once nothing has changed for a while. */
  private stale() {
    clearTimeout(this.later);
    this.later = window.setTimeout(() => {
      if (this.live || this.touched || this.busy()) return this.stale();
      this.drawAround();
    }, 700);
  }

  private drawAround() {
    const [w, h] = [this.stage.width(), this.stage.height()];
    if (!w || !h) return;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * 3 * AROUND_RES);
    canvas.height = Math.round(h * 3 * AROUND_RES);
    canvas.style.cssText = `position:absolute;left:0;top:0;width:${w * 3}px;height:${h * 3}px;display:none;pointer-events:none`;
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const view = this.at();
    // A layer at a time, so a finger that comes down meanwhile isn't kept waiting for all of it.
    const layer = (k: number) => {
      if (this.live || this.touched) return this.stale();
      const l = this.layers[k];
      if (!l) {
        this.around?.canvas.remove();
        this.around = { view, canvas, w, h };
        // Behind the plan itself.
        this.stage.container().prepend(canvas);
        return;
      }
      this.drawingAround = true;
      try {
        ctx.drawImage(l.toCanvas({ x: -w, y: -h, width: w * 3, height: h * 3, pixelRatio: AROUND_RES }), 0, 0);
      } finally {
        this.drawingAround = false;
      }
      this.later = window.setTimeout(() => layer(k + 1), 30);
    };
    layer(0);
  }
}
