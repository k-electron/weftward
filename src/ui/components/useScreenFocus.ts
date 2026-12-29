import { useLayoutEffect } from 'preact/hooks';
import { focusFirst, guardNav } from '../nav.ts';

/** Put focus on the screen's first choice as it opens, and again when `key` changes. */
export function useScreenFocus(key?: unknown, guard = false): void {
  useLayoutEffect(() => {
    if (guard) guardNav();
    focusFirst();
  }, [key, guard]);
}
