/** The saved document: making a fresh one, and reading one that may be old, newer or damaged. */
import { PAGES } from '../content/pages.ts';
import { ALL } from '../core/layout.ts';
import { DEFAULT_BARS, newRecord } from '../core/learner/record.ts';
import type { KeyRecord, LearnerRecord, LooseEnd, Verdicts } from '../core/types.ts';
import { CHARMS, NOW_FREE, RETIRED } from '../game/charms.ts';
import { MAX_HELD } from '../game/crossing.ts';
import { FINISHES, freshVoyage, newGameSave, readByHeld, readByIsle, TOWN } from '../game/shop.ts';
import type { GameSave, LineRecord, Voyage } from '../game/types.ts';
import { PROFILE_VERSION, type Profile, type RunLog, type Settings } from './profile.ts';

export interface Prefs {
  reduceMotion: boolean;
  highContrast: boolean;
}

function defaultSettings(prefs: Prefs): Settings {
  return {
    master: 0.8,
    music: 0.5,
    sfx: 0.8,
    shake: prefs.reduceMotion ? 0 : 0.6,
    reduceMotion: prefs.reduceMotion,
    reduceFlash: prefs.reduceMotion,
    textSize: 1,
    highContrast: prefs.highContrast,
    quality: 'auto',
    softBeat: true,
  };
}

export function newProfile(now: number, prefs: Prefs): Profile {
  return {
    version: PROFILE_VERSION,
    createdAt: now,
    onboarded: false,
    learner: newRecord(),
    game: newGameSave(),
    settings: defaultSettings(prefs),
    runs: [],
  };
}

export type ReadResult =
  | { ok: true; profile: Profile }
  /** 'newer' was written by a later version of the game and must be left alone. */
  | { ok: false; reason: 'newer' | 'broken' };

/** What the First Weaver's knot cost while it was for sale. */
const KNOT_PRICE = 480;

/** One step per version: `MIGRATIONS[n]` turns a version n document into version n+1. */
const MIGRATIONS: Record<number, (doc: Obj) => Obj> = {
  // Version 2: the knot is free, so a buyer gets the dust back, once. And claims about a best need
  // the old bests. A best line was never stored: none can have beaten a whole crossing. The best
  // whole crossing on each isle is in the run logs.
  1: (doc) => {
    const { game, runs } = doc;
    if (!isObj(game) || !isNum(game.dust) || !Array.isArray(runs)) return doc;
    const back = items(game.charmsKnown, isId).includes('weavers-knot') ? KNOT_PRICE : 0;
    const topLine = runs.reduce<number>(
      (most, run) => Math.max(most, isObj(run) ? whole(run.weave) : 0),
      whole(game.bestLine),
    );
    const refund = whole(game.refund) + back;
    const isleTotal: Record<number, number> = {};
    for (const run of runs.filter(isObj)) {
      const isle = whole(run.level);
      isleTotal[isle] = Math.max(isleTotal[isle] ?? 0, whole(run.weave));
    }
    return { ...doc, game: { ...game, dust: game.dust + back, refund, topLine, isleTotal } };
  },
};

// A save can come from any file, and one wrong value can blank a screen. So every value is checked
// on the way in: what is wrong takes its default, what is unknown is left out, and lists are capped.

/** The latest moment a `Date` can hold. */
const MAX_DATE = 8.64e15;
/** Moves, mix-ups and noticing keep their last ten tries. */
const SKILL_WINDOW = 10;
const MOST = { id: 60, runs: 5000, tips: 5000, read: 500, loose: 200, label: 200, line: 400 };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isCount = (v: unknown): v is number => isNum(v) && v >= 0;
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isId = (v: unknown): v is string => typeof v === 'string' && v.length <= MOST.id;
const isKey = (v: string) => ALL.includes(v);

const num = (v: unknown, or: number, min = 0, max = Number.MAX_SAFE_INTEGER): number =>
  isNum(v) ? Math.min(max, Math.max(min, v)) : or;
const whole = (v: unknown, or = 0, min = 0, max = Number.MAX_SAFE_INTEGER): number =>
  Math.floor(num(v, or, min, max));
