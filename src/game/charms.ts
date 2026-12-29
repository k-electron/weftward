/**
 * Every charm as data. A charm only ever adds: it never fires on a missed or helped letter,
 * never rewards speed or waiting, and never makes a miss worth making. A "clean" letter is one
 * typed from memory at the first try, and a clean group has only clean letters.
 *
 * A charm isn't offered where it would hardly ever pay, or nearly always: `needs` also holds back
 * the single-key charms while F and J are the only letters, and `notOn` names isle goals (see
 * `game/crossing.ts`: it gives way when the pick would be short).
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
    text: 'Each clean F or J gives 5 more Thread.',
    short: 'F and J +5',
    pays: 'Pays on lines with F or J.',
    adds: 'thread',
    flavor: 'Two bumps in the dark. A weaver finds them first.',
    needs: ['f', 'j', 'd'],
    cost: 0,
    hook: 'letter',
    apply: when(oneOf('fj'), { thread: 5 }),
  },
  {
    id: 'common-thread',
    name: 'Common thread',
    rarity: 'common',
    text: 'Each clean space gives 4 more Thread.',
    short: 'space +4',
    pays: 'Pays at each space.',
    adds: 'thread',
    flavor: 'The long green in Homerow holds the eight houses together.',
    needs: [' '],
    cost: 0,
    hook: 'letter',
    apply: when(oneOf(' '), { thread: 4 }),
  },
  {
    id: 'long-yarn',
    name: 'Long yarn',
    rarity: 'fine',
    text: 'A clean word of 4 letters or more gives 2 more Tension.',
    short: 'long word +2 Tension',
    pays: 'Pays on longer words.',
    adds: 'tension',
    flavor: 'Bobbin says: one long pull beats two tugs.',
    cost: 0,
    hook: 'group',
    apply: when((c) => groupSize(c) >= 4, { tension: 2 }),
  },
  {
    id: 'whole-cloth',
    name: 'Whole cloth',
    rarity: 'fine',
    text: "Get more than half a line's words clean and it weaves twice as much.",
    short: 'most words clean ×2',
    pays: 'Pays on lines that are mostly clean.',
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
    text: 'A clean letter after a different key on the same hand gives 4 more Thread.',
    short: 'same hand +4',
    pays: 'Pays when one hand types twice running.',
    adds: 'thread',
    flavor: 'Neighbours pass the yarn without looking.',
    needs: ['d', 'k'],
    notOn: ['same hand'],
    cost: 0,
    hook: 'letter',
    apply: when(
      (c) =>
        c.key !== c.prevKey && handOf(c.key) !== 'thumb' && handOf(c.key) === handOf(c.prevKey),
      { thread: 4 },
    ),
  },
  {
    id: 'west-wind',
    name: 'Side wind',
    rarity: 'fine',
    text: 'A clean word typed all with one hand gives 2 more Tension.',
    short: 'one hand word +2 Tension',
    pays: 'Pays on words typed with one hand.',
    adds: 'tension',
    flavor: 'It fills one sail, then the other.',
    needs: ['d'],
    notOn: ['same hand', 'readable'],
    cost: 0,
    hook: 'group',
    apply: when(oneHanded, { tension: 2 }),
  },

  {
    id: 'weavers-knot',
    name: "The First Weaver's knot",
    rarity: 'fine',
    text: 'Each clean word adds a quarter of your Tension to your Thread.',
    short: 'clean word + quarter Tension',
    pays: 'Pays more the longer you go.',
    adds: 'thread',
    flavor: 'Every knot she tied made the next one stronger.',
    cost: 0,
    hook: 'group',
    apply: (c) => ({ thread: Math.ceil(c.state.tension / 4) }),
  },

  // ------------------------------------------------------------ unlocked with dust
  {
    id: 'practice-patch',
    name: 'Practice patch',
    rarity: 'fine',
    text: 'Each clean press of your weakest key gives 12 more Thread.',
    short: 'weak key +12',
    pays: 'Pays on your weakest key.',
    adds: 'thread',
    flavor: 'Patch the thin place and the whole sail holds.',
    weakest: true,
    needs: ['d'],
    cost: 105,
    hook: 'letter',
    apply: when((c) => c.key === c.weakestKey, { thread: 12 }),
  },
  {
    id: 'small-hands',
    name: 'Small hands',
    rarity: 'rare',
    text: 'Each clean A or semicolon gives 4 more Thread.',
    short: 'A and ; +4',
    pays: 'Pays on lines with A or ;.',
    adds: 'thread',
    flavor: 'The littlest crew get into the tightest corners.',
    needs: ['a', ';'],
    cost: 275,
    hook: 'letter',
    apply: when(oneOf('a;'), { thread: 4 }),
  },
  {
    id: 'stubborn-strand',
    name: 'Stubborn strand',
    rarity: 'rare',
    text: 'A clean word with your weakest key in it gives 3 more Tension.',
    short: 'weak key word +3 Tension',
    pays: 'Pays on words with your weakest key.',
    adds: 'tension',
    flavor: 'The one that fights you makes the strongest rope.',
    weakest: true,
    needs: ['d'],
    cost: 305,
    hook: 'group',
    apply: when((c) => c.cleanKeys?.some((k) => k === c.weakestKey) === true, { tension: 3 }),
  },
  {
    id: 'mirror-loom',
    name: 'The mirror loom',
    rarity: 'storied',
    text: 'A clean mirror move, like F then J, gives 15 more Thread.',
    short: 'mirror +15',
    pays: 'Pays on pairs like F then J.',
    adds: 'thread',
    flavor: 'The First Weavers sat in pairs, face to face.',
    needs: ['f', 'j', 'd'],
    notOn: ['same hand'],
    cost: 420,
    hook: 'letter',
    apply: when(
      (c) => c.key !== undefined && MIRROR[c.key] !== undefined && MIRROR[c.key] === c.prevKey,
      { thread: 15 },
    ),
  },
  {
    id: 'selvage',
    name: 'The Selvage',
    rarity: 'storied',
    text: 'Each of the first 4 clean spaces in a line gives 1 more Tension.',
    short: '4 spaces +1 Tension',
    pays: 'Pays at the start of a line.',
    adds: 'tension',
    flavor: 'The edge of the cloth keeps all the rest from coming undone.',
    needs: [' '],
    cost: 535,
    hook: 'letter',
    apply: when((c) => c.key === ' ' && (c.cleanSpaces ?? 0) <= 4, { tension: 1 }),
  },
  {
    id: 'unbroken-bolt',
    name: 'The unbroken bolt',
    rarity: 'storied',
    text: '4 clean words in a row make that line weave 3 times as much.',
    short: '4 clean words in a row ×3',
    pays: 'Pays after 4 clean words in a row.',
    adds: 'times',
    flavor: 'One long bolt of sky without a single hole.',
    cost: 610,
    hook: 'line',
    apply: when((c) => (c.longestRun ?? 0) >= 4, { times: 3 }),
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
