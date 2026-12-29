/** Warns before practice that would put off a check that is open now. */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { LearnerRecord } from '../../core/types.ts';
import { checkAhead, spoilWords } from './check.ts';
import { Dialog } from './Dialog.tsx';
import { setOut } from './play.ts';

/** `start` sets out to a level, asking first if it has to. Put `warning` anywhere in the screen. */
export function useCheckGuard(record: LearnerRecord | undefined): {
  start: (level: number) => void;
  warning: ComponentChildren;
} {
  const [held, setHeld] = useState<number | null>(null);
  const start = (level: number) => {
    if (!record) return;
    if (checkAhead(record)?.open && level !== record.level) setHeld(level);
    else setOut(record, level);
  };
  const warning = record && held !== null && (
    <Dialog title="The check is open now">
      <p>{spoilWords}</p>
      <button
        type="button"
        class="btn btn-primary"
        data-nav
        data-nav-first
        onClick={() => setOut(record, record.level)}
      >
        Go to the check
      </button>
      <button type="button" class="btn" data-nav onClick={() => setOut(record, held)}>
        Practise anyway
      </button>
      <button type="button" class="btn" data-nav data-nav-back onClick={() => setHeld(null)}>
        Not yet
      </button>
    </Dialog>
  );
  return { start, warning };
}
