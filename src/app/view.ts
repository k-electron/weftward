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
import type { Charm, CharmId, Marks, PullSize, PullStep } from '../game/types.ts';
import type { Reckoning } from './reckoning.ts';

/** 'card': a tutorial card is up, between lines, and waits to be read. */
export type Phase = 'draft' | 'card' | 'ready' | 'typing' | 'paused' | 'ending';

/** One held charm's beat in the sum. */
export type Beat = PullStep & { colour: string };

export interface Pull {
  /** Before any charm added to them. */
  thread: number;
  tension: number;
  /** The charms that added to the line, in the order the sum reads them out. */
  beats: readonly Beat[];
  /** How many have had their turn. One more than there are, and the Weave is in. */
  at: number;
  weave: number;
  /** How loudly to celebrate. */
  size: PullSize;
  id: number;
}

export type HeldCharm = Charm & { fired: number; colour: string };

/** What the last line would have woven as held, and with the change. */
export interface Would {
  from: number;
  to: number;
}

/** A charm on offer. */
export interface Offer {
  charm: Charm;
  /** With no room left, this is the best of the swaps. */
  would: Would | null;
  /** With no room left, each held charm it could take the place of. */
  swaps: readonly { id: CharmId; would: Would | null }[];
}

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
  /** This line so far, leaving out what charms add: they have their say at the pull. */
  thread: number;
  tension: number;
  dust: number;
  pull: Pull | null;
  /** A clean word just finished, as its first and last letters: its stitch flies to Tension. */
  stitch: { from: number; to: number; id: number } | null;
  /** The crossing added up, once it is over and about to give way to the results. */
  reckoning: Reckoning | null;
  woven: number;
  /** The most lines this crossing can take: the length of the thread. */
  lines: number;
  /** It ended with thread to spare. */
  early: boolean;
  /** The Weave marks on the thread, where there are any. */
  marks: Readonly<Marks> | null;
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
  cards: readonly Offer[] | null;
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
  /** What the isle asked, as it stood on setting out. */
  asked: readonly Requirement[];
  /** A card explained something new on the way, so the results keep theirs for later. */
  taught: boolean;
  dust: number;
  weave: number;
  /** The most any line of the crossing showed. */
  bestLine: number;
  felled: number;
  /** `bestLine` is more than any line has ever shown before. */
  newRecord: boolean;
  /** Line by line and against the best, as the crossing's last moment showed it. */
  reckoning: Reckoning;
  /** Lore page found, if any. */
  page: string | null;
  /** Knots shown loose that did not hold to the end, as they ended: `missing` says why. */
  retied: Requirement[];
  guardianLeft: boolean;
}
