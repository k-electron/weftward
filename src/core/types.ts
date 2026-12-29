/**
 * Contracts between the parts of the teaching core. Pure data, no DOM, no timers.
 *
 *   config -> engine -> generator (writes text to order)
 *                    -> scorer    (judges letters, keys, runs)
 *                    -> screen    (shows it, keeps the clock)
 *
 * None of generator, scorer or screen imports another, or reads the level file.
 */

/** One typed character: 'f', ';', ' '. */
export type Key = string;
export type Hand = 'left' | 'right' | 'thumb';
export type FingerName = 'index' | 'middle' | 'ring' | 'little' | 'thumb';

/** New: under 12 of the last 20. Settling: 12+, not solid yet. Solid: reached 17, not dropped to 11 since. */
export type KeyState = 'new' | 'settling' | 'solid';

// ---------------------------------------------------------------- learner record

/** Newest last. `true` = typed from memory at the first try. Capped at 20 (keys) or 10 (skills). */
export type Verdicts = boolean[];

export interface KeyRecord {
  last: Verdicts;
  /** Latched: true at 17/20, false again at 11/20. */
  solid: boolean;
  /** Was solid, then dropped to 11 or fewer. */
  slipped: boolean;
  /** Passed the solid bar again, from its first tries, in a sitting after the one that made it solid. */
  kept: boolean;
  /** Sitting in which it (last) became solid, or null. */
  solidSitting: number | null;
  /** Verdicts so far in the current sitting, for `kept`. Stops growing at 20. */
  sittingFirst: Verdicts;
  /** Lifetime clean presses without help. Counts toward the 300-a-key practice total. */
  clean: number;
  /** Lifetime judged presses (clean + missed). */
  judged: number;
  /** Last 20 wrong keys hit instead, aligned with misses inside `last` (null = clean or skipped). */
  wrong: (Key | null)[];
  /** Milliseconds for the last 20 clean presses, newest last. */
  times: number[];
}

/** A directed pair `from>to`, e.g. "s>d". Judged on the letter `to` typed straight after `from`. */
export type PairId = string;

export interface LearnerRecord {
  keys: Record<Key, KeyRecord>;
  /** The 24 same-hand moves (12 a hand) and any other directed pair practised. Last 10. */
  moves: Record<PairId, Verdicts>;
  /**
   * Confused pairs, "asked/hit" e.g. "s/d": last 10 tries, `true` = right.
   * Tracked from the third time one wrong key shows up in a key's recent tries (20 of them).
   */
  mixups: Record<string, Verdicts>;
  /** Last 10 misses: got back within two presses? */
  noticed: Verdicts;
  /** Current sitting number, from 1. */
  sitting: number;
  /** Runs finished in the current sitting. */
  runsThisSitting: number;
  /** Epoch ms of the last press, used to decide when a new sitting starts. */
  lastPressAt: number;
  /** Level the learner is on, 1 to 10. */
  level: number;
  /** Runs tried at the current level without passing. */
  failedRuns: number;
  /** Runs done at the current level (for `runs: 2`). */
  runsAtLevel: number;
  passed: number[];
  /** Best stars earned on each isle, 1 to 3. Missing = none yet. From typing only, never bought. */
  stars: Record<number, number>;
  /** Levels where one crossing was very clean, kept for a third star earned later. */
  fine?: number[];
  /** What travelled on unfinished. */
  loose: LooseEnd[];
  /** Level 10 passed, though practice may still be owed. */
  checkPassed: boolean;
  phaseDone: boolean;
}

/** Something a level asked for that travelled on unfinished. */
export interface LooseEnd {
  kind: 'key' | 'move' | 'pair' | 'noticed' | 'even' | 'pace' | 'score' | 'fade';
  id: string;
  fromLevel: number;
  /** Level at which it has to be settled: 5 or 10. */
  dueLevel: number;
}

// ---------------------------------------------------------------- generator

export type MoveKind =
  'rock' | 'roll' | 'pair' | 'mirror' | 'cross' | 'single' | 'any' | 'hand' | 'mixup';
export type ReadKind = 'piece' | 'nonsense' | 'word' | 'phrase';
export type LineGoal = 'none' | 'same hand' | 'mix-ups' | 'readable';

