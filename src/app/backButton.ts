import { useEffect, useRef } from 'react';
import { isUpright } from './phone';

interface Closers {
  /** Finish drawing or walls, keeping what was drawn. */
  tool: () => void;
  /** Close the panel (a sheet over the plan on a phone held upright). */
  sheet: () => void;
}

/** What can be open over the plan, the topmost first. */
const LAYERS: { find: string; close: (el: HTMLElement, c: Closers) => void }[] = [
  { find: '.dialog-backdrop', close: escape },
  { find: '.popover, .menu-pop, .layers-pop', close: escape },
  { find: '.walk', close: (el) => el.querySelector<HTMLElement>('.walk-close')?.click() },
  { find: '.camera-window.full', close: (el) => el.querySelector<HTMLElement>('.camera-back')?.click() },
  { find: '.panel.open', close: (_, c) => c.sheet() },
  { find: '.tool-badge.walls', close: (_, c) => c.tool() },
];
function escape() {
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
}
const openLayers = () => LAYERS.flatMap((l) => (l.find === '.panel.open' && !isUpright() ? [] : [...document.querySelectorAll<HTMLElement>(l.find)].map((el) => ({ el, close: l.close }))));
const step = () => (window.history.state as { layer?: number } | null)?.layer ?? 0;

/**
 * Touch screens: the device's Back (button or swipe) closes what is open over the plan instead of
 * leaving the app. Each thing opened adds a step to the browser's history for Back to take off;
 * a step left over from something closed another way is used by the next thing, or skipped.
 */
export function useBackCloses(closers: Closers) {
  const latest = useRef(closers);
  latest.current = closers;
  useEffect(() => {
    if (!window.matchMedia?.('(pointer: coarse)').matches) return;
    let steps = step();
    let hash = window.location.hash;
    let timer = 0;
    const add = () => {
      hash = window.location.hash;
      try {
        for (const depth = openLayers().length; steps < depth; ) window.history.pushState({ layer: ++steps }, '');
      } catch {
        // A frame without its own history: Back stays the browser's.
      }
    };
    // After a tap has had its effect (a browser only counts steps that follow one).
    const tapped = () => {
      clearTimeout(timer);
      timer = window.setTimeout(add, 250);
    };
    const back = () => {
      const [from, to] = [steps, step()];
      steps = to;
      // Another link was opened, or it was Forward.
      if (window.location.hash !== hash || to >= from) return void (hash = window.location.hash);
      const top = openLayers()[0];
      if (top) top.close(top.el, latest.current);
      else window.history.back();
    };
    window.addEventListener('click', tapped, true);
    window.addEventListener('popstate', back);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('click', tapped, true);
      window.removeEventListener('popstate', back);
    };
  }, []);
}
