/**
 * What dust buys: charms for the draft, buildings for Homerow and dye for the shuttle.
 * Every purchase function returns the same save when the purchase isn't allowed.
 */
import { CHARMS, STARTER_CHARMS } from './charms.ts';
import { counted, sum } from './pull.ts';
import type { ByHeld, CharmId, Finish, GameSave, Haul, TownPiece, Voyage } from './types.ts';

export const TOWN: readonly TownPiece[] = [
  {
    id: 'lamp',
    name: 'Common lamp',
    cost: 55,
    text: 'A tall lamp for the long green.',
    lore: 'Bobbin insists it was always there. It was not.',
  },
  {
    id: 'well',
    name: 'Rain well',
    cost: 90,
    text: 'A round stone well with a slate roof.',
    lore: 'Rain up here falls through twice if you let it.',
  },
  {
    id: 'dye-vats',
    name: 'Dye vats',
    cost: 175,
    text: 'Three fat vats of woad, weld and madder.',
    lore: 'The dyer has blue hands and says this is normal.',
  },
  {
    id: 'spinning-house',
    name: 'Spinning house',
    cost: 275,
    text: 'Once each crossing, you can deal the charms again.',
    lore: 'Two sisters spin here. If you frown, they spin another.',
    perk: 'reroll',
  },
  {
    id: 'mulberries',
    name: 'Mulberry row',
    cost: 230,
    text: 'Young trees along the edge of the common.',
    lore: 'Planted on the selvage, where roots hold the cloth tight.',
  },
  {
    id: 'sieve-shed',
    name: 'Sieve shed',
    cost: 350,
    text: 'Moths leave a tenth more dust.',
    lore: 'Old Tansy sifts the deck sweepings and never wastes a speck.',
    perk: 'dustTenth',
  },
  {
    id: 'bell',
    name: 'Landing bell',
    cost: 390,
    text: 'A brass bell by the dock.',
    lore: 'It rings when an isle comes home, and the whole town looks up.',
    afterLevel: 3,
  },
  {
    id: 'bow-window',
    name: "Charmwright's window",
    cost: 565,
    text: 'Choose from four charms instead of three.',
    lore: 'With more light, she can show you more of her work.',
    perk: 'fourthCharm',
    afterLevel: 2,
  },
  {
    id: 'loom-school',
    name: 'Little loom school',
    cost: 550,
    text: 'A schoolroom with eight small looms.',
    lore: 'The children start on the middle row. Everyone does.',
    afterLevel: 5,
  },
  {
    id: 'selvage-light',
    name: 'Selvage light',
    cost: 695,
    text: 'A lighthouse at the very edge of the cloth.',
    lore: 'So the next new hand can find the way home.',
    afterLevel: 7,
  },
  {
    id: 'great-loom',
    name: 'The old loom frame',
    cost: 900,
    text: 'Raise what is left of a First Weaver loom.',
    lore: 'It is missing most of itself. It still hums when you type.',
    afterLevel: 10,
  },
];