export interface LineOrder {
  /** Keys the line may use (never includes space). */
  keys: Key[];
  /** Presses in the line, not counting spaces. */
  size: number;
  /** Press budget weights. Missing = 1. */
  weights: Record<Key, number>;
  /** Keys real words may use: the solid ones. Separate from weights on purpose. */
  wordKeys: Key[];
  moves: Partial<Record<MoveKind, number>>;
  /** Undirected pairs to put side by side, e.g. ["sd","lk"]. */
  pairs: string[];
  /** 0..1 share of presses that should be readable. */
  read: number;
  kinds: Partial<Record<ReadKind, number>>;
  longest: number;
  goal: LineGoal;
  seed: number;
  /** No group of one key on its own, such as ";;". Its presses go into other groups. */
  mixed?: boolean;
}

export interface LinePart {
  text: string;
  kind: MoveKind | ReadKind;
}

export interface GeneratedLine {
  /** Parts joined by single spaces: this is exactly what is typed. */
  text: string;
  parts: LinePart[];
  /** Did it meet the level's goal? The goal gives way before the rules do. */
  goalMet: boolean;
}

// ---------------------------------------------------------------- scorer

export interface Press {
  /** The character pressed. Other physical keys come as names: 'g', 'h', "'", 'CapsLock', 'Backspace'. */
  key: string;
  /** Milliseconds on any monotonic clock. */
  t: number;
  /** Was help for the expected key visible when it was pressed? The screen knows. */
  helped: boolean;
}

export type LivePress = 'right' | 'wrong' | 'lost';

export interface LiveResult {
  live: LivePress;
  /** Index of the letter now waiting. May move backwards when the screen steps in. */
  cursor: number;
  /** Set when the learner has just been taken back to a missed letter. */
  steppedBackTo: number | null;
  lineDone: boolean;
}

export type SlipKind = 'wrong key' | 'skipped' | 'unsure';

export interface LetterVerdict {
  index: number;
  key: Key;
  /** 'helped' letters count neither way. */
  verdict: 'clean' | 'missed' | 'helped';
  /** Set on a miss. */
  slip?: SlipKind;
  /** Key hit instead, when known. */
  hit?: string;
  /** Wrong tries at this letter. */
  tries: number;
  /** After a miss: presses typed on in the wrong place before getting back. */
  pressesLost: number;
  /** Milliseconds from the last right press to the first try here. 0 for a line's first letter. */
  ms: number;
}

export interface LineScore {
  letters: LetterVerdict[];
  /** Share of judged letters (spaces included) that were clean. 1 when nothing was judged. */
  clean: number;
  judged: number;
  /** Strays onto G, H, ' or Caps Lock, just past the home row: a sign of a drifted hand. */
  offHome: number;
  /** Confusions seen in this line, "asked/hit". */
  swaps: string[];
  /** Milliseconds from the first press to the last. */
  duration: number;
  /** Words a minute: characters typed / 5 per minute, pauses included. */
  wpm: number;
}

/** One line being typed. The cursor waits at a wrong key; there is no backspace. */
export interface LineScorer {
  readonly cursor: number;
  press(p: Press): LiveResult;
  /** Final reading: the explanation with the fewest slips. Call when `lineDone`. */
  finish(): LineScore;
}

// ---------------------------------------------------------------- engine <-> screen

export type HelpShow = 'finger and key' | 'finger';

export interface HelpCue {
  key: Key;
  show: HelpShow;
}

export interface LinePlan {
  text: string;
  parts: LinePart[];
  /** 0-based line number inside the run. */
  index: number;
  display: {
    show: 'line' | 'phrase';
    /** Sound on a miss. */
    sound: boolean;
    /** Beat in words a minute, or null. */
    beat: number | null;
    say: string;
  };
  /** True during a cold start: no help at all. */
  cold: boolean;
  /** Help for the first letter. */
  help: HelpDirective;
  /** Why the line came out like this, in plain words, for the preview tool and the curious. */
  why: string[];
}

/** What the screen should do about help for the letter now waiting. The screen keeps the clock. */
export interface HelpDirective {
  /** Show these now. Empty = show nothing. Two cues = a confused pair side by side. */
  now: HelpCue[];
  /**
   * If nothing is pressed for this long, show `cue`. With `sinceRight`, the time counts from the
   * last right letter instead, or from the start of the line: wrong presses don't restart it.
   */
  ifIdle: { afterMs: number; cue: HelpCue; sinceRight?: boolean } | null;
}

