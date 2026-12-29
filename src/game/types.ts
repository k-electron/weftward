/**
 * Contracts for the game wrapped around the teaching core.
 *
 * THE RULE: nothing here is ever read by src/core. Dust, charms, town and finishes change
 * spectacle, score and income. They never change text, help, thresholds or who moves on.
 */
import type {
  Key,
  LinePart,
  LineScore,
  PressReply,
  Requirement,
  RunSummary,
} from '../core/types.ts';

export type Rarity = 'common' | 'fine' | 'rare' | 'storied';

// ---------------------------------------------------------------- one run (a crossing)

/**
 * Each clean letter adds Thread. Each group typed with no miss adds Tension.
 * At the end of a line: Weave = Thread x Tension. Both start again on the next line.
 * A miss adds nothing and takes nothing away.
 */
export interface LoomState {
  thread: number;
  tension: number;
  /** Weave from finished lines in this run. */
  weave: number;
  bestLine: number;
  line: number;
  charms: CharmId[];
}

export type CharmId = string;

export type LoomHook =
  | 'letter' // a clean letter was accepted
  | 'group' // a group ended with no miss in it
  | 'mend' // a group ended with one miss in it, got back to within two presses
  | 'line' // the line ended, before the pull
  | 'dust' // dust is being counted
  | 'spawn'; // moths are arriving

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
  firstGroupClean?: boolean;
  /** Letters of this group typed clean and without help. */
  cleanKeys?: readonly Key[];
  score?: LineScore;
  weakestKey?: Key | null;
  state: Readonly<LoomState>;
}

export interface HookEffect {
  thread?: number;
  tension?: number;
  /** Multiplies the line's weave. */
  times?: number;
  /** Multiplies dust. */
  dustTimes?: number;
  /** Extra share of moths arriving: 0.3 is three more in ten. */
  swarm?: number;
}

export interface Charm {
  id: CharmId;
  name: string;
  rarity: Rarity;
  /** Exact rule in one short sentence. */
  text: string;
  /** The rule in a few characters, for the pill on the play screen. */
  short: string;
  /** What it adds to. A draft offers cards that differ in this. */
  adds: 'thread' | 'tension' | 'times' | 'dust';
  /** One line of lore. */
  flavor: string;
  /** Keys that must be in play for the charm to be offered. */
  needs?: Key[];
  /** Only offered when the learner has a weakest key. */
  weakest?: boolean;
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

/** The best line made on each isle while holding each number of charms. */
export type ByHeld = Record<number, Record<number, number>>;

/** A line's Weave against the player's own best lines on the isle. */
export type PullSize = 'small' | 'good' | 'near' | 'best';

/** The three marks on the thread, fixed for a crossing. */
export interface Marks {
  /** Weave at which each is passed. */
  at: readonly number[];
  /** Weave counted so far: the best lines of the crossing, as many as its fewest. */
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
  /** Three charms to choose from, or null when no draft is due. */
  draft(): Charm[] | null;
  /** Null on an isle with no marks yet, or with no past to set them from. */
  readonly marks: Readonly<Marks> | null;
  take(id: CharmId): void;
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
  bestLine: number;
  /** This crossing's best line for each number of charms held. */
  heldBest: Record<number, number>;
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

export interface GameSave {
  dust: number;
  dustEver: number;
  charmsKnown: CharmId[];
  town: string[];
  finishes: string[];
  worn: { sail: string; hull: string; thread: string };
  bestWeave: number;
  bestLine: number;
  felled: number;
  crossings: number;
  /** The best single line, and the best Weave a line over a crossing, on each isle. */
  isleLine?: Record<number, number>;
  isleRate?: Record<number, number>;
  /** The best line on each isle for each number of charms held, which pulls are judged by. */
  isleHeld?: ByHeld;
  /** Dust just given back for charms that are no longer sold, until the player has been told. */
  refund?: number;
  /** The charms first dealt last crossing. */
  lastOpening?: CharmId[];
  /** Lore pages found, codex entries read, tips already given. */
  pages: string[];
  read: string[];
  tips: string[];
}
