/**
 * Stacks the settings in one fixed order: defaults and level (already one in the file), a change of
 * plan, the step, then reactions to the last line, then anything handed in from outside.
 */
import { apply } from '../config/apply.ts';
import type { Layer, Level, PassRules, Settings, Step } from '../config/types.ts';

/** What holds for a whole run. */
export interface Plan {
  settings: Settings;
  steps: Step[];
  pass: PassRules;
  why: string[];
}

export function planRun(level: Level, failedRuns: number, noMixups: boolean): Plan {
  let settings = level.settings;
  let steps = level.steps;
  let pass = level.pass;
  const why: string[] = [];
  const change = (layer: Layer, reason: string) => {
    settings = apply(settings, layer);
    steps = layer.steps ?? steps;
    pass = { ...pass, ...layer.pass };
    why.push(reason);
  };
  for (const { after, set } of level.when.stuck) {
    if (failedRuns < after || Object.keys(set).length === 0) continue;
    change(set, `A change of plan after ${after} ${after === 1 ? 'run' : 'runs'} without a pass`);
  }
  if (noMixups && Object.keys(level.when.noMixups).length > 0) {
    change(level.when.noMixups, 'No mix-ups to work on, so this is short');
  }
  return { settings, steps, pass, why };
}

/** Whether the lines are made differently after `b` failed runs than after `a`. */
export function planDiffers(level: Level, a: number, b: number): boolean {
  const made = (failedRuns: number) => {
    const { settings, steps } = planRun(level, failedRuns, false);
    return JSON.stringify([settings, steps]);
  };
  return made(a) !== made(b);
}

/** The step for the `index`th line. A step with no count lasts; if all are counted they repeat. */
export function stepAt(steps: readonly Step[], index: number): { step: Step; number: number } {
  let left = index;
  let total = 0;
  for (const [i, step] of steps.entries()) {
    if (step.count === null || left < step.count) return { step, number: i + 1 };
    left -= step.count;
    total += step.count;
  }
  return stepAt(steps, index % total);
}

export interface Signals {
  /** Share right in the last line of this run, or null before the first. */
  lastClean: number | null;
  handMoved: boolean;
}

export function lineSettings(
  level: Level,
  plan: Plan,
  step: Step,
  signals: Signals,
  outside: Layer = {},
): { settings: Settings; why: string[] } {
  let settings = apply(plan.settings, step.set);
  const why = [...plan.why];
  const { rough, handMoved } = level.when;
  if (rough && signals.lastClean !== null && signals.lastClean < rough.below) {
    settings = apply(settings, rough.set);
    why.push(`Easier: the last line was ${Math.round(signals.lastClean * 100)}% right`);
  }
  if (signals.handMoved) {
    settings = apply(settings, handMoved);
    why.push('A key beside home was pressed, so a reminder to feel for F and J');
  }
  return { settings: apply(settings, outside), why };
}
