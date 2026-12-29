/** The swarm. It moves one beat for each press, so it holds still while the learner thinks. */
import { createRng } from '../core/rng.ts';
import type { Moth, MothFell, MothKind } from './types.ts';

/** `perLine` is added to a moth's toughness for each line already woven. */
export const MOTHS: Record<
  MothKind,
  { hp: number; perLine: number; dust: number; weight: number }
> = {
  nibbler: { hp: 1, perLine: 0, dust: 1, weight: 68 },
  duster: { hp: 2, perLine: 0.5, dust: 3, weight: 18 },
  cocoon: { hp: 6, perLine: 2, dust: 5, weight: 11 },
  lantern: { hp: 5, perLine: 1, dust: 14, weight: 3 },
};
const KINDS = Object.keys(MOTHS) as MothKind[];

/** Presses a moth takes to cross from far away to the shuttle. */
export const APPROACH = 90;
/** Weave for each point of damage in the pull. */
export const WEAVE_PER_HIT = 18;
/** Moths a clean group's volley reaches. */
const VOLLEY = 2;

export interface Swarm {
  readonly moths: readonly Moth[];
  /** A new wave. It grows with the length of the line and with each line woven. */
  spawn(presses: number, line: number, extra: number): Moth[];
  needle(): MothFell[];
  volley(): MothFell[];
  pull(weave: number): MothFell[];
  /** Every moth still out, all at once. */
  sweep(): MothFell[];
  /** One beat closer. Returns the ids of those that flew off. */
  beat(): number[];
}

export function createSwarm(seed: number): Swarm {
  const rng = createRng(seed);
  const moths: Moth[] = [];
  let nextId = 1;

  const nearest = () => [...moths].sort((a, b) => a.z - b.z || a.id - b.id);

  function hurt(moth: Moth, damage: number, felled: MothFell[]) {
    moth.hp -= damage;
    if (moth.hp > 0) return;
    moths.splice(moths.indexOf(moth), 1);
    felled.push({ id: moth.id, dust: moth.dust });
  }

  return {
    moths,

    spawn(presses, line, extra) {
      const count = Math.round(presses * (0.4 + 0.07 * line) * (1 + extra));
      const wave = Array.from({ length: count }, (): Moth => {
        const kind = rng.weighted(KINDS, (k) => MOTHS[k].weight);
        const hp = Math.round(MOTHS[kind].hp + MOTHS[kind].perLine * line);
        return {
          id: nextId++,
          kind,
          hp,
          maxHp: hp,
          dust: MOTHS[kind].dust,
          x: rng.next() * 2 - 1,
          y: rng.next(),
          // Spread the wave out so it arrives as a swarm and not as a wall.
          z: 0.7 + rng.next() * 0.3,
        };
      });
      moths.push(...wave);
      return wave.map((m) => ({ ...m }));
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
      return moths.splice(0).map((m) => ({ id: m.id, dust: m.dust }));
    },

    beat() {
      for (const moth of moths) moth.z -= 1 / APPROACH;
      const gone = moths.filter((m) => m.z <= 0).map((m) => m.id);
      for (let i = moths.length - 1; i >= 0; i--) {
        if ((moths[i] as Moth).z <= 0) moths.splice(i, 1);
      }
      return gone;
    },
  };
}
