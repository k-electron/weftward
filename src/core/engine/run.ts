/**
 * One crossing. Each line is decided only after the last one has been typed. Times come in with the
 * presses and the screen says what time it is, so there are no clocks or timers here.
 */
import type { Layer, Level, PassRules, Phase, Settings } from '../config/types.ts';
import { generateLine } from '../generator/index.ts';
import { applyLine, keyState, weakerWays } from '../learner/record.ts';
import { createLineScorer } from '../scorer/line.ts';
import { isOffHome, runShare, wordsPerMinute } from '../scorer/measures.ts';
import type {
  HelpCue,
  LearnerRecord,
  LinePlan,
  LineScore,
  LineScorer,
  Press,
  PressReply,
  Requirement,
  Run,
  RunOptions,
  RunSummary,
} from '../types.ts';
import { createHelp, usualTime } from './help.ts';
import { metKeys, orderLine } from './order.ts';
import { lineSettings, planDiffers, planRun, stepAt } from './plan.ts';
import { conclude, holding, type Progress, type RunFacts } from './progress.ts';
import { dueEnds, requirementsFor, VOLUME } from './requirements.ts';
import { sittingAt, untouched, waitsForRest } from './rest.ts';
import { isleToRaise, starGate } from './stars.ts';

export interface EngineOptions extends RunOptions {
  /** A caller's own settings for the next line, laid over everything else. */
  outside?: (line: number) => Layer;
}

const COLD_LINES = 3;
const HOUR = 3_600_000;

interface Choice {
  level: number;
  mode: RunSummary['mode'];
  /** Practice the engine chose because the learner's level is waiting for stars. */
  forStars: boolean;
  /** The last level's test is passed and only practice is owed. */
  filling: boolean;
}

/** Read off one run alone, or asked at every level, so they don't point at an isle to practise. */
const POINTS_NOWHERE: ReadonlySet<Requirement['kind']> = new Set([
  'score',
  'pace',
  'fade',
  'runs',
  'unslipped',
  ...VOLUME,
]);

/** When the learner's level has to wait: the latest level whose test names what is missing. */
function standIn(phase: Phase, record: LearnerRecord): number {
  const level = record.level;
  const nothing = { record, lines: [], texts: [], runsAtLevel: 0 };
  const pass = (phase.levels[level - 1] as Level).pass;
  const missing = requirementsFor(phase, level, pass, dueEnds(phase, level, record), nothing)
    .filter((r) => !r.met && !POINTS_NOWHERE.has(r.kind))
    // A key that hasn't held up yet is practised where every key has to be solid.
    .map((r) => (r.kind === 'kept' ? 'solid' : r.kind));
  for (let n = level - 1; n > 0; n--) {
    const asked = (phase.levels[n - 1] as Level).pass;
    if (missing.some((kind) => kind in asked)) return n;
  }
  return Math.max(1, level - 1);
}

function chooseLevel(phase: Phase, record: LearnerRecord, options: EngineOptions): Choice {
  const { now, practiceLevel: replay } = options;
  const practice = (level: number, rest: Partial<Choice> = {}): Choice => ({
    level,
    mode: 'practice',
    forStars: false,
    filling: false,
    ...rest,
  });
  if (replay !== undefined) {
    return practice(Math.min(Math.max(1, Math.round(replay)), phase.levels.length));
  }
  if (record.checkPassed) {
    return practice(Math.max(1, phase.levels.length - 1), { filling: !record.phaseDone });
  }
  if (starGate(phase, record)) return practice(isleToRaise(phase, record), { forStars: true });
  if (waitsForRest(phase, record, now)) return practice(standIn(phase, record));
  return { level: record.level, mode: 'level', forStars: false, filling: false };
}

interface Current {
  plan: LinePlan;
  settings: Settings;
  scorer: LineScorer;
  /** Letters that have had a wrong press. */
  spoiled: Set<number>;
  /** Wrong tries at each letter, for the rescue. */
  tries: Map<number, number>;
  /** Letters the rescue has been seen to help with. Their help stays up. */
  rescued: Set<number>;
  usual: number;
  done: boolean;
}

