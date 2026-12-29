/**
 * Every charm as data. A charm only ever adds: it never fires on a missed or helped letter,
 * never rewards speed or waiting, and never makes a miss worth making. A "clean" letter is one
 * typed from memory at the first try, and a clean group has only clean letters.
 */
import { KEYS, MIRROR } from '../core/layout.ts';
import type { Hand, Key } from '../core/types.ts';
import type { Charm, CharmId, HookContext, HookEffect } from './types.ts';

const handOf = (key: Key | undefined): Hand | undefined => (key ? KEYS[key]?.hand : undefined);

/** Gives `effect` to a clean letter that passes `test`. */
const when =
  (test: (ctx: HookContext) => boolean, effect: HookEffect) =>
  (ctx: HookContext): HookEffect | null =>
    test(ctx) ? { ...effect } : null;

const oneOf = (keys: string) => (ctx: HookContext) =>
  ctx.key !== undefined && keys.includes(ctx.key);
const groupSize = (ctx: HookContext) => ctx.group?.text.length ?? 0;
const handGroup = (hand: Hand) => (ctx: HookContext) =>
  ctx.cleanKeys?.length === groupSize(ctx) && ctx.cleanKeys.every((k) => handOf(k) === hand);

/** The keys a charm is about that haven't been taught yet. Space is there from the start. */
export const unlearned = (charm: Charm, taught: readonly Key[]): Key[] =>
  (charm.needs ?? []).filter((k) => k !== ' ' && !taught.includes(k));

