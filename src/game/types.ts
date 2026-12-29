/**
 * Contracts for the game wrapped around the teaching core.
 *
 * THE RULE: nothing here is ever read by src/core. Dust, charms, town and finishes change
 * spectacle, score and income. They never change text, help, thresholds or who moves on.
 */
import type {
  Key,
  LineGoal,
  LinePart,
  LineScore,
  PressReply,
  Requirement,
  RunSummary,
} from '../core/types.ts';

export type Rarity = 'common' | 'fine' | 'rare' | 'storied';

// ---------------------------------------------------------------- one run (a crossing)

/**
 * Each right letter adds Thread. Each group typed with no miss adds Tension.
 * At the end of a line: Weave = Thread x Tension. Thread starts again on the next line; Tension
 * carries through the whole run. A miss adds nothing and takes nothing away.
 */
export interface LoomState {
  thread: number;
  tension: number;
  /** How much of this line's Thread and Tension came from charms. */
  charmThread: number;
  charmTension: number;
  /** Weave from finished lines in this run. */
  weave: number;
  bestLine: number;
  line: number;
  charms: CharmId[];
}

export type CharmId = string;

export type LoomHook =
  | 'letter' // a clean letter was accepted
  | 'group' // a group ended with every letter clean
  | 'line'; // the line ended, before the pull

export interface HookContext {
  key?: Key;
  prevKey?: Key;
  /** 0-based position of the letter in its group, and the group's length. */
  posInGroup?: number;
  group?: LinePart;
  groupIndex?: number;
  groupsInLine?: number;
  /** Groups with every letter clean so far in this line, this one included. */
  cleanGroups?: number;
  /** The most such groups in a row so far in this line. */
  longestRun?: number;
  /** Clean spaces so far in this line, this one included. */
  cleanSpaces?: number;
  /** Letters of this group typed clean and without help. */
  cleanKeys?: readonly Key[];
  weakestKey?: Key | null;
  state: Readonly<LoomState>;
}

export interface HookEffect {
  thread?: number;
  tension?: number;
  /** Multiplies the line's weave. */
  times?: number;
}

/** What one held charm added to a line, all told: one beat of the sum at the pull. */
export interface PullStep {
  id: CharmId;
  thread: number;
  tension: number;
  times: number;
}

/**
 * One finished line, small enough to save: enough to weave it again with other charms. `marks` has
 * a letter for each character of `text`: c clean, h right with help, m missed, v a moved hand, and
 * C or H for one right at first and missed afterwards.
 */
export interface LineRecord {
  /** The line's groups, as the loom counted them: a phrase is one, spaces and all. */
  parts: LinePart[];
  marks: string;
  /** Tension as the line began. */
  tension: number;
}

export interface Charm {
  id: CharmId;
  name: string;
  rarity: Rarity;
  /** Exact rule in one short sentence. */
  text: string;
  /** The rule in a few characters, for the pill on the play screen. */
  short: string;
  /** When it pays, for a card with no sum to show. */
  pays: string;
  /** What it adds to. A draft offers cards that differ in this. */
  adds: 'thread' | 'tension' | 'times';
  /** One line of lore. */
  flavor: string;
  /** Keys that must be in play for the charm to be offered. */
  needs?: Key[];
  /** Only offered when the learner has a weakest key. */
  weakest?: boolean;
  /** Kept off an isle whose lines are built with one of these goals, if enough others remain. */
  notOn?: readonly LineGoal[];
  /** Only offered from this level on. */
  fromLevel?: number;
  /** Dust to unlock into the draft pool. 0 = known from the start. */
  cost: number;
  hook: LoomHook;
  apply(ctx: HookContext): HookEffect | null;
}

/** Things that happened, in order. The renderer, audio and HUD all listen to the same list. */
export type GameEvent =
  | { type: 'stitch'; key: Key; index: number; thread: number }
  | { type: 'miss'; index: number; expected: Key; hit: string }
  | { type: 'lost'; index: number }
  | { type: 'stepBack'; to: number }
  | { type: 'recovered'; index: number }
  | { type: 'group'; index: number; clean: boolean; tension: number }
  | { type: 'charm'; id: CharmId; effect: HookEffect }
  | {
      type: 'pull';
      thread: number;
      tension: number;
      /** What the charms multiply the line by. */
      times: number;
      weave: number;
      fullyClean: boolean;
      /** The charms that added to this line: the additions first, then the multipliers. */
      steps: PullStep[];
      /** How big a pull this is for this learner. Score, band and sound all go by it. */
      size: PullSize;
    }
  | { type: 'felled'; moths: MothFell[]; dust: number }
  | { type: 'spawn'; moths: Moth[] }
  /** Moths that drift off uncaught. Nothing is said about them. */
  | { type: 'escaped'; ids: number[] }
  | { type: 'knot'; requirement: Requirement }
  /** Every knot holds up as of this line. Once a crossing; finishing it sends the guardian off. */
  | { type: 'allLoose' }
  /** Only ever at the finish, with the moths still out felled just before it. */
  | { type: 'guardianLeaves' }
  /** The crossing's Weave has just reached mark 0, 1 or 2 on the thread. */
  | { type: 'mark'; index: number; dust: number }
  | { type: 'handMoved' };

/** A number for each isle and each number of charms held, such as the best line made. */
export type ByHeld = Record<number, Record<number, number>>;

/** A line's Weave against the player's own best lines on the isle. */
export type PullSize = 'small' | 'good' | 'near' | 'best';

/** The three marks on the thread, set when the crossing's charms are settled. */
export interface Marks {
  /** Weave at which each is passed. */
  at: readonly number[];
  /** Weave counted so far: the first lines of the crossing, as many as its fewest. */
  filled: number;
  passed: number;
}

