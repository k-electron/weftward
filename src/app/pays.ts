/** Turns what charms did into what the screen shows: the numbers by the sum, and the multipliers. */
import type { GameEvent } from '../game/types.ts';
import type { Factor, HeldCharm, Pays } from './view.ts';

/** One for each charm held, in the order taken, so its pill and its numbers match. */
export const CHARM_COLOURS: readonly string[] = [
  'var(--weld)',
  'var(--madder-soft)',
  'var(--woad-soft)',
  'var(--verdigris-soft)',
  'var(--linen)',
];

/** Additions closer together than this run into one growing number. */
const MERGE_MS = 900;

export function payOut(
  pays: Pays,
  events: readonly GameEvent[],
  held: readonly HeldCharm[],
  now: number,
): Pays {
  let next = pays;
  for (const event of events) {
    if (event.type !== 'charm') continue;
    const colour = held.find((c) => c.id === event.id)?.colour ?? '';
    for (const side of ['thread', 'tension'] as const) {
      const added = event.effect[side];
      if (!added) continue;
      const last = next[side];
      const amount = added + (last && now - last.at < MERGE_MS ? last.amount : 0);
      next = { ...next, [side]: { amount, colour, seq: (last?.seq ?? 0) + 1, at: now } };
    }
  }
  return next;
}

/** The charms that multiplied this line, in the order they did. */
export function factorsOf(events: readonly GameEvent[], held: readonly HeldCharm[]): Factor[] {
  return events.flatMap((event) => {
    if (event.type !== 'charm' || !event.effect.times) return [];
    const charm = held.find((c) => c.id === event.id);
    return charm ? [{ name: charm.name, times: event.effect.times, colour: charm.colour }] : [];
  });
}