export const FINISHES: readonly Finish[] = [
  // Sails
  {
    id: 'sail-linen',
    slot: 'sail',
    name: 'Washday linen',
    rarity: 'common',
    cost: 0,
    text: 'Plain, pale and patched with care.',
    colors: [0xefe6d2, 0xd8ccb0],
  },
  {
    id: 'sail-weld',
    slot: 'sail',
    name: 'Buttered weld',
    rarity: 'common',
    cost: 80,
    text: 'Warm yellow, like toast by a window.',
    colors: [0xe6b549, 0xefe6d2],
  },
  {
    id: 'sail-madder',
    slot: 'sail',
    name: 'Fox at dusk',
    rarity: 'fine',
    cost: 190,
    text: 'Two reds from the madder root.',
    colors: [0xc2492f, 0x8f3526],
  },
  {
    id: 'sail-woad',
    slot: 'sail',
    name: 'Deep puddle',
    rarity: 'rare',
    cost: 375,
    text: 'Woad blue, dipped five times.',
    colors: [0x3d6a8f, 0x25435f, 0xefe6d2],
  },
  {
    id: 'sail-patchwork',
    slot: 'sail',
    name: "Granny's quarrel",
    rarity: 'storied',
    cost: 680,
    text: 'Every dye at once. No one could agree.',
    colors: [0xc2492f, 0xe6b549, 0x5a9c86, 0x3d6a8f],
    afterLevel: 5,
  },
  // Hulls
  {
    id: 'hull-walnut',
    slot: 'hull',
    name: 'Honest walnut',
    rarity: 'common',
    cost: 0,
    text: 'Dark wood, well rubbed.',
    colors: [0x2a2320, 0x5a4636],
  },
  {
    id: 'hull-oak',
    slot: 'hull',
    name: 'Biscuit oak',
    rarity: 'common',
    cost: 105,
    text: 'Light oak with a honey shine.',
    colors: [0x9c7446, 0x6e4f2f],
  },
  {
    id: 'hull-verdigris',
    slot: 'hull',
    name: "Kettle's revenge",
    rarity: 'fine',
    cost: 245,
    text: 'Old copper gone green.',
    colors: [0x5a9c86, 0x2f5d50],
  },
  {
    id: 'hull-cutch',
    slot: 'hull',
    name: 'Conker shine',
    rarity: 'rare',
    cost: 450,
    text: 'Red brown from cutch bark.',
    colors: [0x7d3f28, 0x4a2418, 0xe6b549],
  },
  {
    id: 'hull-night',
    slot: 'hull',
    name: 'Midnight plum',
    rarity: 'storied',
    cost: 695,
    text: 'Indigo over madder, with brass trim.',
    colors: [0x3b2a4f, 0x141c33, 0xe6b549],
    afterLevel: 7,
  },
  // Threads
  {
    id: 'thread-linen',
    slot: 'thread',
    name: 'Bare thread',
    rarity: 'common',
    cost: 0,
    text: 'The colour it came in.',
    colors: [0xefe6d2],
  },
  {
    id: 'thread-verdigris',
    slot: 'thread',
    name: 'Pond skater',
    rarity: 'common',
    cost: 70,
    text: 'A cool green that glides.',
    colors: [0x5a9c86, 0x8cc4b0],
  },
  {
    id: 'thread-madder',
    slot: 'thread',
    name: 'Jam spill',
    rarity: 'fine',
    cost: 205,
    text: 'Red through rose.',
    colors: [0xc2492f, 0xe28a70],
  },
  {
    id: 'thread-weld',
    slot: 'thread',
    name: "Bobbin's brass",
    rarity: 'rare',
    cost: 405,
    text: 'Gold that catches the light. Bobbin approves.',
    colors: [0xe6b549, 0xf6dc8f],
  },
  {
    id: 'thread-dawn',
    slot: 'thread',
    name: 'First morning',
    rarity: 'storied',
    cost: 785,
    text: 'The sky as the First Weavers left it.',
    colors: [0x3d6a8f, 0x5a9c86, 0xe6b549, 0xc2492f, 0xefe6d2],
    afterLevel: 9,
  },
];

/** A visit with no charms yet. */
export const freshVoyage = (sitting: number): Voyage => ({
  sitting,
  charms: [],
  picked: null,
  last: null,
});

/** The voyage as it stands in `sitting`: a new sitting starts a fresh one. */
export const voyageIn = (save: GameSave, sitting: number): Voyage =>
  save.voyage?.sitting === sitting ? save.voyage : freshVoyage(sitting);

const free = FINISHES.filter((f) => f.cost === 0).map((f) => f.id);

export function newGameSave(): GameSave {
  return {
    dust: 0,
    charmsKnown: [...STARTER_CHARMS],
    town: [],
    finishes: [...free],
    worn: { sail: 'sail-linen', hull: 'hull-walnut', thread: 'thread-linen' },
    voyage: freshVoyage(0),
    bestLine: 0,
    crossings: 0,
    pages: [],
    read: [],
    tips: [],
  };
}

export function owns(save: GameSave, id: string): boolean {
  return save.charmsKnown.includes(id) || save.town.includes(id) || save.finishes.includes(id);
}

const forSale = (id: string): { cost: number; afterLevel?: number } | undefined =>
  CHARMS.find((c) => c.id === id) ??
  TOWN.find((t) => t.id === id) ??
  FINISHES.find((f) => f.id === id);

/** `passed` is the list of levels the learner has passed: some things wait for one. */
export function canBuy(save: GameSave, id: string, passed: readonly number[] = []): boolean {
  const item = forSale(id);
  if (!item || owns(save, id) || save.dust < item.cost) return false;
  return item.afterLevel === undefined || passed.includes(item.afterLevel);
}

