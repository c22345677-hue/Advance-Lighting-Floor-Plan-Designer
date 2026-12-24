import { useSyncExternalStore } from 'react';

/** A phone, upright or on its side (styles.css has the same condition). */
const PHONE = '(max-width: 520px), (max-height: 520px) and (orientation: landscape)';
const query = () => (typeof window === 'undefined' ? undefined : window.matchMedia?.(PHONE));

/** Held upright: the categories run along the bottom and the side panel is a sheet over the plan. */
export const isUpright = () => typeof window !== 'undefined' && (window.matchMedia?.('(max-width: 520px)').matches ?? false);

export const isPhone = () => query()?.matches ?? false;

/** Follows the phone being turned. */
export const usePhone = () =>
  useSyncExternalStore(
    (changed) => {
      const q = query();
      q?.addEventListener('change', changed);
      return () => q?.removeEventListener('change', changed);
    },
    isPhone,
    () => false,
  );
