/**
 * Every charm as data. A charm only ever adds: it never fires on a missed or helped letter,
 * never rewards speed or waiting, and never makes a miss worth making. A "clean" letter is one
 * typed from memory at the first try, and a clean group has only clean letters.
 */
import { KEYS, MIRROR } from '../core/layout.ts';
import type { Hand, Key } from '../core/types.ts';
import type { Charm, CharmId, HookContext, HookEffect } from './types.ts';

const handOf = (key: Key | undefined): Hand | undefined => (key ? KEYS[key]?.hand : undefined);

/** Gives `effect` whenever `test` passes. */
const when =
  (test: (ctx: HookContext) => boolean, effect: HookEffect) =>
  (ctx: HookContext): HookEffect | null =>
    test(ctx) ? { ...effect } : null;

const oneOf = (keys: string) => (ctx: HookContext) =>
  ctx.key !== undefined && keys.includes(ctx.key);
const groupSize = (ctx: HookContext) => ctx.group?.text.length ?? 0;
/** A group typed all on one hand. */
const oneHanded = (ctx: HookContext) =>
  ctx.cleanKeys?.length === groupSize(ctx) &&
  ['left', 'right'].some((hand) => ctx.cleanKeys?.every((k) => handOf(k) === (hand as Hand)));

/** The keys a charm is about that haven't been taught yet. Space is there from the start. */
export const unlearned = (charm: Charm, taught: readonly Key[]): Key[] =>
  (charm.needs ?? []).filter((k) => k !== ' ' && !taught.includes(k));