export interface PressReply extends LiveResult {
  help: HelpDirective;
  /** Play the miss sound? */
  sound: boolean;
  /** A key next to the home row was pressed. Suggest feeling for F and J. */
  handMoved: boolean;
  /** The letter just accepted was right first time, unhelped, and not while lost. For live feedback only. */
  cleanLetter: boolean;
  /** Present when `lineDone`. */
  score?: LineScore;
}

/** One thing the level's test asks for, by name. These are the guardian's knots. */
export interface Requirement {
  id: string;
  kind:
    | 'solid'
    | 'unslipped'
    | 'even'
    | 'moves'
    | 'pairs'
    | 'noticed'
    | 'score'
    | 'pace'
    | 'fade'
    | 'runs'
    | 'kept'
    | 'total'
    | 'sessions';
  /** Short and plain: "D is solid", "No older key has slipped". */
  label: string;
  /** Progress for a meter, e.g. have 14 need 17. */
  have: number;
  need: number;
  met: boolean;
  /** Too few presses to say. Shown as "keep going", never as a failure. */
  notEnough: boolean;
  /** What exactly is missing, by key/pair/move. */
  missing: string[];
}

export interface RunSummary {
  /** The keys the learner asked to practise, where this crossing could give them. */
  focus?: readonly Key[];
  level: number;
  /** The isle the crossing was about. See `Run.isle`. */
  isle: number;
  /** 'practice' = replaying an older level, or filling the total: moves nothing on. */
  mode: 'level' | 'practice';
  lines: LineScore[];
  texts: string[];
  /** Share clean over the whole run, cold lines included. */
  clean: number;
  wpm: number;
  requirements: Requirement[];
  outcome: 'passed' | 'keep going' | 'travels on' | 'phase done';
  /** The next crossing at this isle is built from a change of plan that this one wasn't. */
  newPlanNext?: boolean;
  /** The level whose star gate was shut on setting out and is open now. */
  gateOpened?: number;
  /** Loose ends added or settled by this run. */
  tiedOff: LooseEnd[];
  carried: LooseEnd[];
  /** Keys whose state changed. */
  changes: { key: Key; from: KeyState; to: KeyState }[];
  newlyKept: Key[];
  nextLevel: number;
  /** Stars on this level before and after the run. Practice runs can raise them too. */
  stars: { before: number; after: number };
  /** Set when the next level is still waiting for more stars. */
  gate: StarGate | null;
}

/**
 * Some levels open at a star total from the levels below. How it's made up is the learner's choice:
 * a strong isle makes up for one that was only just enough. It never replaces the key checks.
 */
export interface StarGate {
  level: number;
  have: number;
  need: number;
}

export interface Run {
  /**
   * How many lines this crossing takes, warm-up lines included: it ends between `fewest` and
   * `most`, as soon as the level's test is met. `warmup` is how many come first with no help.
   * The warm-up counts towards both, but a crossing is never the warm-up alone.
   */
  readonly length: { fewest: number; most: number; warmup: number };
  /** Whose text and scoring rules the crossing uses. */
  readonly level: number;
  /**
   * The isle the crossing is about, which the player is shown. It differs from `level` only while
   * the last isle's practice is being filled: that isle, typed with the one before's settings.
   */
  readonly isle: number;
  readonly mode: 'level' | 'practice';
  /** Next line, or null when the run is over. Decided only after the last line was typed. */
  nextLine(): LinePlan | null;
  /**
   * The wall clock, epoch ms, as a key goes down. Call it before `press`. After a break long enough
   * to end the sitting it opens a new one, and returns a cold line to show in place of the one on
   * screen: that key is not to be passed to `press`. Otherwise null.
   */
  wake(now: number): LinePlan | null;
  press(p: Press): PressReply;
  /** Live requirements, re-read after each line. */
  requirements(): Requirement[];
  /** Ends the run and returns the updated record. Also valid after leaving early (then nothing moves on). */
  finish(): { record: LearnerRecord; summary: RunSummary };
  /** The record as of the last finished line. Save it after every line. */
  record(): LearnerRecord;
}

export interface RunOptions {
  record: LearnerRecord;
  /** Epoch ms. Decides which level can be played. Sittings are dated by `wake`. */
  now: number;
  seed: number;
  /** Replay this level as practice. Omit to play the level the learner is on. */
  practiceLevel?: number;
  /** Keys the learner asked to practise. Those the level has taught are in every line. */
  focus?: readonly Key[];
}
