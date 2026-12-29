/**
 * What an isle asks besides its keys, one plain line each with how far it has got. The keys show
 * what is asked of them themselves. The crossing, the results and Homerow all say it with these.
 */
import { keyName } from '../../core/layout.ts';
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

function words(r: Requirement): string {
  const { kind, met, need, missing } = r;
  const have = Math.min(r.have, need);
  const of = met ? '' : `: ${have} of ${need}`;
  switch (kind) {
    case 'pairs':
      return met
        ? 'Your mix-ups are sorted'
        : `Sort your mix-ups, ${some(missing)}: ${have} of ${need} right`;
    case 'moves':
      return met ? 'Loose moves are tied off' : `Moves to tie off: ${some(missing)}`;
    case 'even':
      return `Every key found about as easily${of}`;
    case 'noticed':
      return met ? 'You catch slips fast' : `Catch slips within two presses${of}`;
    case 'score':
      return met || !have
        ? `${need} in 100 right first time`
        : `Right first time: ${have} in 100, needs ${need}`;
    case 'pace':
      return met || !have
        ? `A gentle pace of ${need} words a minute`
        : `A gentle pace: ${have} of ${need} words a minute`;
    case 'fade':
      return 'Stay as steady to the end';
    case 'runs':
      return `Crossings at this isle: ${have} of ${need}`;
    case 'sessions':
      return `Separate visits practised: ${have} of ${need}`;
    default:
      return r.label;
  }
}

/** Keys, kept keys and the practice total are drawn on the keys, so they have no line here. */
const DRAWN: ReadonlySet<Requirement['kind']> = new Set(['solid', 'unslipped', 'kept', 'total']);

export function asks(requirements: readonly Requirement[]): Ask[] {
  const tried = requirements.find((r) => r.id === 'moves:tried');
  const steady = requirements.find((r) => r.id === 'moves:steady');
  return requirements.flatMap((r): Ask[] => {
    if (DRAWN.has(r.kind) || r === steady) return [];
    if (r !== tried || !steady) return [{ ids: [r.id], text: words(r), met: r.met }];
    // The two halves of one thing: try every move, and leave none shaky.
    const shaky = steady.need - steady.have;
    const met = r.met && steady.met;
    const how = met
      ? 'all tried, none shaky'
      : `${r.have} of ${r.need} tried${shaky ? `, ${shaky} shaky` : ''}`;
    return [{ ids: [r.id, steady.id], text: `Moves between two fingers: ${how}`, met }];
  });
}