const flag = (v: unknown, or: boolean): boolean => (isBool(v) ? v : or);
const items = <T>(v: unknown, keep: (x: unknown) => x is T): T[] =>
  Array.isArray(v) ? v.filter(keep) : [];
const unique = <T>(list: readonly T[]): T[] => [...new Set(list)];

/** A record with only the keys we know, and only the values that read. */
function table<T>(
  v: unknown,
  known: (key: string) => boolean,
  read: (value: unknown) => T | undefined,
): Record<string, T> {
  return Object.fromEntries(
    Object.entries(isObj(v) ? v : {}).flatMap(([key, value]) => {
      const kept = known(key) ? read(value) : undefined;
      return kept === undefined ? [] : [[key, kept] as const];
    }),
  );
}

const verdicts = (v: unknown, most: number): Verdicts => items(v, isBool).slice(-most);

function keyRecord(v: unknown): KeyRecord {
  const k = isObj(v) ? v : {};
  const { of } = DEFAULT_BARS;
  return {
    last: verdicts(k.last, of),
    solid: k.solid === true,
    slipped: k.slipped === true,
    kept: k.kept === true,
    solidSitting: isCount(k.solidSitting) ? Math.floor(k.solidSitting) : null,
    sittingFirst: items(k.sittingFirst, isBool).slice(0, of),
    clean: whole(k.clean),
    judged: whole(k.judged),
    wrong: items(k.wrong, (w): w is string | null => w === null || isId(w)).slice(-of),
    times: items(k.times, isCount).slice(-of),
  };
}

/** "s>d" or "s/d", between two keys we know. */
const pairOf = (mark: '>' | '/') => (id: string) => {
  const keys = id.split(mark);
  return keys.length === 2 && keys.every(isKey);
};
const tries = (v: unknown) => (Array.isArray(v) ? verdicts(v, SKILL_WINDOW) : undefined);

const LOOSE_KINDS: readonly LooseEnd['kind'][] = [
  'key',
  'move',
  'pair',
  'noticed',
  'even',
  'pace',
  'score',
  'fade',
];

function learnerRecord(v: Obj, level: number, levels: number): LearnerRecord {
  const keys = isObj(v.keys) ? v.keys : {};
  const isLevel = (x: unknown): x is number =>
    Number.isInteger(x) && (x as number) >= 1 && (x as number) <= levels;
  const isLoose = (x: unknown): x is LooseEnd =>
    isObj(x) &&
    LOOSE_KINDS.includes(x.kind as LooseEnd['kind']) &&
    isId(x.id) &&
    (x.kind !== 'key' || isKey(x.id)) &&
    (x.kind !== 'move' || pairOf('>')(x.id)) &&
    (x.kind !== 'pair' || pairOf('/')(x.id)) &&
    isLevel(x.fromLevel) &&
    isLevel(x.dueLevel);
  return {
    keys: Object.fromEntries(ALL.map((key) => [key, keyRecord(keys[key])])),
    moves: table(v.moves, pairOf('>'), tries),
    mixups: table(v.mixups, pairOf('/'), tries),
    noticed: verdicts(v.noticed, SKILL_WINDOW),
    sitting: whole(v.sitting),
    runsThisSitting: whole(v.runsThisSitting),
    lastPressAt: num(v.lastPressAt, 0, 0, MAX_DATE),
    level,
    failedRuns: whole(v.failedRuns),
    runsAtLevel: whole(v.runsAtLevel),
    passed: unique(items(v.passed, isLevel)),
    stars: table(
      v.stars,
      (key) => isLevel(Number(key)),
      (stars) => (isNum(stars) && stars >= 1 ? whole(stars, 1, 1, 3) : undefined),
    ),
    ...(Array.isArray(v.fine) ? { fine: unique(items(v.fine, isLevel)) } : {}),
    loose: items(v.loose, isLoose).slice(0, MOST.loose),
    checkPassed: v.checkPassed === true,
    phaseDone: v.phaseDone === true,
  };
}

