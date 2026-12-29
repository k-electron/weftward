/** What dust can newly buy: said the first time a thing is within reach, and not again. */

import { homeIsles } from '../../content/isles.ts';
import { shows } from '../../content/shows.ts';
import type { LearnerRecord } from '../../core/types.ts';
import { CHARMS } from '../../game/charms.ts';
import { FINISHES, TOWN } from '../../game/shop.ts';
import type { GameSave } from '../../game/types.ts';
import { PHASE } from '../book/phase.ts';

interface Ware {
  id: string;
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
      .map((c) => ({ id: c.id, name: `${c.name}, a charm`, cost: c.cost })),
    // As at the Market: a building that only does something for charms waits for them.
    ...TOWN.filter((t) => charms || !t.perk || t.perk === 'dustTenth')
      .filter((t) => !game.town.includes(t.id) && open(t.afterLevel))
      .map((t) => ({ id: t.id, name: `the ${t.name.replace(/^The /, '')}`, cost: t.cost })),
    ...FINISHES.filter((f) => !game.finishes.includes(f.id) && open(f.afterLevel)).map((f) => ({
      id: f.id,
      name: `${f.name}, a ${f.slot}`,
      cost: f.cost,
    })),
  ];
}

export interface Buy {
  /** The cheapest of the things newly within reach. */
  name: string;
  /** To note in `GameSave.tips` once said. */
  ids: string[];
}

/** Results say it once and Homerow says it once, each keeping its own note of what it has said. */
export function newlyAffordable(
  game: GameSave,
  learner: LearnerRecord,
  at: 'results' | 'home',
): Buy | null {
  const fresh = onSale(game, learner)
    .filter((w) => w.cost <= game.dust && !game.tips.includes(`${at}:${w.id}`))
    .sort((a, b) => a.cost - b.cost);
  const [first] = fresh;
  return first ? { name: first.name, ids: fresh.map((w) => `${at}:${w.id}`) } : null;
}
