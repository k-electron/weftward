/**
 * The swarm. It moves one beat for each press, so it holds still while the learner thinks. A few
 * big moths come to each line, never more than a handful at once, and any not caught by the next
 * line drift off with their dust.
 */
import { createRng } from '../core/rng.ts';
import type { Moth, MothFell, MothKind } from './types.ts';

/** `hp` is the hits it takes: most fall to one clean letter. */
export const MOTHS: Record<MothKind, { hp: number; dust: number; weight: number }> = {
  nibbler: { hp: 1, dust: 1, weight: 68 },
  duster: { hp: 1, dust: 3, weight: 18 },
  cocoon: { hp: 2, dust: 5, weight: 11 },
  lantern: { hp: 2, dust: 14, weight: 3 },
};
const KINDS = Object.keys(MOTHS) as MothKind[];

/** Presses a moth takes to cross from far away to the shuttle. */
export const APPROACH = 90;
/** Weave for each point of damage in the pull. */
export const WEAVE_PER_HIT = 18;
/** Moths a clean group's volley reaches. */
const VOLLEY = 2;
/** The most on screen at once, and how few are left before more of the line's moths arrive. */
export const IN_VIEW = 8;
const TOP_UP = 5;
/** A line's moths are worth their number times this: tuned in the game's simulator. */
const DUST_SCALE = 0.76;
/** Places across the sky, in the order they fill, so that moths don't pile up. */
const LANES = [1, 5, 3, 7, 0, 4, 2, 6];

export interface Swarm {
  readonly moths: readonly Moth[];
  /** A new line's moths. They grow in number with its length and with each line woven. */
  spawn(presses: number, line: number, extra: number): Moth[];
  needle(): MothFell[];
  volley(): MothFell[];
  pull(weave: number): MothFell[];
  /** Every moth still out, all at once. */
  sweep(): MothFell[];
  /** The last line's leftovers go. Returns the ids of those that were on screen. */
  drift(): number[];
  /** One beat closer: those that flew off, and more of the line's moths if there is room. */
  beat(): { gone: number[]; arrived: Moth[] };
}

export function createSwarm(seed: number): Swarm {
  const rng = createRng(seed);
  const moths: Moth[] = [];
  /** Still to come this line. */
  let waiting: Moth[] = [];
  let nextId = 1;

  const nearest = () => [...moths].sort((a, b) => a.z - b.z || a.id - b.id);
  const copies = (list: Moth[]) => list.map((m) => ({ ...m }));

  function arrive(count: number): Moth[] {
    const some = waiting.splice(0, Math.max(0, count));
    moths.push(...some);
    return copies(some);
  }

  function hurt(moth: Moth, damage: number, felled: MothFell[]) {
    moth.hp -= damage;
    if (moth.hp > 0) return;
    moths.splice(moths.indexOf(moth), 1);
    felled.push({ id: moth.id, dust: moth.dust });
  }

  return {
    moths,

    spawn(presses, line, extra) {
      const reckoned = Math.round(presses * (0.4 + 0.07 * line) * (1 + extra));
      const count = Math.round(reckoned / 2);
      // Fewer and bigger, so each carries more: the line's dust is what twice as many would.
      const worth = (reckoned / Math.max(1, count)) * DUST_SCALE;
      let owed = 0;
      waiting = Array.from({ length: count }, (_, i): Moth => {
        const kind = rng.weighted(KINDS, (k) => MOTHS[k].weight);
        const { hp } = MOTHS[kind];
        owed += MOTHS[kind].dust * worth;
        const dust = Math.floor(owed);
        owed -= dust;
        const lane = LANES[i % LANES.length] as number;
        return {
          id: nextId++,
          kind,
          hp,
          maxHp: hp,
          dust,
          x: ((lane + 0.2 + rng.next() * 0.6) / LANES.length) * 2 - 1,
          y: (((i >> 1) % 2) + rng.next()) / 2,
          // Spread the wave out so it arrives as a swarm and not as a wall.
          z: 0.7 + rng.next() * 0.3,
        };
      });
      return arrive(IN_VIEW - moths.length);
    },

    needle() {
      const felled: MothFell[] = [];
      const target = nearest()[0];
      if (target) hurt(target, 1, felled);
      return felled;
    },

    volley() {
      const felled: MothFell[] = [];
      for (const moth of nearest().slice(0, VOLLEY)) hurt(moth, 1, felled);
      return felled;
    },

    pull(weave) {
      const felled: MothFell[] = [];
      let damage = Math.floor(weave / WEAVE_PER_HIT);
      for (const moth of nearest()) {
        if (damage <= 0) break;
        const hit = Math.min(damage, moth.hp);
        damage -= hit;
        hurt(moth, hit, felled);
      }
      return felled;
    },

    sweep() {
      waiting = [];
      return moths.splice(0).map((m) => ({ id: m.id, dust: m.dust }));
    },

    drift() {
      waiting = [];
      return moths.splice(0).map((m) => m.id);
    },

    beat() {
      for (const moth of moths) moth.z -= 1 / APPROACH;
      const gone = moths.filter((m) => m.z <= 0).map((m) => m.id);
      for (let i = moths.length - 1; i >= 0; i--) {
        if ((moths[i] as Moth).z <= 0) moths.splice(i, 1);
      }
      return { gone, arrived: arrive(moths.length < TOP_UP ? 1 : 0) };
    },
  };
}
