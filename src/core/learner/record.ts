/** What we remember about one learner, and the only ways it changes. Every update returns a copy. */
import { ALL, KEYS, LEFT, RIGHT } from '../layout.ts';
import { isMixable } from '../scorer/measures.ts';
import type {
  Key,
  KeyRecord,
  KeyState,
  LearnerRecord,
  LetterVerdict,
  LineScore,
  PairId,
  Verdicts,
} from '../types.ts';

/** Of the last `of` presses: `solid` right makes a key solid, `slipped` right means it slipped. */
export interface Bars {
  solid: number;
  settling: number;
  slipped: number;
  of: number;
}

export const DEFAULT_BARS: Bars = { solid: 17, settling: 12, slipped: 11, of: 20 };

/** Skills (moves, mix-ups, noticing) are judged on their last ten. */
const SKILL_WINDOW = 10;
const MIXUP_AFTER = 3;
/** A mix-up is sorted once each way round is right this often in its last ten. */
export const PAIR_RIGHT_NEEDED = 8;
const NOTICED_WITHIN = 2;
/** Clean times before a key's pace can be compared. */
export const TIMES_NEEDED = 5;

/** The 24 moves from one finger to another on the same hand. */
export const ALL_MOVES: readonly PairId[] = [LEFT, RIGHT].flatMap((hand) =>
  hand.flatMap((from) => hand.filter((to) => to !== from).map((to) => `${from}>${to}`)),
);

export function newRecord(): LearnerRecord {
  return {
    keys: Object.fromEntries(ALL.map((key) => [key, newKey()])),
    moves: {},
    mixups: {},
    noticed: [],
    sitting: 0,
    runsThisSitting: 0,
    lastPressAt: 0,
    level: 1,
    failedRuns: 0,
    runsAtLevel: 0,
    passed: [],
    stars: {},
    loose: [],
    checkPassed: false,
    phaseDone: false,
  };
}

function newKey(): KeyRecord {
  return {
    last: [],
    solid: false,
    slipped: false,
    kept: false,
    solidSitting: null,
    sittingFirst: [],
    clean: 0,
    judged: 0,
    wrong: [],
    times: [],
  };
}

/** A sitting is new on the first visit, or after `gapMs` without a press. */
export function openSitting(
  record: LearnerRecord,
  now: number,
  gapMs: number,
): { record: LearnerRecord; isNew: boolean } {
  if (record.sitting > 0 && now - record.lastPressAt < gapMs) return { record, isNew: false };
  const keys = Object.fromEntries(
    Object.entries(record.keys).map(([key, k]) => [key, { ...k, sittingFirst: [] }]),
  );
  return {
    record: { ...record, keys, sitting: record.sitting + 1, runsThisSitting: 0, lastPressAt: now },
    isNew: true,
  };
}

const push = <T>(list: readonly T[], item: T, cap: number): T[] => [...list, item].slice(-cap);

export const rightOf = (verdicts: Verdicts): number => verdicts.filter(Boolean).length;

function judge(k: KeyRecord, letter: LetterVerdict, sitting: number, bars: Bars): KeyRecord {
  const right = letter.verdict === 'clean';
  const next: KeyRecord = {
    ...k,
    last: push(k.last, right, bars.of),
    wrong: push(k.wrong, right ? null : (letter.hit ?? null), bars.of),
    // The first letter of a line follows no press, so there is nothing to time it from.
    times: right && letter.index > 0 ? push(k.times, letter.ms, bars.of) : k.times,
    sittingFirst: k.sittingFirst.length < bars.of ? [...k.sittingFirst, right] : k.sittingFirst,
    clean: k.clean + (right ? 1 : 0),
    judged: k.judged + 1,
  };
  const count = rightOf(next.last);
  if (!next.solid && count >= bars.solid) {
    next.solid = true;
    next.slipped = false;
    next.solidSitting = sitting;
  } else if (next.solid && count <= bars.slipped) {
    next.solid = false;
    next.slipped = true;
    next.kept = false;
    next.solidSitting = null;
  }
  if (next.solidSitting !== null && sitting > next.solidSitting) {
    next.kept ||= rightOf(next.sittingFirst) >= bars.solid;
  }
  return next;
}

export function applyLine(
  record: LearnerRecord,
  score: LineScore,
  text: string,
  bars: Bars,
): LearnerRecord {
  const keys = { ...record.keys };
  const moves = { ...record.moves };
  const mixups = { ...record.mixups };
  let noticed = record.noticed;

  for (const letter of score.letters) {
    if (letter.verdict === 'helped') continue;
    const { index, key } = letter;
    const right = letter.verdict === 'clean';
    const updated = judge(keys[key] ?? newKey(), letter, record.sitting, bars);
    keys[key] = updated;

    const from = text[index - 1];
    if (from && from !== key && isMixable(from) && isMixable(key)) {
      const id = `${from}>${key}`;
      moves[id] = push(moves[id] ?? [], right, SKILL_WINDOW);
    }

    const { hit } = letter;
    if (hit && isMixable(key) && isMixable(hit)) {
      if (updated.wrong.filter((w) => w === hit).length >= MIXUP_AFTER) {
        mixups[`${key}/${hit}`] ??= [];
      }
    }
    // Telling two keys apart goes both ways, and each way keeps its own record.
    for (const id of Object.keys(mixups)) mixups[reverse(id)] ??= [];
    for (const [id, tries] of Object.entries(mixups)) {
      if (id.split('/')[0] === key) mixups[id] = push(tries, right, SKILL_WINDOW);
    }

    if (!right) noticed = push(noticed, letter.pressesLost <= NOTICED_WITHIN, SKILL_WINDOW);
  }
  return { ...record, keys, moves, mixups, noticed };
}