export type MothKind = 'nibbler' | 'duster' | 'cocoon' | 'lantern';

export interface Moth {
  id: number;
  kind: MothKind;
  hp: number;
  maxHp: number;
  dust: number;
  /** Lane -1..1 left to right, height 0..1, and distance 1 (far) .. 0 (at the shuttle). */
  x: number;
  y: number;
  z: number;
}

export interface MothFell {
  id: number;
  dust: number;
}

/** Pure reducer around one run. No clock: the swarm moves one beat for each press. */
export interface Crossing {
  readonly loom: Readonly<LoomState>;
  readonly moths: readonly Moth[];
  readonly dust: number;
  lineStart(parts: LinePart[], text: string): GameEvent[];
  press(reply: PressReply, expected: Key, hit: string): GameEvent[];
  /** Caps Lock went down while this letter waited. It is not a press, so no beat passes. */
  handMoved(index: number): void;
  /** `last`: the run is over, so no draft follows and there is nothing left to finish. */
  lineEnd(
    score: LineScore,
    before: Requirement[],
    after: Requirement[],
    last?: boolean,
  ): GameEvent[];
  /**
   * The knots as the screen shows them: one that has come loose stays loose all crossing, unless it
   * is about a key that has really slipped.
   */
  readonly knots: readonly Requirement[];
  /** Three charms to choose from, or null when no pick is due. */
  draft(): Charm[] | null;
  /** Null on an isle with no marks yet, or with no past to set them from. */
  readonly marks: Readonly<Marks> | null;
  /** Takes a charm on offer. With no room left, `drop` names the held one that makes way. */
  take(id: CharmId, drop?: CharmId): void;
  /** Keeps the charms as they are, which only a full hand may. */
  skip(): void;
  /** No room for another charm without one making way. */
  readonly full: boolean;
  /**
   * The last line woven again, with the charms held now and with `id` taken (in place of `drop`).
   * Null before there is any line to go by.
   */
  preview(id: CharmId, drop?: CharmId): { from: number; to: number } | null;
  /** The last finished line, from this crossing or the one before. */
  readonly last: LineRecord | null;
  /** Rerolls left in this crossing. */
  readonly rerolls: number;
  /** Swap the waiting draft for new choices. Null when no draft is due or no rerolls are left. */
  reroll(): Charm[] | null;
  /** Call once, with what the engine concluded. */
  finish(run: Pick<RunSummary, 'outcome' | 'requirements'>): Haul;
}

export interface Haul {
  level: number;
  dust: number;
  weave: number;
  /** The best of the lines that count towards bests: the first ones, as many as the fewest. */
  bestLine: number;
  /** The best single line of all, as the player saw it. */
  topLine: number;
  /** Every line's Weave, in order. */
  lines: number[];
  /**
   * How many of the first of them a crossing's best goes by: the isle's fewest, warm-up aside, so
   * that every crossing there is held to the same number.
   */
  counting: number;
  /** The best of those for each number of charms held, each as if Tension had started at 1. */
  heldBest: Record<number, number>;
  /** How many charms were held at the end, which `rate` goes with. */
  held: number;
  felled: number;
  /** Weave a line over the lines the marks count, or null if the crossing was too short to say. */
  rate: number | null;
  /** Knots shown loose that did not hold up to the end, as they ended. The result must say so. */
  retied: Requirement[];
  /** The first charms dealt, so the next crossing can deal different ones. */
  opening: CharmId[];
  /** The guardian's departure, if it goes. */
  events: GameEvent[];
}

// ---------------------------------------------------------------- between runs

export interface TownPiece {
  id: string;
  name: string;
  cost: number;
  text: string;
  lore: string;
  /** Level that has to be passed before it is for sale. */
  afterLevel?: number;
  /** Economy perk only. Never touches typing. */
  perk?: 'reroll' | 'fourthCharm' | 'dustTenth';
}

export interface Finish {
  id: string;
  slot: 'sail' | 'hull' | 'thread';
  name: string;
  rarity: Rarity;
  cost: number;
  text: string;
  /** Natural-dye palette, hex numbers. */
  colors: number[];
  afterLevel?: number;
}

/** The charms of one visit. They go when the learner has rested: a new sitting. */
export interface Voyage {
  /** The learner's sitting these belong to. */
  sitting: number;
  charms: CharmId[];
  /** Finished crossings when a charm was last picked, so there is one pick for each. */
  picked: number | null;
  last: LineRecord | null;
}

export interface GameSave {
  dust: number;
  charmsKnown: CharmId[];
  town: string[];
  finishes: string[];
  worn: { sail: string; hull: string; thread: string };
  bestLine: number;
  /**
   * The best Weave any line has shown, whether or not it counts towards marks: what any word about
   * a best goes by.
   */
  topLine?: number;
  /** The best sum of a crossing's counted lines on each isle, by how many lines were counted. */
  isleCross?: ByHeld;
  /** The best whole crossing on each isle. */
  isleTotal?: Record<number, number>;
  crossings: number;
  /** The best single line on each isle. */
  isleLine?: Record<number, number>;
  /** From older saves: the best Weave a line on each isle, with no note of the charms held. */
  isleRate?: Record<number, number>;
  /** The best Weave a line by charms held, which the marks are set from. */
  isleMarks?: ByHeld;
  /** The best line on each isle for each number of charms held, which pulls are judged by. */
  isleHeld?: ByHeld;
  voyage?: Voyage;
  /** Dust just given back for charms that are no longer sold, until the player has been told. */
  refund?: number;
  /** The charms first dealt last crossing. */
  lastOpening?: CharmId[];
  /** Lore pages found, codex entries read, tips already given. */
  pages: string[];
  read: string[];
  tips: string[];
}