/** A line that doesn't read is left out: it only shows what a charm would have done. */
function lineRecord(v: unknown): LineRecord | null {
  if (!isObj(v) || !Array.isArray(v.parts)) return null;
  const { marks, tension } = v;
  const parts = v.parts.filter(isObj).filter((p) => {
    const { text, kind } = p;
    return (
      typeof text === 'string' &&
      typeof kind === 'string' &&
      text.length <= MOST.line &&
      [...text].every((c) => c === ' ' || isKey(c))
    );
  }) as unknown as LineRecord['parts'];
  const length = parts.map((p) => p.text).join(' ').length;
  const reads =
    parts.length === v.parts.length &&
    typeof marks === 'string' &&
    length <= MOST.line &&
    marks.length === length &&
    /^[chmvCH]*$/.test(marks) &&
    isCount(tension) &&
    tension >= 1;
  return reads ? { parts, marks, tension } : null;
}

function voyage(v: unknown): Voyage {
  if (!isObj(v)) return freshVoyage(0);
  const charms = unique(items(v.charms, isId).filter((id) => CHARMS.some((c) => c.id === id)));
  return {
    sitting: whole(v.sitting),
    charms: charms.slice(0, MAX_HELD),
    picked: isCount(v.picked) ? Math.floor(v.picked) : null,
    last: lineRecord(v.last),
  };
}

function gameSave(v: Obj): GameSave {
  const fresh = newGameSave();
  /** The ids we still have something for, and whatever everyone starts with. */
  const known = (
    stored: unknown,
    all: readonly { id: string }[],
    start: readonly string[] = [],
  ) => {
    const ids = new Set(all.map((item) => item.id));
    return unique([...items(stored, isId).filter((id) => ids.has(id)), ...start]);
  };
  const finishes = known(v.finishes, FINISHES, fresh.finishes);
  const worn = isObj(v.worn) ? v.worn : {};
  const wearing = (slot: 'sail' | 'hull' | 'thread') =>
    FINISHES.find((f) => f.slot === slot && f.id === worn[slot] && finishes.includes(f.id))?.id ??
    fresh.worn[slot];
  let tips = items(v.tips, isId);
  // The oldest tips are the cards shown once ever: keep one of each.
  if (tips.length > MOST.tips) {
    tips = [...unique(tips.slice(0, -MOST.tips)), ...tips.slice(-MOST.tips)];
  }
  // A charm no longer sold comes off the list, and its price goes back. So does the price of one
  // that everyone now has, once: a save with no voyage is from before then.
  const freed = isObj(v.voyage) ? {} : NOW_FREE;
  const refund = unique(items(v.charmsKnown, isId)).reduce(
    (n, id) => n + (RETIRED[id] ?? freed[id] ?? 0),
    0,
  );
  const untold = whole(v.refund) + refund;
  return {
    dust: whole(v.dust) + refund,
    ...(untold ? { refund: untold } : {}),
    charmsKnown: known(v.charmsKnown, CHARMS, fresh.charmsKnown),
    town: known(v.town, TOWN),
    finishes,
    worn: { sail: wearing('sail'), hull: wearing('hull'), thread: wearing('thread') },
    bestLine: whole(v.bestLine),
    topLine: whole(v.topLine),
    isleCross: readByHeld(v.isleCross),
    isleTotal: readByIsle(v.isleTotal),
    crossings: whole(v.crossings),
    isleLine: readByIsle(v.isleLine),
    isleRate: readByIsle(v.isleRate),
    isleMarks: readByHeld(v.isleMarks),
    isleHeld: readByHeld(v.isleHeld),
    voyage: voyage(v.voyage),
    lastOpening: known(v.lastOpening, CHARMS),
    pages: known(v.pages, PAGES),
    read: unique(items(v.read, isId)).slice(0, MOST.read),
    tips,
  };
}

