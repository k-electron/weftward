/** The Pattern Book's sums. Pure: reads the record and the run logs, changes nothing. */
import type { RunLog } from '../../app/profile.ts';
import { ALL, HOME, KEYS, LEFT, RIGHT } from '../../core/layout.ts';
import type { Key, KeyRecord, LearnerRecord } from '../../core/types.ts';
import { BARS, PHASE, SKILL_LEVEL } from './phase.ts';

export { BARS };

export type KeyMark = 'new' | 'settling' | 'solid' | 'kept' | 'slipped';

export const MARK_LABEL: Record<KeyMark, string> = {
  new: 'New',
  settling: 'Settling',
  solid: 'Solid',
  kept: 'Kept',
  slipped: 'Slipped',
};

export const keyName = (key: string): string =>
  key === ' ' ? 'space' : (KEYS[key]?.label ?? (key.length === 1 ? key.toUpperCase() : key));

const count = (xs: readonly boolean[]): number => xs.reduce((n, x) => n + (x ? 1 : 0), 0);

export function median(xs: readonly number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

export function keyMark(rec: KeyRecord | undefined): KeyMark {
  if (!rec) return 'new';
  if (rec.slipped) return 'slipped';
  if (rec.kept) return 'kept';
  if (rec.solid) return 'solid';
  return count(rec.last) >= BARS.settling ? 'settling' : 'new';
}

export interface Hit {
  key: string;
  count: number;
}

export interface KeyStat {
  key: Key;
  mark: KeyMark;
  /** Right first time, out of the last `of` judged presses. */
  right: number;
  of: number;
  /** Clean presses ever, towards the phase total. */
  total: number;
  judged: number;
  strip: boolean[];
  /** What was pressed instead, most often first. */
  hits: Hit[];
  /** Median time to find it, when there is enough to say. */
  usualMs: number | null;
}

/** Fewer timed presses than this and one hesitation could be the whole story. */
const MIN_TIMES = 6;

function hitsOf(wrong: readonly (string | null)[]): Hit[] {
  const by = new Map<string, number>();
  for (const w of wrong) if (w !== null) by.set(w, (by.get(w) ?? 0) + 1);
  return [...by].map(([key, n]) => ({ key, count: n })).sort((a, b) => b.count - a.count);
}

export function keyStat(record: LearnerRecord, key: Key): KeyStat {
  const rec = record.keys[key];
  return {
    key,
    mark: keyMark(rec),
    right: rec ? count(rec.last) : 0,
    of: rec?.last.length ?? 0,
    total: rec?.clean ?? 0,
    judged: rec?.judged ?? 0,
    strip: rec?.last.slice(-BARS.of) ?? [],
    hits: rec ? hitsOf(rec.wrong) : [],
    usualMs: rec && rec.times.length >= MIN_TIMES ? median(rec.times) : null,
  };
}

export const keyStats = (record: LearnerRecord): KeyStat[] => ALL.map((k) => keyStat(record, k));

/** This key's usual time over the usual time of the other letter keys. Above 1 is slower. */
export function findingRatio(record: LearnerRecord, key: Key): number | null {
  const mine = keyStat(record, key).usualMs;
  if (mine === null || key === ' ') return null;
  const others = HOME.filter((k) => k !== key)
    .map((k) => keyStat(record, k).usualMs)
    .filter((ms): ms is number => ms !== null);
  const usual = others.length >= 3 ? median(others) : null;
  return usual ? mine / usual : null;
}

export interface SittingShare {
  sitting: number;
  clean: number;
  judged: number;
}

/** One key's share of clean presses in each sitting, oldest first. */
export function keyTrend(runs: readonly RunLog[], key: Key): SittingShare[] {
  const by = new Map<number, SittingShare>();
  for (const run of runs) {
    const [clean, missed] = run.keys[key] ?? [0, 0];
    if (!clean && !missed) continue;
    const s = by.get(run.sitting) ?? { sitting: run.sitting, clean: 0, judged: 0 };
    s.clean += clean;
    s.judged += clean + missed;
    by.set(run.sitting, s);
  }
  return [...by.values()].sort((a, b) => a.sitting - b.sitting);
}

export interface Confusion {
  asked: Key;
  hit: string;
  count: number;
  /** Judged presses of the asked key in the same window. */
  of: number;
}

export interface Rough {
  key: Key;
  right: number;
  of: number;
}

/** Keys still counted as solid that have missed a lot lately, roughest first. */
export function roughKeys(record: LearnerRecord): Rough[] {
  const of = BARS.settling;
  const rough = ALL.flatMap((key) => {
    const rec = record.keys[key];
    const recent = rec?.solid ? rec.last.slice(-of) : [];
    const right = recent.filter(Boolean).length;
    // As many misses as would put the solid bar out of reach.
    return recent.length === of && of - right > BARS.of - BARS.solid ? [{ key, right, of }] : [];
  });
  return rough.sort((a, b) => a.right - b.right);
}

export const roughKey = (record: LearnerRecord): Rough | null => roughKeys(record)[0] ?? null;

/** Wrong key for asked key over each key's last 20, the same window the core judges by. */
export function confusions(record: LearnerRecord): Confusion[] {
  return keyStats(record)
    .flatMap((s) => s.hits.map((h) => ({ asked: s.key, hit: h.key, count: h.count, of: s.of })))
    .sort((a, b) => b.count - a.count);
}

export interface Move {
  from: Key;
  to: Key;
  right: number;
  tries: number;
}

export type MoveMark = 'untried' | 'early' | 'good' | 'fair' | 'weak';

export function moveMark(m: Move): MoveMark {
  if (!m.tries) return 'untried';
  if (m.tries < 5) return 'early';
  const share = m.right / m.tries;
  if (share >= BARS.skillPass / BARS.skillOf) return 'good';
  return share <= 0.5 ? 'weak' : 'fair';
}

export function move(record: LearnerRecord, from: Key, to: Key): Move {
  const v = record.moves[`${from}>${to}`] ?? [];
  return { from, to, right: count(v), tries: v.length };
}

/** The twelve moves between two different fingers of one hand, for each hand. */
export function handMoves(record: LearnerRecord, hand: 'left' | 'right'): Move[] {
  const keys = hand === 'left' ? LEFT : RIGHT;
  return keys.flatMap((from) =>
    keys.filter((to) => to !== from).map((to) => move(record, from, to)),
  );
}

export interface CrossingPoint {
  at: number;
  sitting: number;
  level: number;
  practice: boolean;
  clean: number;
  presses: number;
  wpm: number;
  newSitting: boolean;
}

/** Enough of the run was typed without help for its share right to mean something. */
export function toldApart(run: RunLog): boolean {
  let judged = 0;
  let typed = 0;
  for (const [clean, missed, helped] of Object.values(run.keys)) {
    judged += clean + missed;
    typed += clean + missed + helped;
  }
  return judged >= PHASE.stars.judged * typed - 1e-9;
}

export function crossingSeries(runs: readonly RunLog[], most = 60): CrossingPoint[] {
  const shown = runs.slice(-most);
  return shown.map((r, i) => ({
    at: r.at,
    sitting: r.sitting,
    level: r.level,
    practice: r.mode === 'practice',
    clean: r.clean,
    presses: r.presses,
    wpm: r.wpm,
    newSitting: i === 0 || shown[i - 1]?.sitting !== r.sitting,
  }));
}

/** Pace is only talked about once a level asks for one. */
export const paceOpen = (record: LearnerRecord): boolean =>
  record.level >= SKILL_LEVEL.pace || record.phaseDone;

export const paceSeries = (runs: readonly RunLog[]): CrossingPoint[] =>
  crossingSeries(runs.filter((r) => r.level >= SKILL_LEVEL.pace && r.mode === 'level'));

export interface MissEndings {
  /** Stopped straight away. */
  atOnce: number;
  /** Got back within two presses. */
  soon: number;
  later: number;
  total: number;
}

export function missEndings(runs: readonly RunLog[], most = 20): MissEndings {
  const sum = { atOnce: 0, soon: 0, later: 0, total: 0 };
  for (const run of runs.slice(-most)) {
    const [caught, all] = run.noticed;
    const atOnce = run.atOnce ?? 0;
    sum.atOnce += atOnce;
    sum.soon += caught - atOnce;
    sum.later += all - caught;
    sum.total += all;
  }
  return sum;
}

export interface FingerPair {
  finger: 'little' | 'ring' | 'middle' | 'index';
  left: KeyStat;
  right: KeyStat;
}

export function fingerPairs(record: LearnerRecord): FingerPair[] {
  const pairs = [
    ['little', 'a', ';'],
    ['ring', 's', 'l'],
    ['middle', 'd', 'k'],
    ['index', 'f', 'j'],
  ] as const;
  return pairs.map(([finger, l, r]) => ({
    finger,
    left: keyStat(record, l),
    right: keyStat(record, r),
  }));
}

export interface HandShare {
  right: number;
  of: number;
}

export function handShare(record: LearnerRecord, keys: readonly Key[]): HandShare {
  const stats = keys.map((k) => keyStat(record, k));
  return {
    right: stats.reduce((n, s) => n + s.right, 0),
    of: stats.reduce((n, s) => n + s.of, 0),
  };
}

export interface Progress {
  solid: number;
  kept: number;
  /** Clean presses counted towards the total, each key capped at its share. */
  practice: number;
  practiceNeed: number;
}

export function phaseProgress(record: LearnerRecord): Progress {
  const stats = keyStats(record);
  return {
    solid: stats.filter((s) => s.mark === 'solid' || s.mark === 'kept').length,
    kept: stats.filter((s) => record.keys[s.key]?.kept).length,
    practice: stats.reduce((n, s) => n + Math.min(s.total, BARS.total), 0),
    practiceNeed: BARS.total * stats.length,
  };
}

export const share = (right: number, of: number): number => (of ? right / of : 0);
export const percent = (x: number): string => `${Math.round(x * 100)}%`;

/** The bottom of a share axis: a clean step below the lowest point, so small changes still show. */
export const shareFloor = (values: readonly number[]): number =>
  Math.max(0, Math.floor((Math.min(1, ...values) - 0.05) * 5) / 5);
