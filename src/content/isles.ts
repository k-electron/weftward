/** Ten isles, one per level, and the guardian moth tied to each. The Ten rank from 10 down to 1. */
import type { LearnerRecord } from '../core/types.ts';

export interface Guardian {
  name: string;
  title: string;
  rank: number;
  temper: string;
  leaves: string;
}

export interface Isle {
  level: number;
  name: string;
  /** What you'll learn, in one plain line. */
  skill: string;
  arrive: string;
  mended: string;
  guardian: Guardian;
}

export const ISLES: readonly Isle[] = [
  {
    level: 1,
    name: 'Pinfold',
    skill: 'Find home by feel, then type F, J and space.',
    arrive:
      'A sheep pen floats here with no sheep and half a gate. Two stone bumps mark the old path.',
    mended:
      'The gate shuts with a solid click. Someone says they can find it with their eyes closed.',
    guardian: {
      name: 'Fumbledown',
      title: 'Keeper of the Doorstep',
      rank: 10,
      temper: 'Moves the doormat whenever you turn away, so nobody can find the door by feel.',
      leaves: 'You found the door without hunting. It has nothing left to move.',
    },
  },
  {
    level: 2,
    name: 'The Two Masts',
    skill: 'Add D and K, one for each middle finger.',
    arrive: 'Two tall masts stick out of a bank of loose thread. Each seems sure it is the other.',
    mended: 'Both masts stand straight, each with its own sail.',
    guardian: {
      name: 'Tallow',
      title: 'The Go-Between',
      rank: 9,
      temper: 'Squeezes in beside a key you know and pretends to be it.',
      leaves: 'You can tell old keys from new ones. Tallow goes off in a huff.',
    },
  },
  {
    level: 3,
    name: 'Ringmere',
    skill: 'Add S and L, for the two ring fingers.',
    arrive:
      'A round pond hangs in the air with no land around it. Ripples go out and never come back.',
    mended: 'The banks return, then the reeds, then one very surprised duck.',
    guardian: {
      name: 'Burr',
      title: 'The Clinger',
      rank: 8,
      temper: 'Clings to the ring fingers, which never liked going anywhere alone.',
      leaves: 'The ring fingers walked off on their own. Burr did not plan for that.',
    },
  },
  {
    level: 4,
    name: 'Thimble Cay',
    skill: 'Add A and ; for the little fingers. That makes all nine keys.',
    arrive: 'The smallest isle, right out at the edge. One house, one tree, a very small door.',
    mended: 'The door opens. The woman inside has made tea, and a point of it.',
    guardian: {
      name: 'Pinch',
      title: 'Lurker at the Far Edge',
      rank: 7,
      temper: 'Sits at the far edge of each hand and counts on you not bothering to reach it.',
      leaves: 'You bothered. Pinch had no other plan.',
    },
  },
  {
    level: 5,
    name: 'Buttontin',
    skill: 'Type any of the nine keys, in any order.',
    arrive:
      'Someone has tipped a whole tin of buttons across the sky. Roofs, wells and chairs drift about in no order at all.',
    mended:
      'Everything lands somewhere sensible. A chair ends up on a roof, but that was always there.',
    guardian: {
      name: 'Ragbag',
      title: 'Tipper of Tins',
      rank: 6,
      temper: 'Muddles the keys into any order, then waits to watch you hunt.',
      leaves: 'Nothing left to hunt for. Ragbag packs up its tin.',
    },
  },
  {
    level: 6,
    name: 'Mitten Holm',
    skill: 'Move smoothly from any finger to any other on one hand.',
    arrive:
      'The isle is split down the middle. Each half gets on with its day and pretends the other is not there.',
    mended: 'A stitched seam joins the halves. They still argue, but now across a table.',
    guardian: {
      name: 'Lopside',
      title: 'The One-Sided',
      rank: 5,
      temper: 'Gnaws one side of the cloth at a time, never the side you were ready for.',
      leaves: 'Both sides hold. Lopside has nothing to lean on.',
    },
  },
  {
    level: 7,
    name: 'Twinsby',
    skill: 'Sort out the keys you mix up most.',
    arrive:
      'Every house here has a twin, and the post goes to the wrong one. Two bakers are each wearing the other hat.',
    mended: 'The post arrives where it was sent. One baker is quietly disappointed.',
    guardian: {
      name: 'Vell',
      title: 'The Swapper',
      rank: 4,
      temper: 'Swaps things that look alike: salt for sugar, left for right, D for K.',
      leaves: 'You told its twins apart, both ways round. It takes this personally.',
    },
  },
  {
    level: 8,
    name: 'Lantern Head',
    skill: 'Keep your eyes on the screen and catch a slip early.',
    arrive:
      'A lighthouse stands here with its lamp pointing at the floor. The keeper says she was only checking something.',
    mended: 'The lamp looks out again. Ships that were never lost stop by to say thank you.',
    guardian: {
      name: 'Sidelong',
      title: 'The One Nobody Watches',
      rank: 3,
      temper: 'Lives where nobody is looking, and makes its little holes there without a sound.',
      leaves: 'You catch your slips as they happen. It has nowhere left to hide.',
    },
  },
  {
    level: 9,
    name: 'Longwarp',
    skill: 'Type longer lines at a gentle, even pace.',
    arrive:
      'A long thin isle, like a scarf somebody gave up on. The near end is neat and the far end wanders.',
    mended: 'The scarf is finished, and the last row is as tidy as the first.',
    guardian: {
      name: 'Dwindle',
      title: 'Mistress of the Second Half',
      rank: 2,
      temper: 'Never hurries. Waits for the second half, when the lines start to sag.',
      leaves: 'Your last lines stand as straight as your first. Dwindle yawns and goes.',
    },
  },
  {
    level: 10,
    name: 'Morrow',
    skill: 'Show all nine keys cold, with no help, after a rest.',
    arrive:
      'The last isle only comes out after a rest. It is quiet, a bit chilly, and it does not do hints.',
    mended: 'Morning arrives on all ten isles at once. The edge of the sky holds.',
    guardian: {
      name: 'Hush',
      title: 'First of the Moths',
      rank: 1,
      temper: 'Wakes on a cold morning and asks for everything you know, with no help.',
      leaves: 'It hears the whole row through. Then it gives back the first name it ever kept.',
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
