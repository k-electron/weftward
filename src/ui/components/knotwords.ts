/**
 * What an isle asks besides its keys, one plain line each: what is needed and how far it has got.
 * The keys show what is asked of them themselves. The crossing, the results and Homerow all say it
 * with these.
 */
import { keyName } from '../../core/layout.ts';
import { PAIR_RIGHT_NEEDED } from '../../core/learner/record.ts';
import type { Requirement } from '../../core/types.ts';
import { BARS } from '../book/phase.ts';

const listed = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/** The one way the game says what "solid" asks of a key. */
export const SOLID_RULE = `A key is solid once ${BARS.solid} of its last ${BARS.of} are right, and stays solid unless that falls to ${BARS.slipped}.`;

/** A mix-up "s/d" as "S with D", a move "s>d" as "S then D". */
export function pairNames(id: string): string {
  const [a = '', b = a] = id.length === 2 ? [...id] : id.split(/[>/]/);
  return `${keyName(a)} ${id.includes('>') ? 'then' : 'with'} ${keyName(b)}`;
}

export interface Ask {
  /** The requirements it speaks for. */
  ids: string[];
  text: string;
  met: boolean;
}

const some = (ids: readonly string[]) =>
  ids.length > 3 ? `${ids.length} of them` : listed.format(ids.map(pairNames));

/** How things stood before the crossing. */
export interface Before {
  requirements: readonly Requirement[];
  /** The last crossing at this isle, for what one run alone can measure. */
  last?: { clean: number; wpm: number } | undefined;
}

/** Said only when there is something to set against, and it differs. */
const since = (now: number, then: number | undefined, word = 'was') =>
  then === undefined || then === now ? '' : ` (${word} ${then})`;

function words(r: Requirement, before: Before | undefined): string {
  const { kind, met, have, need, missing } = r;
  const then = before?.requirements.find((b) => b.id === r.id)?.have;
  const count = `${Math.min(have, need)} of ${need}${since(Math.min(have, need), then)}`;
  const last = before?.last;
  switch (kind) {
    case 'pairs':
      return met
        ? 'Your mix-ups are sorted'
        : `Get ${some(missing)} right ${PAIR_RIGHT_NEEDED} times in 10. So far ${count}`;
    case 'moves':
      return met ? 'Loose moves are tied off' : `Moves to tie off: ${some(missing)}`;
    case 'even':
      return met
        ? 'Every key comes about as easily as the rest'
        : `Keys that come as easily as the rest: ${count}`;
    case 'noticed':
      return met
        ? 'You catch your slips fast'
        : `Slips caught within two presses: ${have} of your last 10, needs ${need}${since(have, then)}`;
    case 'score': {
      // Nothing typed yet has no share to show.
      if (!have) return `Needs ${need} in 100 right first time`;
      const was = since(have, last && Math.floor(last.clean * 100 + 1e-9), 'last time');
      return `Right first time: ${have} in 100, needs ${need}${was}`;
    }
    case 'pace': {
      if (!have) return `A gentle pace: needs ${need} words a minute`;
      const was = since(have, last && Math.floor(last.wpm), 'last time');
      return `Pace: ${have} words a minute, needs ${need}${was}`;
    }
    case 'fade':
      if (met) return 'You stayed steady to the end';
      return have
        ? `Second half: ${have} in 100 right, needs ${need} to stay steady`
        : 'Stay as steady to the end';
    case 'runs':
      return `Crossings at this isle: ${Math.min(have, need)} of ${need}`;
    case 'sessions':
      return `Separate visits practised: ${count}`;
    default:
      return r.label;
  }
}

/** Keys, kept keys and the practice total are drawn on the keys, so they have no line here. */
const DRAWN: ReadonlySet<Requirement['kind']> = new Set(['solid', 'unslipped', 'kept', 'total']);

/** A move goes well once it has had its tries and is right more than half the time. */
function movesWell(all: readonly Requirement[]): { well: number; of: number } | null {
  const tried = all.find((r) => r.id === 'moves:tried');
  const steady = all.find((r) => r.id === 'moves:steady');
  if (!tried || !steady) return null;
  return { well: tried.have - (steady.need - steady.have), of: tried.need };
}

export function asks(requirements: readonly Requirement[], before?: Before): Ask[] {
  const moves = movesWell(requirements);
  return requirements.flatMap((r): Ask[] => {
    if (DRAWN.has(r.kind) || (moves && r.id === 'moves:steady')) return [];
    if (!moves || r.id !== 'moves:tried') {
      return [{ ids: [r.id], text: words(r, before), met: r.met }];
    }
    // Trying every move and leaving none shaky are one thing to the learner.
    const met = moves.well >= moves.of;
    const then = before && movesWell(before.requirements)?.well;
    const text = met
      ? 'Every one-hand move goes well'
      : `One-hand moves going well: ${moves.well} of ${moves.of}${since(moves.well, then)}, needs all`;
    return [{ ids: ['moves:tried', 'moves:steady'], text, met }];
  });
}
