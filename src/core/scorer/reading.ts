/**
 * Reads the presses every possible way and keeps the reading that blames the fewest slips.
 *
 * The screen's cursor follows from the presses alone, so the only unknown is where in the text the
 * typist thought they were. That is one number per press, which makes this a small dynamic programme.
 */

/** One press as it was explained. */
export interface Step {
  prev: Step | null;
  key: string;
  helped: boolean;
  /** Where the screen's cursor was. */
  cursor: number;
  /** The letter the typist was aiming at. */
  aim: number;
  /** First letter passed over to get to `aim`, if any were. */
  skipped: number | null;
  /** The key was the one at `aim`. */
  fit: boolean;
}

export interface Position {
  cost: number;
  step: Step | null;
  /** Presses aimed past the cursor since the typist was last in place. */
  astray: number;
  /** The letter they were missing when they went astray. */
  missed: number | null;
}

/** Index = the letter the typist will aim at next. */
export type Positions = (Position | undefined)[];

// Fewest slips decides. Ties go to the reading with less typing in the wrong place, then fewer
// mistakes made away from the waiting letter, then fewer skips.
const SLIP = 1e9;
const AWAY = 1e3;
const ASTRAY = 1e6;
const SKIP = 1;

export function startPositions(): Positions {
  return [{ cost: 0, step: null, astray: 0, missed: null }];
}

export function best(positions: Positions): Position {
  let found: Position | undefined;
  for (const p of positions) if (p && (!found || p.cost < found.cost)) found = p;
  return found as Position;
}

export function advance(
  text: string,
  positions: Positions,
  cursor: number,
  key: string,
  helped: boolean,
): Positions {
  const next: Positions = new Array(text.length + 1);

  const offer = (from: Position, aim: number, skipped: number | null) => {
    if (aim >= text.length) return;
    const fit = key === text[aim];
    const away = aim !== cursor;
    let cost = from.cost + (skipped === null ? 0 : SLIP + SKIP);
    if (!fit) cost += SLIP + (away ? AWAY : 0);
    else if (away) cost += ASTRAY;
    const step: Step = { prev: from.step, key, helped, cursor, aim, skipped, fit };
    const astray = away ? from.astray + 1 : 0;
    let missed: number | null;
    if (away) missed = from.missed ?? skipped ?? aim;
    else missed = fit ? null : cursor;
    const reached: Position = { cost, step, astray, missed };
    const keep = (to: number) => {
      const held = next[to];
      if (!held || cost < held.cost) next[to] = reached;
    };
    // After a wrong key they either stay to try again, or type on without noticing.
    if (!fit) keep(aim);
    keep(aim + 1);
  };

  for (let at = cursor; at < text.length; at++) {
    // Looking back at the screen and returning to the waiting letter is free.
    const from = at === cursor ? best(positions) : positions[at];
    if (!from) continue;
    offer(from, at, null);
    // Once astray, a space left out is set aside with the rest: it gets typed again.
    if (at > cursor && text[at] === ' ') offer(from, at + 1, null);
    offer(from, at + 1, at);
    if (text[at] !== ' ') {
      const space = text.indexOf(' ', at);
      const end = space < 0 ? text.length : space;
      if (end > at + 1) offer(from, end, at);
      if (end > at) offer(from, end + 1, at);
    }
  }
  return next;
}
