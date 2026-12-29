/** What the crossing controller shows. The play screen reads this and nothing else. */
import type { Intro } from '../content/intro.ts';
import type { Explained } from '../content/tutorial.ts';
import type { HelpCue, LinePart, Requirement, RunSummary, StarGate } from '../core/types.ts';
import type { NextBuy } from '../game/shop.ts';
import type { Charm } from '../game/types.ts';

/** 'card': a tutorial card is up, between lines, and waits to be read. */
export type Phase = 'draft' | 'card' | 'ready' | 'typing' | 'paused' | 'ending';

export interface Pull {
  thread: number;
  tension: number;
  /** The charms and the isle's cloth together. */
  times: number;
  /** The cloth's share of `times`. 1 on the first isle. */
  cloth: number;
  weave: number;
  /** 1 to 3: how loudly to celebrate. */
  tier: 1 | 2 | 3;
  id: number;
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
  help: readonly HelpCue[];
  /** What the level says to this line, or a nudge after a slip. */
  message: string | null;
  thread: number;
  tension: number;
  weave: number;
  /** The most woven to this isle in one crossing before this one. 0 = never been. */
  best: number;
  dust: number;
  pull: Pull | null;
  woven: number;
  charms: readonly (Charm & { fired: number })[];
  knots: readonly Requirement[];
  loosened: ReadonlySet<string>;
  /** Knots already met on setting out that could still go wrong: not ticked yet. */
  checking: ReadonlySet<string>;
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
  dust: number;
  weave: number;
  bestLine: number;
  felled: number;
  newRecord: boolean;
  /** Lore page found, if any. */
  page: string | null;
  /** The most woven to this isle before this crossing. 0 = never been. */
  previousBest: number;
  newIsleBest: boolean;
  /** Knots shown loose that did not hold to the end, as they ended: `missing` says why. */
  retied: Requirement[];
  guardianLeft: boolean;
  /** The cheapest thing not yet owned, with the dust from this crossing counted. */
  nextToBuy: NextBuy | null;
}
