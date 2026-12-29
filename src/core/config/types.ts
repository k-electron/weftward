/** A phase of the curriculum, as read from its YAML file. Levels are data: see phase1.yaml. */
import type { HelpShow, Key, LineGoal, MoveKind, ReadKind } from '../types.ts';

/** `met`, `new`, `old`, `known` (already typed), `weak`, or named keys such as "asdf". */
export type KeyChoice = string;

export interface HelpRule {
  /** Seconds. */
  wait: number;
  /** Times this learner's usual time, when that is longer than `wait`. */
  times: number;
  /** Misses in a row before help comes. */
  misses: number;
  show: HelpShow;
}

export interface Help {
  on: boolean;
  new: HelpRule;
  settling: HelpRule;
  solid: HelpRule;
  /** How many presses of a new key show help whatever happens. */
  first: number;
  /** The streak after which help is taken away. */
  leave: number;
  /** Swaps before both keys show together. */
  swapped: number;
}

export interface HelpLayer extends Partial<Omit<Help, 'new' | 'settling' | 'solid'>> {
  new?: Partial<HelpRule>;
  settling?: Partial<HelpRule>;
  solid?: Partial<HelpRule>;
}

/** What has to be shown to leave a level. */
export interface PassRules {
  /** `new`, `all`, or named keys. */
  solid?: string;
  unslipped?: 'old' | 'all' | 'none';
  even?: number;
  moves?: 'all' | 'none';
  pairs?: 'own' | 'none';
  noticed?: boolean;
  score?: number;
  pace?: number;
  fade?: number;
  runs?: number;
  kept?: 'all' | 'none';
  total?: number;
  sessions?: number;
}

/** When a line without help shows it after all, for the letter that is waiting. */
export interface Rescue {
  /** Wrong tries at the letter. */
  misses: number;
  /** Seconds since the last right letter. */
  wait: number;
}

/** The settings one line is written and shown with. */
export interface Settings {
  keys: KeyChoice;
  goal: LineGoal;
  moves: Partial<Record<MoveKind, number>>;
  read: number;
  kinds: Partial<Record<ReadKind, number>>;
  longest: number;
  /** `none`, `own` (the learner's mix-ups), or named pairs like "sd". */
  pairs: 'none' | 'own' | string[];
  extra: Record<Key, number>;
  feed: boolean;
  /**
   * Null, or: weigh each key by the practice it still owes. A key that owes nothing keeps this much
   * of the neediest key's weight, so there are still words and moves to type.
   */
  owed: number | null;
  size: number;
  show: 'line' | 'phrase';
  sound: boolean;
  beat: number | null;
  stepIn: number;
  say: string;
  help: Help;
  rescue: Rescue | null;
  /** The fewest lines a run takes after its cold start, and the most in all, cold lines included. */
  lines: [number, number];
}

/** A change to some settings. Later layers win. */
export interface Layer extends Partial<Omit<Settings, 'help'>> {
  help?: HelpLayer;
  /** Only a change of plan sets these two. */
  steps?: Step[];
  pass?: PassRules;
}

export interface Step {
  /** Lines this step lasts, or null for as long as the run does. */
  count: number | null;
  set: Layer;
}

export interface Rough {
  /** A line with a smaller share right than this is rough. */
  below: number;
  set: Layer;
}

export interface Reactions {
  rough: Rough | null;
  handMoved: Layer;
  /** Changes of plan, fewest failed runs first. */
  stuck: { after: number; set: Layer }[];
  noMixups: Layer;
}

export interface Level {
  name: string;
  /** Keys this level introduces, without space. */
  newKeys: Key[];
  settings: Settings;
  start: Step | null;
  steps: Step[];
  opens: 'any time' | 'new session';
  /** Stars needed from the levels below before this one opens. 0 = no gate. */
  needsStars: number;
  when: Reactions;
  pass: PassRules;
  /** Failed runs before what is unfinished travels on, or null for never. */
  carryAfter: number | null;
}

export interface PhaseSettings {
  name: string;
  bars: { solid: number; settling: number; slipped: number; of: number };
  total: { presses: number; required: boolean };
  /**
   * `fine`: the share right in one crossing that earns a level its third star. `judged`: the share of
   * that crossing's letters that must have been typed without help for it to say so.
   */
  stars: { fine: number; judged: number };
  mayLeaveUnfinished: string[];
  weights: { new: number; settling: number; behind: number; pairs: number };
  /** In a mix-up line, the share of the presses that go to the confused keys, at least. */
  mixupShare: number;
  /** How many of the learner's mix-ups are worked on at once. */
  mixupPairs: number;
  /** A key is behind when its clean presses are under this share of the average. */
  behind: number;
  sittingGapHours: number;
  /**
   * When the screens first speak of each of these: the isle the learner has to reach, except for
   * `sum` (Thread x Tension) and `charms`, which count finished crossings.
   */
  showsFrom: Record<'advisor' | 'marks' | 'story' | 'sum' | 'charms' | 'book' | 'flavour', number>;
  /** Crossings finished before the Pattern Book opens. */
  bookAfter: number;
}

export interface Phase extends PhaseSettings {
  /** In order. `levels[0]` is level 1. */
  levels: Level[];
  /** Laid over the level before the last for practice still owed once the last test is passed. */
  filling: Step;
}
