/** The charms of the visit under way, for any screen that wants to speak of them. */

import { sittingAt } from '../core/engine/rest.ts';
import { loadPhase } from '../core/index.ts';
import { charmById } from '../game/charms.ts';
import { voyageIn } from '../game/shop.ts';
import type { Charm } from '../game/types.ts';
import type { Profile } from './profile.ts';

/** What is held for the next crossing. Empty once the learner has rested. */
export function heldCharms({ game, learner }: Profile, now: number): Charm[] {
  const { sitting } = sittingAt(loadPhase(), learner, now);
  return voyageIn(game, sitting).charms.flatMap((id) => charmById(id) ?? []);
}
