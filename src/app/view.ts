/** What the crossing controller shows. The play screen reads this and nothing else. */
import type { Intro } from '../content/intro.ts';
import type { Explained } from '../content/tutorial.ts';
import type {
  HelpCue,
  Key,
  LearnerRecord,
  LinePart,
  Requirement,
  RunSummary,
  StarGate,
} from '../core/types.ts';
import type { Charm, Marks, PullSize } from '../game/types.ts';

/** 'card': a tutorial card is up, between lines, and waits to be read. */
export type Phase = 'draft' | 'card' | 'ready' | 'typing' | 'paused' | 'ending';

/** A charm that multiplied the line, named as it does. */
export interface Factor {
  name: string;
  times: number;
  colour: string;
}

export interface Pull {
  thread: number;
  tension: number;
  factors: readonly Factor[];
  weave: number;
  /** How loudly to celebrate. */
  size: PullSize;
  id: number;
}

/** What charms have just added to one side of the sum. Quick ones run together. */
export interface Pay {
  amount: number;
  colour: string;
  /** Goes up with each addition, to show it afresh. */
  seq: number;
  at: number;
}

export type Pays = Partial<Record<'thread' | 'tension', Pay>>;

export type HeldCharm = Charm & { fired: number; colour: string };

export interface Note {
  title: string;
  text: string;
}

export interface CrossingView {
  phase: Phase;
  level: number;
  mode: 'level' | 'practice';
  /** Set when this is a replay because the next isle still needs stars. */
  gate: StarGate | null;
  text: string;
  parts: readonly LinePart[];
  show: 'line' | 'phrase';
  cursor: number;
  missed: ReadonlySet<number>;
  wrongs: number;
  /** A cold first line: no help is coming, and the screen says so. */
  cold: boolean;
  /** Help still comes on this line to someone who is stuck. */
  rescue: boolean;
  help: readonly HelpCue[];
  /** What the level says to this line, or a nudge after a slip. */
  message: string | null;
  thread: number;
  tension: number;
  dust: number;
  pull: Pull | null;
  woven: number;
  /** The most lines this crossing can take: the length of the thread. */
  lines: number;
  /** It ended with thread to spare. */
  early: boolean;
  /** The Weave marks on the thread, where there are any. */
  marks: Readonly<Marks> | null;
  pays: Pays;
  charms: readonly HeldCharm[];
  knots: readonly Requirement[];
  loosened: ReadonlySet<string>;
  /** Each key as of the last finished line. */
  keys: LearnerRecord['keys'];
  /** How the letters of the line under way have counted so far. Helped ones are left out. */
  pending: Record<Key, readonly boolean[]>;
  /** The mix-ups this crossing's lines work on, as two keys each: "sd". */
  drilling: readonly string[];
  /** The guardian is on its way off. */
  leaving: boolean;
  cards: readonly Charm[] | null;
  rerolls: number;
  homed: { f: boolean; j: boolean };
  /** A tutorial card: on its own between lines, or words for the first draft. */
  tip: Note | null;
  explained: Explained;
  /** Set on an isle's first crossing, for the ready screen. */
  intro: Intro | null;
  /** One line from Bobbin. */
  bark: string | null;
  /** Read aloud: outcomes only. */
  announce: string;
}

/** What the results screen shows about the crossing that just ended. */
export interface CrossingResult {
  summary: RunSummary;
  /** Each key as it was on setting out. */
  before: LearnerRecord['keys'];
  dust: number;
  weave: number;
  bestLine: number;
  felled: number;
  newRecord: boolean;
  /** Lore page found, if any. */
  page: string | null;
  /** Knots shown loose that did not hold to the end, as they ended: `missing` says why. */
  retied: Requirement[];
  guardianLeft: boolean;
}
