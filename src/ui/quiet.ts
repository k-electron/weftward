/** Holds keys back until none has been pressed for a moment, so someone still typing can't act. */
export const QUIET_GAP_MS = 600;

export function createQuietGate(gap = QUIET_GAP_MS) {
  let closed = false;
  let last = 0;
  return {
    close(now: number): void {
      closed = true;
      last = now;
    },
    open(): void {
      closed = false;
    },
    /** Is a press at `now` still held back? Each one that is starts the gap again. */
    holds(now: number): boolean {
      closed &&= now - last < gap;
      if (closed) last = now;
      return closed;
    },
  };
}