function settings(v: unknown): Settings {
  const s = isObj(v) ? v : {};
  const d = defaultSettings({ reduceMotion: false, highContrast: false });
  return {
    master: num(s.master, d.master, 0, 1),
    music: num(s.music, d.music, 0, 1),
    sfx: num(s.sfx, d.sfx, 0, 1),
    shake: num(s.shake, d.shake, 0, 1),
    reduceMotion: flag(s.reduceMotion, d.reduceMotion),
    reduceFlash: flag(s.reduceFlash, d.reduceFlash),
    textSize: num(s.textSize, d.textSize, 0.85, 1.4),
    highContrast: flag(s.highContrast, d.highContrast),
    quality: s.quality === 'low' || s.quality === 'high' ? s.quality : d.quality,
    softBeat: flag(s.softBeat, true),
  };
}

/** Numbers every run log has. */
const RUN_NUMBERS = [
  'at',
  'sitting',
  'level',
  'clean',
  'wpm',
  'presses',
  'durationMs',
  'weave',
  'dust',
  'skips',
] as const;
const OUTCOMES: readonly RunLog['outcome'][] = ['passed', 'keep going', 'travels on', 'phase done'];

const isCounts = (v: unknown, length: number): boolean =>
  Array.isArray(v) && v.length === length && v.every(isCount);

/** A run log is all or nothing: the Pattern Book can't chart half of one. */
function isRunLog(v: unknown, levels: number): v is RunLog {
  if (!isObj(v) || !RUN_NUMBERS.every((name) => isCount(v[name]))) return false;
  const { at, level, clean, mode, outcome, keys, swaps, noticed, requirements } = v;
  return (
    (at as number) <= MAX_DATE &&
    Number.isInteger(level) &&
    (level as number) >= 1 &&
    (level as number) <= levels &&
    (clean as number) <= 1 &&
    (mode === 'level' || mode === 'practice') &&
    OUTCOMES.includes(outcome as RunLog['outcome']) &&
    isObj(keys) &&
    Object.values(keys).every((counts) => isCounts(counts, 4)) &&
    isObj(swaps) &&
    Object.values(swaps).every(isCount) &&
    isCounts(noticed, 2) &&
    Array.isArray(requirements) &&
    requirements.every(
      (r) => isObj(r) && isId(r.id) && isBool(r.met) && typeof r.label === 'string',
    )
  );
}

function runLog(run: RunLog): RunLog {
  const { atOnce, keys, requirements, ...rest } = run;
  return {
    ...rest,
    keys: Object.fromEntries(Object.entries(keys).filter(([key]) => isKey(key))),
    requirements: requirements
      .slice(0, MOST.id)
      .map(({ id, label, met }) => ({ id, label: label.slice(0, MOST.label), met })),
    ...(isCount(atOnce) ? { atOnce } : {}),
  };
}

/** `levels` is how many levels the phase has. */
export function readSave(raw: unknown, levels: number): ReadResult {
  const broken = { ok: false, reason: 'broken' } as const;
  if (!isObj(raw) || !Number.isInteger(raw.version) || (raw.version as number) < 1) return broken;
  let version = raw.version as number;
  if (version > PROFILE_VERSION) return { ok: false, reason: 'newer' };
  let doc = raw;
  while (version < PROFILE_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) return broken;
    doc = step(doc);
    version++;
  }

  // Too little left to be somebody's progress: better to use another copy than to repair this one.
  const { learner, game, runs } = doc;
  if (!isObj(learner) || !isObj(learner.keys) || !isObj(game) || !Array.isArray(runs))
    return broken;
  const level = Math.floor(num(learner.level, 0, 0, levels + 1));
  if (level < 1 || level > levels || !isNum(game.dust)) return broken;

  return {
    ok: true,
    profile: {
      version: PROFILE_VERSION,
      createdAt: num(doc.createdAt, 0, 0, MAX_DATE),
      onboarded: doc.onboarded === true,
      ...(doc.midCrossing === true ? { midCrossing: true } : {}),
      learner: learnerRecord(learner, level, levels),
      game: gameSave(game),
      settings: settings(doc.settings),
      runs: runs
        .filter((run) => isRunLog(run, levels))
        .slice(-MOST.runs)
        .map(runLog),
    },
  };
}
