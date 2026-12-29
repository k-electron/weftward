/** What dust is heading towards: the cheapest thing at the Market that isn't owned yet. */

import { homeIsles } from '../../content/isles.ts';
import { shows } from '../../content/shows.ts';
import type { LearnerRecord } from '../../core/types.ts';
import { CHARMS } from '../../game/charms.ts';
import { FINISHES, TOWN } from '../../game/shop.ts';
import type { GameSave } from '../../game/types.ts';
import { PHASE } from '../book/phase.ts';

const number = (n: number): string => n.toLocaleString('en-GB');

interface Ware {
  /** As it reads after "for". */
  name: string;
  cost: number;
}

function onSale(game: GameSave, learner: LearnerRecord): Ware[] {
  const { charms } = shows(PHASE, learner, game.crossings);
  const mended = homeIsles(learner);
  const open = (after?: number) => after === undefined || mended.includes(after);
  return [
    ...(charms ? CHARMS : [])
      .filter((c) => !game.charmsKnown.includes(c.id))
      .map((c) => ({ name: `${c.name}, a charm`, cost: c.cost })),
    // As at the Market: a building that only does something for charms waits for them.
    ...TOWN.filter((t) => charms || !t.perk || t.perk === 'dustTenth')
      .filter((t) => !game.town.includes(t.id) && open(t.afterLevel))
      .map((t) => ({ name: `the ${t.name.replace(/^The /, '')}`, cost: t.cost })),
    ...FINISHES.filter((f) => !game.finishes.includes(f.id) && open(f.afterLevel)).map((f) => ({
      name: `${f.name}, a ${f.slot}`,
      cost: f.cost,
    })),
  ];
}

/** One line: "21 more for the Rain well." Null when there is nothing left to buy. */
export function nextBuy(game: GameSave, learner: LearnerRecord): string | null {
  const [next] = onSale(game, learner).sort((a, b) => a.cost - b.cost);
  if (!next) return null;
  const short = next.cost - game.dust;
  return short > 0 ? `${number(short)} more for ${next.name}.` : `Enough now for ${next.name}.`;
}
