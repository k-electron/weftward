/** Ten isles, one per level, and the guardian moth tied to each. The Ten rank from 10 down to 1. */
import type { LearnerRecord } from '../core/types.ts';

export interface Guardian {
  name: string;
  title: string;
  rank: number;
  temper: string;
}

export interface Isle {
  level: number;
  name: string;
  /** What you'll learn, in one plain line. */
  skill: string;
  /** The line under the news that its guardian has gone. */
  mended: string;
  guardian: Guardian;
}

export const ISLES: readonly Isle[] = [
  {
    level: 1,
    name: 'Pinfold',
    skill: 'Find home by feel, then type F, J and space.',
    mended:
      'The gate shuts with a solid click. Someone says they can find it with their eyes closed.',
    guardian: {
      name: 'Fumbledown',
      title: 'Keeper of the Doorstep',
      rank: 10,
      temper: 'Moves the doormat whenever you turn away, so nobody can find the door by feel.',
    },
  },
  {
    level: 2,
    name: 'The Two Masts',
    skill: 'Add D and K, one for each middle finger.',
    mended: 'Both masts stand straight, each with its own sail.',
    guardian: {
      name: 'Tallow',
      title: 'The Go-Between',
      rank: 9,
      temper: 'Squeezes in beside a key you know and pretends to be it.',
    },
  },
  {
    level: 3,
    name: 'Ringmere',
    skill: 'Add S and L, for the two ring fingers.',
    mended: 'The banks return, then the reeds, then one very surprised duck.',
    guardian: {
      name: 'Burr',
      title: 'The Clinger',
      rank: 8,
      temper: 'Clings to the ring fingers, which never liked going anywhere alone.',
    },
  },
  {
    level: 4,
    name: 'Thimble Cay',
    skill: 'Add A and semicolon for the little fingers. That makes all nine keys.',
    mended: 'The door opens. The woman inside has made tea, and a point of it.',
    guardian: {
      name: 'Pinch',
      title: 'Lurker at the Far Edge',
      rank: 7,
      temper: 'Sits at the far edge of each hand and counts on you not bothering to reach it.',
    },
  },
  {
    level: 5,
    name: 'Buttontin',
    skill: 'Type any of the nine keys, in any order.',
    mended:
      'Everything lands somewhere sensible. A chair ends up on a roof, but that was always there.',
    guardian: {
      name: 'Ragbag',
      title: 'Tipper of Tins',
      rank: 6,
      temper: 'Muddles the keys into any order, then waits to watch you hunt.',
    },
  },
  {
    level: 6,
    name: 'Mitten Holm',
    skill: 'Roll between any two fingers of a hand without a stumble.',
    mended: 'A stitched seam joins the halves. They still argue, but now across a table.',
    guardian: {
      name: 'Lopside',
      title: 'The One-Sided',
      rank: 5,
      temper: 'Gnaws one side of the cloth at a time, never the side you were ready for.',
    },
  },
  {
    level: 7,
    name: 'Twinsby',
    skill: 'Sort out the keys you mix up most.',
    mended: 'The post arrives where it was sent. One baker is quietly disappointed.',
    guardian: {
      name: 'Vell',
      title: 'The Swapper',
      rank: 4,
      temper: 'Swaps things that look alike: salt for sugar, left for right, D for K.',
    },
  },
  {
    level: 8,
    name: 'Lantern Head',
    skill: 'Watch the screen, not your hands, and spot mistakes fast.',
    mended: 'The lamp looks out again. Ships that were never lost stop by to say thank you.',
    guardian: {
      name: 'Sidelong',
      title: 'The One Nobody Watches',
      rank: 3,
      temper: 'Lives where nobody is looking, and makes its little holes there without a sound.',
    },
  },
  {
    level: 9,
    name: 'Longwarp',
    skill: 'Type longer lines at a gentle, even pace.',
    mended: 'The scarf is finished, and the last row is as tidy as the first.',
    guardian: {
      name: 'Dwindle',
      title: 'Mistress of the Second Half',
      rank: 2,
      temper: 'Never hurries. Waits for the second half, when the lines start to sag.',
    },
  },
  {
    level: 10,
    name: 'Morrow',
    skill: 'Show all nine keys cold, with no help, after a rest.',
    mended: 'Morning arrives on all ten isles at once. The edge of the sky holds.',
    guardian: {
      name: 'Hush',
      title: 'First of the Moths',
      rank: 1,
      temper: 'Wakes on a cold morning and asks for everything you know, with no help.',
    },
  },
];

export function isleFor(level: number): Isle | null {
  return ISLES.find((isle) => isle.level === level) ?? null;
}

/**
 * The isles to show as mended. The last guardian stays until the whole phase is done, and then
 * every isle is home, those travelled on from too.
 */
export const homeIsles = (record: LearnerRecord): number[] =>
  record.phaseDone
    ? ISLES.map((isle) => isle.level)
    : record.passed.filter((level) => level !== ISLES.length);