export const CHARMS: readonly Charm[] = [
  // ------------------------------------------------------------ known from the start
  {
    id: 'pin-points',
    name: 'Pin points',
    rarity: 'common',
    text: 'Each clean F or J gives 6 more Thread.',
    short: 'F and J +6',
    adds: 'thread',
    flavor: 'Two bumps in the dark. A weaver finds them first.',
    needs: ['f', 'j'],
    cost: 0,
    hook: 'letter',
    apply: when(oneOf('fj'), { thread: 6 }),
  },
  {
    id: 'common-thread',
    name: 'Common thread',
    rarity: 'common',
    text: 'Each clean space gives 6 more Thread.',
    short: 'space +6',
    adds: 'thread',
    flavor: 'The long green in Homerow holds the eight houses together.',
    needs: [' '],
    cost: 0,
    hook: 'letter',
    apply: when(oneOf(' '), { thread: 6 }),
  },
  {
    id: 'first-stitch',
    name: 'First stitch',
    rarity: 'common',
    text: 'A clean first letter of a word gives 5 more Thread.',
    short: 'first letter +5',
    adds: 'thread',
    flavor: 'Begin well and the rest has somewhere to hang.',
    cost: 0,
    hook: 'letter',
    apply: when((c) => c.posInGroup === 0, { thread: 5 }),
  },
  {
    id: 'short-hems',
    name: 'Short hems',
    rarity: 'common',
    text: 'A clean word of 3 letters or fewer gives 10 more Thread.',
    short: 'short word +10',
    adds: 'thread',
    flavor: 'Small stitches, close together, last the longest.',
    cost: 0,
    hook: 'group',
    apply: when((c) => groupSize(c) <= 3, { thread: 10 }),
  },
  {
    id: 'long-yarn',
    name: 'Long yarn',
    rarity: 'fine',
    text: 'A clean word of 4 letters or more gives 4 more Tension.',
    short: 'long word +4 Tension',
    adds: 'tension',
    flavor: 'Bobbin says: one long pull beats two tugs.',
    cost: 0,
    hook: 'group',
    apply: when((c) => groupSize(c) >= 4, { tension: 4 }),
  },
  {
    id: 'whole-cloth',
    name: 'Whole cloth',
    rarity: 'fine',
    text: "Get more than half a line's words clean and it weaves twice as much.",
    short: 'most words clean ×2',
    adds: 'times',
    flavor: 'Cloth with few holes keeps out the most sky-cold.',
    cost: 0,
    hook: 'line',
    apply: when((c) => (c.cleanGroups ?? 0) * 2 > (c.groupsInLine ?? 0), { times: 2 }),
  },
  {
    id: 'hand-in-hand',
    name: 'Hand in hand',
    rarity: 'common',
    text: 'A clean letter after a different key on the same hand gives 5 more Thread.',
    short: 'same hand +5',
    adds: 'thread',
    flavor: 'Neighbours pass the yarn without looking.',
    needs: ['d', 'k'],
    cost: 0,
    hook: 'letter',
    apply: when(
      (c) =>
        c.key !== c.prevKey && handOf(c.key) !== 'thumb' && handOf(c.key) === handOf(c.prevKey),
      { thread: 5 },
    ),
  },
  {
    id: 'west-wind',
    name: 'Side wind',
    rarity: 'fine',
    text: 'A clean word typed all with one hand gives 2 more Tension.',
    short: 'one hand word +2 Tension',
    adds: 'tension',
    flavor: 'It fills one sail, then the other.',
    needs: ['d'],
    cost: 0,
    hook: 'group',
    apply: when(oneHanded, { tension: 2 }),
  },

  // ------------------------------------------------------------ unlocked with dust
  {
    id: 'practice-patch',
    name: 'Practice patch',
    rarity: 'fine',
    text: 'Each clean press of your weakest key gives 10 more Thread.',
    short: 'weak key +10',
    adds: 'thread',
    flavor: 'Patch the thin place and the whole sail holds.',
    weakest: true,
    cost: 105,
    hook: 'letter',
    apply: when((c) => c.key === c.weakestKey, { thread: 10 }),
  },
  {
    id: 'small-hands',
    name: 'Small hands',
    rarity: 'rare',
    text: 'Each clean A or semicolon gives 5 more Thread.',
    short: 'A and ; +5',
    adds: 'thread',
    flavor: 'The littlest crew get into the tightest corners.',
    needs: ['a', ';'],
    cost: 275,
    hook: 'letter',
    apply: when(oneOf('a;'), { thread: 5 }),
  },
  {
    id: 'stubborn-strand',
    name: 'Stubborn strand',
    rarity: 'rare',
    text: 'A clean word with your weakest key in it gives 2 more Tension.',
    short: 'weak key word +2 Tension',
    adds: 'tension',
    flavor: 'The one that fights you makes the strongest rope.',
    weakest: true,
    cost: 305,
    hook: 'group',
    apply: when((c) => c.cleanKeys?.some((k) => k === c.weakestKey) === true, { tension: 2 }),
  },
  {
    id: 'mirror-loom',
    name: 'The mirror loom',
    rarity: 'storied',
    text: 'A clean mirror move, like F then J, gives 15 more Thread.',
    short: 'mirror +15',
    adds: 'thread',
    flavor: 'The First Weavers sat in pairs, face to face.',
    needs: ['f', 'j'],
    cost: 420,
    hook: 'letter',
    apply: when(
      (c) => c.key !== undefined && MIRROR[c.key] !== undefined && MIRROR[c.key] === c.prevKey,
      { thread: 15 },
    ),
  },
  {
    id: 'weavers-knot',
    name: "The First Weaver's knot",
    rarity: 'storied',
    text: 'Each clean word adds a quarter of your Tension to your Thread.',
    short: 'clean word + quarter Tension',
    adds: 'thread',
    flavor: 'Every knot she tied made the next one stronger.',
    cost: 480,
    hook: 'group',
    apply: (c) => ({ thread: Math.ceil(c.state.tension / 4) }),
  },
  {
    id: 'selvage',
    name: 'The Selvage',
    rarity: 'storied',
    text: 'Every other clean space in a line, from the first, gives 1 more Tension.',
    short: 'every other space +1 Tension',
    adds: 'tension',
    flavor: 'The edge of the cloth keeps all the rest from coming undone.',
    needs: [' '],
    cost: 535,
    hook: 'letter',
    apply: when((c) => c.key === ' ' && (c.cleanSpaces ?? 0) % 2 === 1, { tension: 1 }),
  },
  {
    id: 'unbroken-bolt',
    name: 'The unbroken bolt',
    rarity: 'storied',
    text: '3 clean words in a row make that line weave twice as much.',
    short: '3 clean words in a row ×2',
    adds: 'times',
    flavor: 'One long bolt of sky without a single hole.',
    cost: 610,
    hook: 'line',
    apply: when((c) => (c.longestRun ?? 0) >= 3, { times: 2 }),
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
  'dust-pan': 145,
  'moth-feast': 360,
  'ring-bound': 175,
  'east-wind': 260,
  'fresh-morning': 335,
};

/** Charms once sold that everyone now has: their price goes back too, once. */
export const NOW_FREE: Readonly<Record<CharmId, number>> = {
  'hand-in-hand': 205,
  'west-wind': 230,
};
