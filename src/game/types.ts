/**
 * Contracts for the game wrapped around the teaching core.
 *
 * THE RULE: nothing here is ever read by src/core. Dust, charms, town and finishes change
 * spectacle, score and income. They never change text, help, thresholds or who moves on.
 */
import type { Key, LinePart, LineScore, PressReply, Requirement } from '../core/types.ts';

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
  | 'recover' // got back within two presses of the line's first missed letter in a group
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
  /** Clean groups so far in this line, this one included. */
  cleanGroups?: number;
  missesInLine?: number;
  /** Letters typed with help showing, so far in this line. */
  helpedInLine?: number;
  /** Letters of this group typed clean and without help. */
  cleanKeys?: readonly Key[];
  /** The first line of the crossing had no miss and no help. */
  firstLineClean?: boolean;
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
      times: number;
      weave: number;
      fullyClean: boolean;
    }
  | { type: 'felled'; moths: MothFell[]; dust: number }
  | { type: 'spawn'; moths: Moth[] }
  | { type: 'escaped'; ids: number[] }
  | { type: 'knot'; requirement: Requirement }
  | { type: 'guardianLeaves' }
  | { type: 'handMoved' };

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
  lineEnd(score: LineScore, before: Requirement[], after: Requirement[]): GameEvent[];
  /** Three charms to choose from, or null when no draft is due. */
  draft(): Charm[] | null;
  take(id: CharmId): void;
  /** Rerolls left in this crossing. */
  readonly rerolls: number;
  /** Swap the waiting draft for new choices. Null when no draft is due or no rerolls are left. */
  reroll(): Charm[] | null;
  finish(passed: boolean): { dust: number; weave: number; bestLine: number; felled: number };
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
  /** Lore pages found, codex entries read, tips already given. */
  pages: string[];
  read: string[];
  tips: string[];
}