export const CHARMS: readonly Charm[] = [
  // ------------------------------------------------------------ known from the start
  {
    id: 'pin-points',
    name: 'Pin points',
    rarity: 'common',
    text: 'Each clean F or J gives 2 more Thread.',
    short: 'F J +2',
    adds: 'thread',
    flavor: 'Two bumps in the dark. A weaver finds them first.',
    needs: ['f', 'j'],
    cost: 0,
    hook: 'letter',
    apply: when(oneOf('fj'), { thread: 2 }),
  },
  {
    id: 'common-thread',
    name: 'Common thread',
    rarity: 'common',
    text: 'Each clean space gives 2 more Thread.',
    short: 'space +2',
    adds: 'thread',
    flavor: 'The long green in Homerow holds the eight houses together.',
    needs: [' '],
    cost: 0,
    hook: 'letter',
    apply: when(oneOf(' '), { thread: 2 }),
  },
  {
    id: 'first-stitch',
    name: 'First stitch',
    rarity: 'common',
    text: 'A clean first letter of a word gives 2 more Thread.',
    short: 'first letter +2',
    adds: 'thread',
    flavor: 'Begin well and the rest has somewhere to hang.',
    cost: 0,
    hook: 'letter',
    apply: when((c) => c.posInGroup === 0, { thread: 2 }),
  },
  {
    id: 'short-hems',
    name: 'Short hems',
    rarity: 'common',
    text: 'Each clean word of 3 letters or fewer gives 3 more Thread.',
    short: 'short word +3',
    adds: 'thread',
    flavor: 'Small stitches, close together, last the longest.',
    cost: 0,
    hook: 'group',
    apply: when((c) => groupSize(c) <= 3, { thread: 3 }),
  },
  {
    id: 'long-yarn',
    name: 'Long yarn',
    rarity: 'fine',
    text: 'Each clean word of 3 letters or more gives 1 more Tension.',
    short: 'long word +1 Tension',
    adds: 'tension',
    flavor: 'Bobbin says: one long pull beats two tugs.',
    cost: 0,
    hook: 'group',
    apply: when((c) => groupSize(c) >= 3, { tension: 1 }),
  },
  {
    id: 'whole-cloth',
    name: 'Whole cloth',
    rarity: 'fine',
    text: "Get more than half a line's words clean and it weaves 1.5 times as much.",
    short: 'most words clean ×1.5',
    adds: 'times',
    flavor: 'Cloth with few holes keeps out the most sky-cold.',
    cost: 0,
    hook: 'line',
    apply: when((c) => (c.cleanGroups ?? 0) * 2 > (c.groupsInLine ?? 0), { times: 1.5 }),
  },
  {
    id: 'menders-knot',
    name: "Mender's knot",
    rarity: 'common',
    text: 'Slip once in a word, fix it in 1 or 2 presses, and it still adds Tension.',
    short: 'fixed slip +1 Tension',
    adds: 'tension',
    flavor: 'Everyone drops a stitch. Menders just notice.',
    cost: 0,
    hook: 'mend',
    apply: () => ({ tension: 1 }),
  },
  {
    id: 'sweet-wool',
    name: 'Sweet wool',
    rarity: 'common',
    text: 'Moths carry half as much dust again.',
    short: 'moth dust +50%',
    adds: 'dust',
    flavor: 'They can smell it from three isles away.',
    cost: 0,
    hook: 'spawn',
    apply: () => ({ swarm: 0.5 }),
  },

  // ------------------------------------------------------------ unlocked with dust
  {
    id: 'dust-pan',
    name: 'Brass dust pan',
    rarity: 'common',
    text: 'Moths leave a quarter more dust.',
    short: 'moth dust +25%',
    adds: 'dust',
    flavor: 'Nothing that shines should go overboard.',
    cost: 145,
    hook: 'dust',
    apply: () => ({ dustTimes: 1.25 }),
  },
  {
    id: 'practice-patch',
    name: 'Practice patch',
    rarity: 'fine',
    text: 'Each clean press of your weakest key gives 5 more Thread.',
    short: 'weak key +5',
    adds: 'thread',
    flavor: 'Patch the thin place and the whole sail holds.',
    weakest: true,
    cost: 105,
    hook: 'letter',
    apply: when((c) => c.key === c.weakestKey, { thread: 5 }),
  },
  {
    id: 'ring-bound',
    name: 'Ring-bound',
    rarity: 'fine',
    text: 'Each clean S or L gives 3 more Thread.',
    short: 'S L +3',
    adds: 'thread',
    flavor: 'The shy ones, in their brass rings, pulling together.',
    needs: ['s', 'l'],
    cost: 175,
    hook: 'letter',
    apply: when(oneOf('sl'), { thread: 3 }),
  },
  {
    id: 'hand-in-hand',
    name: 'Hand in hand',
    rarity: 'fine',
    text: 'A clean letter after a different key on the same hand gives 2 more Thread.',
    short: 'same hand +2',
    adds: 'thread',
    flavor: 'Neighbours pass the yarn without looking.',
    needs: ['d', 'k'],
    cost: 205,
    hook: 'letter',
    apply: when(
      (c) =>
        c.key !== c.prevKey && handOf(c.key) !== 'thumb' && handOf(c.key) === handOf(c.prevKey),
      { thread: 2 },
    ),
  },
  {
    id: 'west-wind',
    name: 'West wind',
    rarity: 'fine',
    text: 'A clean word typed all with your left hand gives 4 more Tension.',
    short: 'left hand word +4 Tension',
    adds: 'tension',
    flavor: 'It fills the port sail first.',
    needs: ['d'],
    cost: 230,
    hook: 'group',
    apply: when(handGroup('left'), { tension: 4 }),
  },
  {
    id: 'east-wind',
    name: 'East wind',
    rarity: 'fine',
    text: 'A clean word typed all with your right hand gives 4 more Tension.',
    short: 'right hand word +4 Tension',
    adds: 'tension',
    flavor: 'Dry, steady, and it smells of rope.',
    needs: ['k'],
    cost: 260,
    hook: 'group',
    apply: when(handGroup('right'), { tension: 4 }),
  },
  {
    id: 'small-hands',
    name: 'Small hands',
    rarity: 'rare',
    text: 'Each clean A or semicolon gives 3 more Thread.',
    short: 'A ; +3',
    adds: 'thread',
    flavor: 'The littlest crew get into the tightest corners.',
    needs: ['a', ';'],
    cost: 275,
    hook: 'letter',
    apply: when(oneOf('a;'), { thread: 3 }),
  },
  {
    id: 'stubborn-strand',
    name: 'Stubborn strand',
    rarity: 'rare',
    text: 'A clean word with your weakest key in it gives 3 more Tension.',
    short: 'weak key word +3 Tension',
    adds: 'tension',
    flavor: 'The one that fights you makes the strongest rope.',
    weakest: true,
    cost: 305,
    hook: 'group',
    apply: when((c) => c.cleanKeys?.some((k) => k === c.weakestKey) === true, { tension: 3 }),
  },
  {
    id: 'fresh-morning',
    name: 'Fresh morning',
    rarity: 'rare',
    text: "If a line's first word is clean, the line weaves twice as much.",
    short: 'clean first word ×2',
    adds: 'times',
    flavor: 'Homerow folk say the first stitch sets the day.',
    cost: 335,
    hook: 'line',
    apply: when((c) => c.firstGroupClean === true, { times: 2 }),
  },
  {
    id: 'moth-feast',
    name: 'Lantern oil',
    rarity: 'rare',
    text: 'Each clean word in a line makes its moths leave a tenth more dust.',
    short: 'clean words, more dust',
    adds: 'dust',
    flavor: 'Moths crowd to a clean light.',
    cost: 360,
    hook: 'dust',
    apply: (c) => (c.cleanGroups ? { dustTimes: 1 + c.cleanGroups / 10 } : null),
  },

  // ------------------------------------------------------------ storied
  {
    id: 'mirror-loom',
    name: 'The mirror loom',
    rarity: 'storied',
    text: 'A clean mirror move, like F then J, gives 5 Thread for each Tension.',
    short: 'mirror +5 per Tension',
    adds: 'thread',
    flavor: 'The First Weavers sat in pairs, face to face.',
    needs: ['f', 'j'],
    cost: 420,
    hook: 'letter',
    apply: (c) =>
      c.key !== undefined && MIRROR[c.key] !== undefined && MIRROR[c.key] === c.prevKey
        ? { thread: 5 * c.state.tension }
        : null,
  },
  {
    id: 'weavers-knot',
    name: "The First Weaver's knot",
    rarity: 'storied',
    text: 'Each clean word adds your Tension, and 2 more, to your Thread.',
    short: 'clean word +Tension +2',
    adds: 'thread',
    flavor: 'Every knot she tied made the next one stronger.',
    cost: 480,
    hook: 'group',
    apply: (c) => ({ thread: c.state.tension + 2 }),
  },
  {
    id: 'selvage',
    name: 'The Selvage',
    rarity: 'storied',
    text: 'Each clean space gives 1 more Tension.',
    short: 'space +1 Tension',
    adds: 'tension',
    flavor: 'The edge of the cloth keeps all the rest from coming undone.',
    needs: [' '],
    cost: 535,
    hook: 'letter',
    apply: when(oneOf(' '), { tension: 1 }),
  },
  {
    id: 'unbroken-bolt',
    name: 'The unbroken bolt',
    rarity: 'storied',
    text: '3 clean words in a row make that line weave 3 times as much.',
    short: '3 clean words in a row ×3',
    adds: 'times',
    flavor: 'One long bolt of sky without a single hole.',
    cost: 610,
    hook: 'line',
    apply: when((c) => (c.longestRun ?? 0) >= 3, { times: 3 }),
  },
];

const BY_ID = new Map(CHARMS.map((c) => [c.id, c]));

export function charmById(id: CharmId): Charm | undefined {
  return BY_ID.get(id);
}

export const STARTER_CHARMS: readonly CharmId[] = CHARMS.filter((c) => c.cost === 0).map(
  (c) => c.id,
);

/** Charms once sold and since withdrawn, with the price, so that a buyer gets the dust back. */
export const RETIRED: Readonly<Record<CharmId, number>> = {
  'neat-ends': 50,
  'left-shuttle': 90,
  'right-shuttle': 80,
};
