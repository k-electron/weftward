/**
 * Reads a level's `pass` settings into named requirements. Each one is a thing the learner can see:
 * what it asks, how far along it is, and what exactly is missing.
 */

import type { PassRules } from '../config/types.ts';
import { ALL, keyName } from '../layout.ts';
import {
  ALL_MOVES,
  type Bars,
  PAIR_RIGHT_NEEDED,
  practiceShare,
  rightOf,
  slowKeys,
  TIMES_NEEDED,
  weakerWays,
} from '../learner/record.ts';
import type { Key, LearnerRecord, LineScore, Requirement } from '../types.ts';
import { runClean, wordsPerMinute } from './measures.ts';

export type { PassRules };

export interface RequirementInput {
  pass: PassRules;
  record: LearnerRecord;
  newKeys: readonly Key[];
  /** Every key brought in by this level, space included. A replay says nothing about later ones. */
  metKeys: readonly Key[];
  runLines: readonly LineScore[];
  runTexts: readonly string[];
  /** Runs done at this level, the one being read included. */
  runsAtLevel: number;
  bars: Bars;
  /** Clean presses wanted on each key. */
  totalTarget: number;
}

const MOVE_TRIES_NEEDED = 3;
const NOTICED_NEEDED = 8;
const SKILL_WINDOW = 10;
const NOTICING_WAIVED_AT = 0.95;
/** Fewer judged presses than this say nothing about a run. */
const RUN_PRESSES_NEEDED = 20;

/** As it opens a label. */
const name = (key: Key) => keyName(key).replace(/^./, (first) => first.toUpperCase());
const percent = (share: number) => Math.floor(share * 100 + 1e-9);
const listed = new Intl.ListFormat('en-GB', { type: 'conjunction' });

function make(
  kind: Requirement['kind'],
  label: string,
  have: number,
  need: number,
  rest: Partial<Requirement> = {},
): Requirement {
  return {
    id: kind,
    kind,
    label,
    have,
    need,
    met: have >= need,
    notEnough: false,
    missing: [],
    ...rest,
  };
}

/** For a count over several things: how many are done, and which are not. */
function tally(
  kind: Requirement['kind'],
  label: string,
  all: readonly string[],
  missing: string[],
  tooFew: (id: string) => boolean,
  id: string = kind,
): Requirement {
  return make(kind, label, all.length - missing.length, all.length, {
    id,
    missing,
    notEnough: missing.length > 0 && missing.every(tooFew),
  });
}

function solid({ pass, record, newKeys, bars }: RequirementInput): Requirement[] {
  const which = pass.solid;
  if (!which) return [];
  const keys = which === 'all' ? ALL : which === 'new' ? newKeys : [...which];
  const isSolid = (key: Key) => record.keys[key]?.solid === true;
  const tooFew = (key: Key) => (record.keys[key]?.last.length ?? 0) < bars.of;

  if (which === 'all') {
    const missing = keys.filter((k) => !isSolid(k));
    return [tally('solid', 'Every key is solid', keys, missing, tooFew, 'solid:all')];
  }
  return keys.map((key) => {
    const met = isSolid(key);
    const right = rightOf(record.keys[key]?.last ?? []);
    return make('solid', `${name(key)} is solid`, met ? bars.solid : right, bars.solid, {
      id: `solid:${key}`,
      met,
      notEnough: !met && tooFew(key),
      missing: met ? [] : [key],
    });
  });
}

function unslipped({ pass, record, newKeys, metKeys, bars }: RequirementInput): Requirement[] {
  if (!pass.unslipped || pass.unslipped === 'none') return [];
  const older = pass.unslipped === 'old';
  const keys = metKeys.filter(
    (key) => (record.keys[key]?.judged ?? 0) > 0 && !(older && newKeys.includes(key)),
  );
  if (keys.length === 0) return [];
  const missing = keys.filter((key) => record.keys[key]?.slipped);
  const label = older ? 'No older key has slipped' : 'No key has slipped';
  if (missing.length === 0) return [tally('unslipped', label, keys, missing, () => false)];
  // Name what slipped and how to win it back: it is solid again at the same bar as before.
  const names = listed.format(missing.map(name));
  const how = `get ${bars.solid} of ${missing.length === 1 ? 'its' : 'their'} last ${bars.of} right`;
  const worst = Math.min(...missing.map((key) => rightOf(record.keys[key]?.last ?? [])));
  return [
    make('unslipped', `${names} slipped: ${how}`, worst, bars.solid, { met: false, missing }),
  ];
}

function even({ pass, record }: RequirementInput): Requirement[] {
  if (pass.even === undefined) return [];
  const untimed = ALL.filter((key) => (record.keys[key]?.times.length ?? 0) < TIMES_NEEDED);
  const slow = slowKeys(record, pass.even);
  const missing = ALL.filter((key) => untimed.includes(key) || slow.includes(key));
  const label = 'Every key comes about as easily as the rest';
  return [tally('even', label, ALL, missing, (key) => untimed.includes(key))];
}