export function startRun(phase: Phase, options: EngineOptions): Run {
  const opened = sittingAt(phase, options.record, options.now);
  const choice = chooseLevel(phase, opened, options);
  const { level, mode } = choice;
  const isle = choice.filling ? phase.levels.length : level;
  const taught = metKeys(phase, level);
  const focus = (options.focus ?? []).filter((k) => taught.includes(k));
  const definition = phase.levels[level - 1] as Level;
  const noMixups = definition.pass.pairs === 'own' && weakerWays(opened).length === 0;
  const planned = planRun(definition, mode === 'level' ? opened.failedRuns : 0, noMixups);
  // Practice owed has its own recipe. A cold start still comes first, as in any sitting.
  const plan = choice.filling ? { ...planned, steps: [phase.filling] } : planned;
  const volume = phase.levels.at(-1)?.pass;
  const pass: PassRules = choice.filling
    ? { total: volume?.total, sessions: volume?.sessions }
    : plan.pass;
  /** Cold lines a sitting that hasn't been typed in yet starts with. */
  const coldLines = (record: LearnerRecord): number =>
    definition.start && untouched(record) && Object.values(record.keys).some((k) => k.judged > 0)
      ? (definition.start.count ?? COLD_LINES)
      : 0;

  const help = createHelp(definition.newKeys);
  const lines: LineScore[] = [];
  const texts: string[] = [];
  let record = options.record;
  let working = opened;
  let current: Current | null = null;
  let firstPressAt: number | null = null;
  let coldLeft = coldLines(opened);
  let coldTyped = 0;
  /** Wall time of the latest press the screen has told us about. */
  let woke: number | null = null;
  /** When the learner last pressed, to spot a break. Null if this sitting has no press yet. */
  let lastSeen = opened.sitting === options.record.sitting ? options.record.lastPressAt : null;
  let requirements: Requirement[] | null = null;
  let result: { record: LearnerRecord; summary: RunSummary } | null = null;

  const facts = (): RunFacts => ({
    level,
    mode,
    pass,
    forStars: choice.forStars,
    filling: choice.filling,
    lines,
    texts,
  });

  function test(): Requirement[] {
    if (requirements) return requirements;
    requirements = readTest(0);
    // This crossing is one of those the level takes only once it is over.
    if (mode === 'level' && ran(requirements)) requirements = readTest(1);
    return requirements;
  }

  /** The test as it stands, with `done` more crossings at this level than the record has. */
  function readTest(done: number): Requirement[] {
    const atLevel = mode === 'level';
    const { runs, ...once } = pass;
    const read = requirementsFor(
      phase,
      level,
      atLevel ? { ...once, runs } : once,
      atLevel || choice.filling ? dueEnds(phase, phase.levels.length, working) : [],
      { record: working, lines, texts, runsAtLevel: atLevel ? working.runsAtLevel + done : 0 },
    );
    if (!atLevel) return read;
    // Loose ends not yet due wait their turn.
    const due = new Set(dueEnds(phase, level, working).map((end) => end.id));
    return read.flatMap((r) => {
      if (!r.id.startsWith('loose:')) return [r];
      const missing = r.missing.filter((id) => due.has(id));
      return r.missing.length > 0 && missing.length === 0
        ? []
        : [{ ...r, missing, met: missing.length === 0 }];
    });
  }

  /**
   * Enough lines of the level's own plan have been typed and the test is met, or the run is as long
   * as it may be.
   */
  function ran(knots: readonly Requirement[]): boolean {
    const [fewest, most] = plan.settings.lines;
    if (lines.length >= most) return true;
    // The warm-up counts towards the fewest too, but is never the whole crossing.
    if (lines.length < fewest || lines.length <= coldTyped) return false;
    const unmet = choice.filling
      ? knots.filter((r) => !r.met)
      : holding(phase, level, knots).filter((r) => r.kind !== 'runs');
    return unmet.length === 0;
  }

  const over = (): boolean => ran(test());

  /** What help to give with the letter at `at`, the level's own or the rescue of a cold line. */
  function helpAt(
    line: Pick<Current, 'settings' | 'tries' | 'rescued' | 'usual'>,
    text: string,
    at: number,
  ) {
    const key = text[at] as string;
    const { help: rules, rescue } = line.settings;
    if (!rescue) return help.directive(key, rules, working, line.usual);
    const cue: HelpCue = { key, show: 'finger and key' };
    if (line.rescued.has(at) || (line.tries.get(at) ?? 0) >= rescue.misses) {
      return { now: [cue], ifIdle: null };
    }
    return { now: [], ifIdle: { afterMs: rescue.wait * 1000, cue, sinceRight: true } };
  }

  function write(): Current {
    const index = lines.length;
    const isCold = coldLeft > 0;
    const last = lines.at(-1);
    const due = isCold
      ? { step: definition.start as NonNullable<Level['start']>, number: 0 }
      : stepAt(plan.steps, index - coldTyped);
    const { settings, why } = lineSettings(
      definition,
      plan,
      due.step,
      {
        lastClean: last && last.judged > 0 ? last.clean : null,
        handMoved: (last?.offHome ?? 0) > 0,
      },
      options.outside?.(index),
    );
    const seed = (options.seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
    const { order, why: ordered } = orderLine(phase, level, settings, working, seed, focus);
    const line = generateLine(order);
    const usual = usualTime(working);

    const reasons = [
      `Level ${level}: ${definition.name}${mode === 'practice' ? ', practice' : ''}`,
    ];
    if (choice.forStars) reasons.push('A replay for stars, to open the next isle');
    if (isCold) reasons.push('Cold start: keys you have typed, with no help');
    else if (plan.steps.length > 1) reasons.push(`Step ${due.number} of ${plan.steps.length}`);
    reasons.push(...why, ...ordered);
    if (!line.goalMet) reasons.push(`The goal “${order.goal}” gave way`);

    const helping = {
      settings,
      usual,
      tries: new Map<number, number>(),
      rescued: new Set<number>(),
    };
    return {
      plan: {
        text: line.text,
        parts: line.parts,
        index,
        display: {
          show: settings.show,
          sound: settings.sound,
          beat: settings.beat,
          say: settings.say,
        },
        cold: isCold,
        help: helpAt(helping, line.text, 0),
        why: reasons,
      },
      ...helping,
      scorer: createLineScorer(line.text, { stepIn: settings.stepIn }),
      spoiled: new Set(),
      done: false,
    };
  }

  function endLine(line: Current, t: number): LineScore {
    const score = line.scorer.finish();
    working = applyLine(working, score, line.plan.text, phase.bars);
    // Without a wall clock from the screen, the press times say how long it has been.
    working.lastPressAt = woke ?? options.now + Math.max(0, t - (firstPressAt ?? t));
    if (line.plan.cold) {
      coldLeft--;
      coldTyped++;
    }
    record = working;
    lines.push(score);
    texts.push(line.plan.text);
    requirements = null;
    line.done = true;
    return score;
  }

  function wake(now: number): LinePlan | null {
    const since = lastSeen;
    woke = lastSeen = now;
    if (result || since === null || now - since < phase.sittingGapHours * HOUR) return null;
    working = sittingAt(phase, { ...working, lastPressAt: since }, now);
    requirements = null;
    coldLeft = coldLines(working);
    if (coldLeft === 0 || !current || current.done) return null;
    current = write();
    return current.plan;
  }

  function press(p: Press): PressReply {
    if (!current) throw new Error('press() before nextLine()');
    const line = current;
    const { text } = line.plan;
    const rules = line.settings.help;
    const at = line.scorer.cursor;
    const expected = text[at] ?? '';
    const reply = line.scorer.press(p);
    const quiet: PressReply = {
      ...reply,
      help: { now: [], ifIdle: null },
      sound: false,
      handMoved: isOffHome(p.key, text),
      cleanLetter: false,
    };
    if (line.done) return quiet;
    firstPressAt ??= p.t;
    if (p.helped && line.settings.rescue) line.rescued.add(at);

    let cleanLetter = false;
    if (reply.live === 'right' && p.key === expected) {
      cleanLetter = !p.helped && !line.spoiled.has(at);
      if (!line.spoiled.has(at)) help.hit(expected, rules);
    } else if (p.key.length === 1 && expected) {
      if (reply.live === 'wrong') {
        help.miss(expected, p.key, !line.spoiled.has(at), rules, working);
      }
      line.spoiled.add(at);
      line.tries.set(at, (line.tries.get(at) ?? 0) + 1);
      // Letters typed on in the wrong place are typed again after the screen steps in.
      for (let i = reply.steppedBackTo ?? at; i < at; i++) line.spoiled.add(i);
    }

    const answer: PressReply = {
      ...quiet,
      sound: reply.live !== 'right' && line.plan.display.sound,
      cleanLetter,
    };
    if (reply.lineDone) answer.score = endLine(line, p.t);
    else answer.help = helpAt(line, text, reply.cursor);
    return answer;
  }

  function summarise(progress: Progress, completed: boolean): RunSummary {
    const after = progress.record;
    const changes: RunSummary['changes'] = [];
    const newlyKept: string[] = [];
    for (const [key, now] of Object.entries(after.keys)) {
      const before = opened.keys[key];
      const from = keyState(before, phase.bars);
      const to = keyState(now, phase.bars);
      if (from !== to) changes.push({ key, from, to });
      if (now.kept && !before?.kept) newlyKept.push(key);
    }
    const characters = texts.join('').length;
    const ms = lines.reduce((sum, line) => sum + line.duration, 0);
    const newPlanNext =
      completed &&
      mode === 'level' &&
      after.level === level &&
      planDiffers(definition, opened.failedRuns, after.failedRuns);
    const gateOpened = completed && starGate(phase, opened) && !starGate(phase, after);
    return {
      level,
      isle,
      mode,
      lines: [...lines],
      texts: [...texts],
      clean: runShare(lines, phase.stars.judged).clean,
      wpm: wordsPerMinute(characters, ms),
      requirements: progress.requirements,
      outcome: progress.outcome,
      tiedOff: progress.tiedOff,
      carried: progress.carried,
      changes,
      newlyKept,
      nextLevel: after.level,
      stars: { before: opened.stars[level] ?? 0, after: after.stars[level] ?? 0 },
      gate: completed ? starGate(phase, after) : null,
      ...(focus.length > 0 ? { focus } : {}),
      ...(newPlanNext ? { newPlanNext } : {}),
      ...(gateOpened ? { gateOpened: after.level } : {}),
    };
  }

  const warmup = coldLines(opened);
  const [fewest, most] = plan.settings.lines;

  return {
    level,
    isle,
    mode,
    length: { fewest: Math.min(Math.max(fewest, warmup + 1), most), most, warmup },
    nextLine() {
      if (result) return null;
      if (current && !current.done) return current.plan;
      if (over()) return null;
      current = write();
      return current.plan;
    },
    wake,
    press,
    requirements: test,
    record: () => record,
    finish() {
      if (result) return result;
      // Leaving early keeps what was typed, and moves nothing on.
      const completed = over();
      // A line left half typed isn't judged, but its presses still date the sitting.
      if (woke !== null && firstPressAt !== null) {
        working = { ...working, lastPressAt: woke };
        record = working;
      }
      const progress: Progress = completed
        ? conclude(phase, facts(), working)
        : {
            record,
            requirements: test(),
            outcome: 'keep going',
            tiedOff: [],
            carried: [],
          };
      record = progress.record;
      result = { record, summary: summarise(progress, completed) };
      return result;
    },
  };
}
