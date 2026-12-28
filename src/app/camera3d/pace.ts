// While something is dragged every open camera view has to be built and drawn again. A fast device
// does that every frame; on a slower one it would hold up the drag itself, so the views then take
// turns with a pause in between, as long as it takes for the plan to keep moving smoothly.

/** The pause between two views (ms), after a frame that took `frame` ms: half as long again as the frame, shrinking slowly. */
export const nextPause = (pause: number, frame: number): number => (frame > 26 ? Math.min(250, Math.max(pause * 1.2 + 10, frame * 1.5)) : frame < 19 ? Math.max(0, pause - 2) : pause);

const waiting = new Map<object, () => void>();
let pause = 0;
let last = -Infinity;
let before = 0;
let ticking = false;

function tick(now: number) {
  if (before) pause = nextPause(pause, now - before);
  before = now;
  while (waiting.size && (pause === 0 || now - last >= pause)) {
    const [who, build] = waiting.entries().next().value!;
    waiting.delete(who);
    last = now;
    build();
    if (pause > 0) break;
  }
  // Watches a little longer, so the time the last view took still counts.
  ticking = waiting.size > 0 || now - last < 300;
  if (ticking) requestAnimationFrame(tick);
  else before = 0;
}

/** Builds `who`'s view when it's its turn; asked again before that, only the latest is built. */
export function takeTurn(who: object, build: () => void): void {
  waiting.set(who, build);
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(tick);
}
/** The plan is being moved by finger: nothing in the scene changes, so the views wait and leave it the time. */
let resting = false;
export const restViews = (on: boolean): void => void (resting = on);
export const viewsRest = (): boolean => resting;
export const isWaiting = (who: object): boolean => waiting.has(who);
export const leave = (who: object): void => void waiting.delete(who);