export function keyState(rec: KeyRecord | undefined, bars: Bars = DEFAULT_BARS): KeyState {
  if (rec?.solid) return 'solid';
  return rec && rightOf(rec.last) >= bars.settling ? 'settling' : 'new';
}

const reverse = (id: string): string => id.split('/').reverse().join('/');

/** Whether "s/d" and "d/s" style ids name the same two keys. */
export const samePair = (a: string, b: string): boolean => a === b || a === reverse(b);

/**
 * One entry for each confused pair: the direction that is doing worse, and its last ten tries.
 * A direction never written down, as in an older save, has no tries yet.
 */
export function weakerWays(record: LearnerRecord): { id: string; tries: Verdicts }[] {
  const ways = new Map<string, { id: string; tries: Verdicts }>();
  for (const id of Object.keys(record.mixups)) {
    const pair = id.split('/').sort().join('/');
    if (ways.has(pair)) continue;
    const [one, other] = [id, reverse(id)].map((way) => ({
      id: way,
      tries: record.mixups[way] ?? [],
    })) as [{ id: string; tries: Verdicts }, { id: string; tries: Verdicts }];
    ways.set(pair, rightOf(other.tries) < rightOf(one.tries) ? other : one);
  }
  return [...ways.values()];
}

/**
 * Undirected pairs still to be sorted, e.g. ["sd", "kl"], the most swapped first. A sorted pair
 * leaves the list, and is back on it as soon as either way round stops holding.
 */
export function confusedPairs(record: LearnerRecord): string[] {
  const share = (tries: Verdicts) => (tries.length === 0 ? 0 : rightOf(tries) / tries.length);
  const swapped = (id: string) => {
    const [a, b] = id.split('/') as [Key, Key];
    const hits = (asked: Key, hit: Key) =>
      record.keys[asked]?.wrong.filter((w) => w === hit).length ?? 0;
    return hits(a, b) + hits(b, a);
  };
  return weakerWays(record)
    .filter((way) => rightOf(way.tries) < PAIR_RIGHT_NEEDED)
    .sort((a, b) => swapped(b.id) - swapped(a.id) || share(a.tries) - share(b.tries))
    .map(({ id }) => {
      const [a, b] = id.split('/') as [Key, Key];
      return (KEYS[a]?.col ?? 0) <= (KEYS[b]?.col ?? 0) ? a + b : b + a;
    });
}

/**
 * Keys weakest first: slipped, then not yet solid, then solid, each by the share of its latest
 * tries that were right. The one order in which anything names a weak key.
 */
export function byWeakness(record: LearnerRecord, keys: readonly Key[] = ALL): Key[] {
  const rank = (key: Key) => {
    const k = record.keys[key];
    const state = k?.slipped ? 0 : k?.solid ? 2 : 1;
    return state + (k?.last.length ? rightOf(k.last) / k.last.length : 0) / 2;
  };
  return [...keys].sort((a, b) => rank(a) - rank(b));
}

/** Letter keys that have been typed and are not solid, weakest first. Never space. */
export function weakKeys(record: LearnerRecord): Key[] {
  return byWeakness(record).filter((key) => {
    const k = record.keys[key];
    return key !== ' ' && k !== undefined && k.judged > 0 && !k.solid;
  });
}

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const high = sorted[mid] ?? 0;
  return sorted.length % 2 ? high : ((sorted[mid - 1] ?? high) + high) / 2;
};

/** Keys that take over `factor` times as long as this learner's usual key, slowest first. */
export function slowKeys(record: LearnerRecord, factor: number): Key[] {
  const timed = Object.entries(record.keys)
    .filter(([, k]) => k.times.length >= TIMES_NEEDED)
    .map(([key, k]) => ({ key, ms: median(k.times) }));
  const usual = median(timed.map((t) => t.ms));
  return timed
    .filter((t) => t.ms > factor * usual)
    .sort((a, b) => b.ms - a.ms)
    .map((t) => t.key);
}

/** 0..1 of the practice total. Each key fills only its own share. */
export function practiceShare(record: LearnerRecord, target = 300): number {
  const filled = ALL.reduce((sum, key) => sum + Math.min(record.keys[key]?.clean ?? 0, target), 0);
  return filled / (target * ALL.length);
}
