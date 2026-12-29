/** What the crossing controller shows. The play screen reads this and nothing else. */
import type { Intro } from '../content/intro.ts';
import type { Explained } from '../content/tutorial.ts';
import type { HelpCue, LinePart, Requirement, StarGate } from '../core/types.ts';
import type { Charm } from '../game/types.ts';

/** 'card': a tutorial card is up, between lines, and waits to be read. */
export type Phase = 'draft' | 'card' | 'ready' | 'typing' | 'paused' | 'ending';

export interface Pull {
  thread: number;
  tension: number;
  times: number;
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
  help: readonly HelpCue[];
  /** What the level says to this line, or a nudge after a slip. */
  message: string | null;
  thread: number;
  tension: number;
  weave: number;
  dust: number;
  pull: Pull | null;
  woven: number;
  charms: readonly (Charm & { fired: number })[];
  knots: readonly Requirement[];
  loosened: ReadonlySet<string>;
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
