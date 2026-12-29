/**
 * Finds the mistakes a phase file can hide: rules nobody would ever meet, and levels whose text
 * can't do what they ask. It writes each level's longest run for made-up records and looks.
 */
import { orderLine } from '../engine/order.ts';
import { lineSettings, planRun, stepAt } from '../engine/plan.ts';
import { generateLine } from '../generator/index.ts';
import { readablePresses } from '../generator/goal.ts';
import { KEYS } from '../layout.ts';
import { newRecord } from '../learner/record.ts';
import type { GeneratedLine, Key, LearnerRecord, LineGoal } from '../types.ts';
import { ConfigError, parsePhase } from './parse.ts';
import type { Level, Phase } from './types.ts';

/** More lines than this share missing their goal means the goal can't be met. */
const GOAL_GIVES_WAY = 0.25;
const SEEDS = 4;

/** A record where `solid` keys are well known and everything else is new. */
function recordWith(phase: Phase, solid: readonly Key[], failedRuns = 0): LearnerRecord {
  const record = newRecord();
  for (const key of solid) {
    const known = record.keys[key];
    if (!known) continue;
    known.last = Array<boolean>(phase.bars.of).fill(true);
    known.solid = true;
    known.judged = known.clean = 100;
  }
  record.failedRuns = failedRuns;
  return record;
}

const keysUpTo = (phase: Phase, level: number) => [
  ' ',
  ...phase.levels.slice(0, level).flatMap((l) => l.newKeys),
];

interface Written {
  line: GeneratedLine;
  read: number;
  goal: LineGoal;
}

/** The longest run of a level, written for one record. */
function longestRun(phase: Phase, number: number, record: LearnerRecord, seed: number): Written[] {
  const level = phase.levels[number - 1] as Level;
  const plan = planRun(level, record.failedRuns, false);
  const signals = { lastClean: null, handMoved: false };
  return Array.from({ length: plan.settings.lines[1] }, (_, i) => {
    const { settings } = lineSettings(level, plan, stepAt(plan.steps, i).step, signals);
    const { order } = orderLine(phase, number, settings, record, seed * 100 + i);
    return { line: generateLine(order), read: order.read, goal: order.goal };
  });
}

/** Level `number` asks for keys to be solid: does one run give each of them enough presses? */
function tooShort(phase: Phase, number: number): string[] {
  const level = phase.levels[number - 1] as Level;
  const { solid } = level.pass;
  if (!solid) return [];
  const asked =
    solid === 'all' ? keysUpTo(phase, number) : solid === 'new' ? level.newKeys : [...solid];
  const before = keysUpTo(phase, number - 1).filter((key) => !level.newKeys.includes(key));
  const text = longestRun(phase, number, recordWith(phase, before), 1)
    .map((w) => w.line.text)
    .join(' ');
  return asked.flatMap((key) => {
    const given = text.split(key).length - 1;
    if (given >= phase.bars.of) return [];
    const name = key === ' ' ? 'space' : (KEYS[key]?.label ?? key);
    return [
      `level ${number}: it asks for ${phase.bars.of} presses of ${name}, and its longest run gives ${given}`,
    ];
  });
}

/** For a learner who knows every key so far: is there anything to read, and is the goal met? */
function textProblems(phase: Phase, number: number): string[] {
  const record = recordWith(phase, keysUpTo(phase, number));
  // Two mix-ups, so a level built on them has something to work with.
  const met = keysUpTo(phase, number);
  if (met.includes('s') && met.includes('d')) record.mixups['s/d'] = [];
  if (met.includes('k') && met.includes('l')) record.mixups['k/l'] = [];
  const lines = Array.from({ length: SEEDS }, (_, i) =>
    longestRun(phase, number, record, i + 1),
  ).flat();

  const problems: string[] = [];
  const reading = lines.filter((w) => w.read > 0);
  if (reading.length > 0 && reading.every((w) => readablePresses(w.line.parts) === 0)) {
    const share = Math.round(Math.max(...reading.map((w) => w.read)) * 100);
    problems.push(
      `level ${number}: it asks for ${share}% readable text, and nothing readable fits its keys`,
    );
    return problems;
  }
  const goals = lines.filter((w) => w.goal !== 'none');
  const missed = goals.filter((w) => !w.line.goalMet);
  if (missed.length > goals.length * GOAL_GIVES_WAY) {
    problems.push(
      `level ${number}: the goal “${missed[0]?.goal}” gave way in ${missed.length} of ${goals.length} lines`,
    );
  }
  return problems;
}

/** Rules that could never take effect. */
function neverHappens(phase: Phase, number: number): string[] {
  const level = phase.levels[number - 1] as Level;
  const problems: string[] = [];
  for (const { after, set } of level.when.stuck) {
    if (level.carryAfter !== null && after >= level.carryAfter && Object.keys(set).length > 0) {
      problems.push(
        `level ${number}: the change after ${after} failed runs never happens, because the learner moves on after ${level.carryAfter}`,
      );
    }
  }
  const most = (phase.stars.fine > 0 ? 3 : 2) * (number - 1);
  if (level.needsStars > most) {
    problems.push(
      `level ${number}: it needs ${level.needsStars} stars, and the levels below can give ${most} at most`,
    );
  }
  return problems;
}

export function checkPhase(phase: Phase): string[] {
  return phase.levels.flatMap((_, i) => [
    ...neverHappens(phase, i + 1),
    ...tooShort(phase, i + 1),
    ...textProblems(phase, i + 1),
  ]);
}

/** Everything wrong with the text of a phase file, or nothing. */
export function checkText(text: string): string[] {
  try {
    return checkPhase(parsePhase(text));
  } catch (error) {
    if (error instanceof ConfigError) return error.problems;
    throw error;
  }
}