function moves({ pass, record }: RequirementInput): Requirement[] {
  if (pass.moves !== 'all') return [];
  const tries = (id: string) => record.moves[id] ?? [];
  const untried = ALL_MOVES.filter((id) => tries(id).length < MOVE_TRIES_NEEDED);
  // Right half the time or less: 5 of the last 10.
  const shaky = ALL_MOVES.filter((id) => {
    const t = tries(id);
    return t.length >= MOVE_TRIES_NEEDED && rightOf(t) * 2 <= t.length;
  });
  return [
    tally('moves', 'Every same-hand move tried', ALL_MOVES, untried, () => true, 'moves:tried'),
    tally('moves', 'No same-hand move is shaky', ALL_MOVES, shaky, () => false, 'moves:steady'),
  ];
}

function pairs({ pass, record }: RequirementInput): Requirement[] {
  if (pass.pairs !== 'own') return [];
  // Both ways round have to hold, so the meter follows the weaker way of each pair.
  const ways = weakerWays(record);
  const short = ways.filter((way) => rightOf(way.tries) < PAIR_RIGHT_NEEDED);
  const right = ways.reduce((sum, way) => sum + Math.min(rightOf(way.tries), PAIR_RIGHT_NEEDED), 0);
  return [
    make('pairs', 'Your mixed-up keys are sorted', right, ways.length * PAIR_RIGHT_NEEDED, {
      missing: short.map((way) => way.id),
      notEnough: short.length > 0 && short.every((way) => way.tries.length < SKILL_WINDOW),
    }),
  ];
}

function noticed({ pass, record, runLines }: RequirementInput): Requirement[] {
  if (!pass.noticed) return [];
  const { clean, judged } = runClean(runLines);
  const waived = judged >= RUN_PRESSES_NEEDED && clean >= NOTICING_WAIVED_AT;
  const quick = rightOf(record.noticed);
  const met = waived || quick >= NOTICED_NEEDED;
  return [
    make('noticed', 'You catch a slip within two presses', quick, NOTICED_NEEDED, {
      met,
      notEnough: !met && record.noticed.length < SKILL_WINDOW,
    }),
  ];
}

function score({ pass, runLines }: RequirementInput): Requirement[] {
  if (pass.score === undefined) return [];
  const { clean, judged } = runClean(runLines);
  const tooFew = judged < RUN_PRESSES_NEEDED;
  const need = percent(pass.score);
  return [
    make('score', `${need} in 100 right first time`, judged ? percent(clean) : 0, need, {
      met: !tooFew && clean >= pass.score,
      notEnough: tooFew,
    }),
  ];
}

function pace({ pass, runLines, runTexts }: RequirementInput): Requirement[] {
  if (pass.pace === undefined) return [];
  const characters = runTexts.slice(0, runLines.length).join('').length;
  const ms = runLines.reduce((sum, line) => sum + line.duration, 0);
  return [
    make(
      'pace',
      `${pass.pace} words a minute`,
      Math.floor(wordsPerMinute(characters, ms)),
      pass.pace,
      { notEnough: characters < RUN_PRESSES_NEEDED },
    ),
  ];
}

function fade({ pass, runLines }: RequirementInput): Requirement[] {
  if (pass.fade === undefined) return [];
  const letters = runLines.flatMap((l) => l.letters).filter((l) => l.verdict !== 'helped');
  const share = (part: typeof letters) =>
    part.filter((l) => l.verdict === 'clean').length / Math.max(1, part.length);
  const half = Math.floor(letters.length / 2);
  const first = share(letters.slice(0, half));
  const second = share(letters.slice(half));
  const tooFew = letters.length < 2 * RUN_PRESSES_NEEDED;
  return [
    make(
      'fade',
      'You stay steady to the end',
      percent(second),
      Math.max(0, percent(first - pass.fade)),
      { met: !tooFew && first - second <= pass.fade + 1e-9, notEnough: tooFew },
    ),
  ];
}

function runs({ pass, runsAtLevel }: RequirementInput): Requirement[] {
  if (pass.runs === undefined || pass.runs <= 1) return [];
  const done = Math.min(runsAtLevel, pass.runs);
  return [make('runs', `${pass.runs} crossings at this isle`, done, pass.runs)];
}

function kept({ pass, record, bars }: RequirementInput): Requirement[] {
  if (pass.kept !== 'all') return [];
  const missing = ALL.filter((key) => !record.keys[key]?.kept);
  const waiting = (key: Key) => (record.keys[key]?.sittingFirst.length ?? 0) < bars.of;
  return [tally('kept', 'Every key held up on a later visit', ALL, missing, waiting)];
}

function total({ pass, record, totalTarget }: RequirementInput): Requirement[] {
  if (pass.total === undefined) return [];
  const share = practiceShare(record, totalTarget);
  return [
    make('total', 'Enough practice on every key', percent(share / pass.total), 100, {
      met: share >= pass.total,
      missing: ALL.filter(
        (key) => (record.keys[key]?.clean ?? 0) < totalTarget * (pass.total ?? 1),
      ),
    }),
  ];
}

function sessions({ pass, record }: RequirementInput): Requirement[] {
  if (pass.sessions === undefined) return [];
  const done = Math.min(record.sitting, pass.sessions);
  const label = `Practised on ${pass.sessions} separate visits`;
  return [make('sessions', label, done, pass.sessions)];
}

const READERS = [
  solid,
  unslipped,
  even,
  moves,
  pairs,
  noticed,
  score,
  pace,
  fade,
  runs,
  kept,
  total,
  sessions,
];

export function readRequirements(input: RequirementInput): Requirement[] {
  return READERS.flatMap((read) => read(input));
}
