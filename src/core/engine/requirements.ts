/** A level's test as this run sees it: the level's own rules, plus loose ends now due. */
import type { PassRules, Phase } from '../config/types.ts';
import { samePair } from '../learner/record.ts';
import { type RequirementInput, readRequirements } from '../scorer/tests.ts';
import type { LearnerRecord, LineScore, LooseEnd, Requirement } from '../types.ts';
import { metKeys } from './order.ts';

export interface Evidence {
  record: LearnerRecord;
  lines: readonly LineScore[];
  texts: readonly string[];
  /** Runs done at this level, the one being read included. */
  runsAtLevel: number;
}

/** Practice volume. It can be made up after the last level's test has been passed. */
export const VOLUME: ReadonlySet<Requirement['kind']> = new Set(['total', 'sessions']);

export function read(
  phase: Phase,
  level: number,
  pass: PassRules,
  evidence: Evidence,
): Requirement[] {
  const input: RequirementInput = {
    pass: phase.total.required ? pass : { ...pass, total: undefined },
    record: evidence.record,
    newKeys: (phase.levels[level - 1]?.newKeys ?? []).slice(),
    metKeys: [...metKeys(phase, level), ' '],
    runLines: evidence.lines,
    runTexts: evidence.texts,
    runsAtLevel: evidence.runsAtLevel,
    bars: phase.bars,
    totalTarget: phase.total.presses,
  };
  return readRequirements(input);
}

/** Loose ends that have to be settled at this level. Some may leave the phase unfinished. */
export function dueEnds(phase: Phase, level: number, record: LearnerRecord): LooseEnd[] {
  return record.loose.filter(
    (end) => end.dueLevel <= level && !phase.mayLeaveUnfinished.includes(end.kind),
  );
}

type Grouped = 'key' | 'move' | 'pair';

/** Keys, moves and pairs still owed, as one requirement each, unless the level asks already. */
function owed(
  phase: Phase,
  level: number,
  kind: Grouped,
  ends: readonly LooseEnd[],
  evidence: Evidence,
): Requirement[] {
  const ids = ends.filter((end) => end.kind === kind).map((end) => end.id);
  if (ids.length === 0) return [];
  const missing = ids.filter((id) => !settled(phase, level, { kind, id }, evidence));
  const about = {
    key: { id: 'loose:keys', kind: 'solid', label: 'Loose keys are tied off' },
    move: { id: 'loose:moves', kind: 'moves', label: 'Loose moves are tied off' },
    pair: { id: 'loose:pairs', kind: 'pairs', label: 'Loose pairs are tied off' },
  } as const;
  return [
    {
      ...about[kind],
      have: ids.length - missing.length,
      need: ids.length,
      met: missing.length === 0,
      notEnough: false,
      missing,
    },
  ];
}

/** Whether one loose end holds up now. */
export function settled(
  phase: Phase,
  level: number,
  end: Pick<LooseEnd, 'kind' | 'id'> & { fromLevel?: number },
  evidence: Evidence,
): boolean {
  if (end.kind === 'key') return evidence.record.keys[end.id]?.solid === true;
  if (end.kind === 'move' || end.kind === 'pair') {
    const pass: PassRules = end.kind === 'move' ? { moves: 'all' } : { pairs: 'own' };
    // The weaker way round of a pair can change, so either one names it.
    const matches = (id: string) => (end.kind === 'pair' ? samePair(id, end.id) : id === end.id);
    return !read(phase, level, pass, evidence).some((r) => r.missing.some(matches));
  }
  // The rest are read off a run, so only a run at least as far on as the one that asked can say.
  const from = end.fromLevel ?? level;
  if (level < from) return false;
  const rule = phase.levels[from - 1]?.pass[end.kind];
  return read(phase, level, { [end.kind]: rule }, evidence).every((r) => r.met);
}

/** The test of a run at `level`. `ends` are the loose ends that have to hold up too. */
export function requirementsFor(
  phase: Phase,
  level: number,
  pass: PassRules,
  ends: readonly LooseEnd[],
  evidence: Evidence,
): Requirement[] {
  const rules: PassRules = { ...pass };
  for (const { kind, fromLevel } of ends) {
    if (kind === 'key' || kind === 'move' || kind === 'pair') continue;
    Object.assign(rules, { [kind]: rules[kind] ?? phase.levels[fromLevel - 1]?.pass[kind] });
  }
  return [
    ...read(phase, level, rules, evidence),
    ...(rules.solid === 'all' ? [] : owed(phase, level, 'key', ends, evidence)),
    ...(rules.moves === 'all' ? [] : owed(phase, level, 'move', ends, evidence)),
    ...(rules.pairs === 'own' ? [] : owed(phase, level, 'pair', ends, evidence)),
  ];
}