function buy(
  save: GameSave,
  catalog: readonly { id: string; cost: number }[],
  list: 'charmsKnown' | 'town' | 'finishes',
  id: CharmId,
  passed: readonly number[],
): GameSave {
  const item = catalog.find((i) => i.id === id);
  if (!item || !canBuy(save, id, passed)) return save;
  return { ...save, dust: save.dust - item.cost, [list]: [...save[list], id] };
}

export const buyCharm = (save: GameSave, id: CharmId): GameSave =>
  buy(save, CHARMS, 'charmsKnown', id, []);

export const buyTown = (save: GameSave, id: string, passed: readonly number[]): GameSave =>
  buy(save, TOWN, 'town', id, passed);

export const buyFinish = (save: GameSave, id: string, passed: readonly number[]): GameSave =>
  buy(save, FINISHES, 'finishes', id, passed);

/** Puts on a finish the player owns. */
export function wear(save: GameSave, id: string): GameSave {
  const finish = FINISHES.find((f) => f.id === id);
  if (!finish || !save.finishes.includes(id) || save.worn[finish.slot] === id) return save;
  return { ...save, worn: { ...save.worn, [finish.slot]: id } };
}

/** A number for each isle out of a stored save, leaving out what doesn't read. */
export function readByIsle(stored: unknown): Record<number, number> {
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) return {};
  return Object.fromEntries(
    Object.entries(stored).filter(
      ([isle, weave]) => Number.isInteger(Number(isle)) && Number.isFinite(weave) && weave > 0,
    ),
  );
}

/** The same, for each number of charms held on each isle. */
export function readByHeld(stored: unknown): ByHeld {
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) return {};
  return Object.fromEntries(
    Object.entries(stored)
      .map(([isle, held]) => [isle, readByIsle(held)] as const)
      .filter(([isle, held]) => Number.isInteger(Number(isle)) && Object.keys(held).length > 0),
  );
}

/** The number held for this isle, or for the last one before it that has one. 0 = none. */
export function latestFor(byIsle: Record<number, number> | undefined, level: number): number {
  for (let isle = level; isle > 0; isle--) {
    const found = byIsle?.[isle];
    if (found) return found;
  }
  return 0;
}

/** Adds what a finished crossing brought home. */
export function bankCrossing(
  save: GameSave,
  result: Pick<Haul, 'dust' | 'weave' | 'bestLine'> &
    Partial<
      Pick<
        Haul,
        'level' | 'opening' | 'rate' | 'heldBest' | 'held' | 'topLine' | 'lines' | 'counting'
      >
    >,
): GameSave {
  const { level, opening, rate, heldBest = {}, held = 0, lines = [], counting = 0 } = result;
  /** A crossing that ran its course has at least as many lines as count. */
  const whole = counting > 0 && lines.length >= counting;
  const most = (byIsle: Record<number, number> | undefined, isle: number, value: number) => ({
    ...byIsle,
    [isle]: Math.max(byIsle?.[isle] ?? 0, value),
  });
  return {
    ...save,
    dust: save.dust + result.dust,
    bestLine: Math.max(save.bestLine, result.bestLine),
    topLine: Math.max(save.topLine ?? 0, result.topLine ?? result.bestLine),
    crossings: save.crossings + 1,
    ...(level === undefined
      ? {}
      : {
          isleLine: most(save.isleLine, level, result.bestLine),
          ...(whole
            ? {
                isleCross: {
                  ...save.isleCross,
                  [level]: most(save.isleCross?.[level], counting, sum(counted(lines, counting))),
                },
                isleTotal: most(save.isleTotal, level, sum(lines)),
              }
            : {}),
          isleHeld: {
            ...save.isleHeld,
            [level]: Object.entries(heldBest).reduce(
              (byHeld, [held, weave]) => most(byHeld, Number(held), weave),
              save.isleHeld?.[level] ?? {},
            ),
          },
          ...(rate
            ? {
                isleMarks: {
                  ...save.isleMarks,
                  [level]: most(save.isleMarks?.[level], held, rate),
                },
              }
            : {}),
        }),
    ...(opening?.length ? { lastOpening: opening } : {}),
  };
}
