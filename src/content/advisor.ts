/**
 * Bobbin, the brass spool-bird. Tips are data; `pickTip` chooses one, or none.
 * Append the returned id to `GameSave.tips`: cooldowns are counted from that list.
 */
import { planDiffers } from '../core/engine/plan.ts';
import { ALL, keyName } from '../core/layout.ts';
import { byWeakness, confusedPairs } from '../core/learner/record.ts';
import type { Key, LearnerRecord, LineScore, RunSummary, StarGate } from '../core/types.ts';
import type { GameSave } from '../game/types.ts';
import { isleFor } from './isles.ts';
import { healthy, keyTruth } from './keytruth.ts';
import { introLevel, PHASE, SKILL_LEVEL } from './phase.ts';
import { strandFor } from './strands.ts';

export type TipTrigger = 'before' | 'line' | 'results' | 'market' | 'return';

export interface TipContext {
  trigger: TipTrigger;
  record: LearnerRecord;
  /** The isle being crossed. In practice it isn't the one the learner has reached. */
  isle?: number;
  game: Pick<GameSave, 'tips' | 'dust'>;
  /** The crossing just ended. */
  summary?: RunSummary;
  /** The line just typed. */
  line?: LineScore;
  /** For a newcomer, who has enough to meet: only a change of plan is explained. */
  quiet?: boolean;
  /** Keys praised on the same screen, which no tip may then fault. */
  praised?: readonly Key[];
  /** Epoch ms. */
  now: number;
  seed: number;
}

/** What a signal found, to be dropped into the line. */
type Slots = Record<string, string>;

const HOUR = 60 * 60 * 1000;
const SITTING = PHASE.sittingGapHours * HOUR;
/** Clean presses each key needs. */
const TOTAL = PHASE.total.presses;
const DAY = 24 * HOUR;

/** A line has asked for this key. Nothing is said about one the learner hasn't met. */
const met = (record: LearnerRecord, key: Key): boolean => (record.keys[key]?.judged ?? 0) > 0;

function keySlots(key: Key, suffix = ''): Slots {
  return { [`key${suffix}`]: keyName(key), [`finger${suffix}`]: strandFor(key)?.finger ?? '' };
}

/** The key furthest from the practice total, once every key has been met. */
function lowestKey(record: LearnerRecord): { key: Key; left: number } | null {
  const keys = Object.entries(record.keys);
  if (keys.length < ALL.length) return null;
  const [key, { clean }] = keys.reduce((low, next) => (next[1].clean < low[1].clean ? next : low));
  return clean < TOTAL ? { key, left: TOTAL - clean } : null;
}

/** The passed isle below a closed gate with the most stars still to win. */
function gateSlots(record: LearnerRecord, gate: StarGate): Slots | null {
  const stars = (level: number) => record.stars[level] ?? 0;
  const [weakest] = record.passed
    .filter((level) => level < gate.level && stars(level) < 3)
    .sort((a, b) => stars(a) - stars(b));
  const isle = weakest === undefined ? null : isleFor(weakest);
  if (!isle) return null;
  return { isle: isle.name, gate: String(gate.level), left: String(gate.need - gate.have) };
}

const SIGNALS = {
  'gate-close': ({ record, summary }) => {
    const gate = summary?.gate;
    return gate && gate.need - gate.have <= 2 ? gateSlots(record, gate) : null;
  },
  'gate-closed': ({ record, summary }) => (summary?.gate ? gateSlots(record, summary.gate) : null),
  // Failed runs belong to the isle reached, so they say nothing about practice elsewhere.
  stuck: ({ record, isle = record.level }) =>
    record.failedRuns >= 2 && isle === record.level ? {} : null,
  // The plan in hand differs from the one this isle started with.
  'new-plan': ({ record, isle = record.level }) => {
    const level = PHASE.levels[isle - 1];
    return level && isle === record.level && planDiffers(level, 0, record.failedRuns) ? {} : null;
  },
  'new-plan-next': ({ summary }) => (summary?.newPlanNext ? {} : null),
  away: ({ record, now }) =>
    record.lastPressAt > 0 && now - record.lastPressAt >= DAY ? {} : null,
  'long-sitting': ({ record, now }) =>
    record.runsThisSitting >= 4 && now - record.lastPressAt < SITTING ? {} : null,
  'hand-moved': ({ line, summary }) =>
    (line ? [line] : (summary?.lines ?? [])).some((l) => l.offHome > 0) ? {} : null,
  'clean-line': ({ line }) => (line && line.judged > 0 && line.clean === 1 ? {} : null),
  'rough-line': ({ line }) => (line && line.clean < 0.7 ? {} : null),
  'clean-run': ({ summary }) => (summary && summary.clean >= 0.95 ? {} : null),
  'not-enough': ({ summary }) =>
    summary?.requirements.some((r) => !r.met && r.notEnough) ? {} : null,
  carried: ({ summary }) => (summary?.carried.length ? {} : null),
  'tied-off': ({ summary }) => (summary?.tiedOff.length ? {} : null),
  // A replay, that is. Filling the last isle's total is not one to the player.
  practice: ({ summary }) =>
    summary?.mode === 'practice' && summary.isle === summary.level ? {} : null,
  'no-dust': ({ game }) => (game.dust === 0 ? {} : null),
  // Praise is only for a key that is still in good shape by the end.
  'new-solid': ({ record, summary }) => {
    const change = summary?.changes.find(
      (c) => c.to === 'solid' && healthy(keyTruth(record.keys[c.key])),
    );
    return change ? keySlots(change.key) : null;
  },
  'new-kept': ({ record, summary }) => {
    const key = summary?.newlyKept.find((k) => healthy(keyTruth(record.keys[k])));
    return key === undefined ? null : keySlots(key);
  },
  slipped: ({ record, praised }) => {
    const hit = byWeakness(record).find(
      (key) => keyTruth(record.keys[key]).standing === 'slipped' && !praised?.includes(key),
    );
    return hit === undefined ? null : keySlots(hit);
  },
  mixup: ({ record, praised }) => {
    // Only pairs the game still counts as unsorted, the most swapped first.
    for (const [a = '', b = ''] of confusedPairs(record)) {
      const missed = (asked: Key, hit: Key) =>
        record.mixups[`${asked}/${hit}`]?.filter((right) => !right).length ?? 0;
      const [asked, pressed] = missed(b, a) > missed(a, b) ? [b, a] : [a, b];
      if (missed(asked, pressed) < 2 || !met(record, asked) || !met(record, pressed)) continue;
      if (praised?.includes(asked) || praised?.includes(pressed)) continue;
      return { ...keySlots(asked), ...keySlots(pressed, '2') };
    }
    return null;
  },
  // A solid key is never called short of anything.
  'little-behind': ({ record, praised }) => {
    for (const little of ['a', ';']) {
      const mine = record.keys[little];
      const others = Object.entries(record.keys).filter(([key]) => key !== little);
      if (!mine || mine.solid || !met(record, little) || others.length === 0) continue;
      if (praised?.includes(little)) continue;
      const usual = others.reduce((sum, [, k]) => sum + k.clean, 0) / others.length;
      if (usual >= 30 && mine.clean < usual * 0.85) return keySlots(little);
    }
    return null;
  },
  'slow-notice': ({ record }) => {
    const seen = record.noticed.length;
    return seen >= 5 && record.noticed.filter(Boolean).length < seen * 0.8 ? {} : null;
  },
  'near-total': ({ record }) => {
    const low = record.level >= PHASE.levels.length ? lowestKey(record) : null;
    return low && low.left <= 60
      ? { ...keySlots(low.key), left: String(low.left), total: String(TOTAL) }
      : null;
  },
  'total-owed': ({ record }) => {
    const low = record.checkPassed && !record.phaseDone ? lowestKey(record) : null;
    return low ? { ...keySlots(low.key), total: String(TOTAL) } : null;
  },
} satisfies Record<string, (context: TipContext) => Slots | null>;

export type TipSignal = keyof typeof SIGNALS;

/** Said to someone stuck even before Bobbin has been brought in. */
const STUCK_SIGNALS: ReadonlySet<TipSignal> = new Set(['stuck', 'new-plan', 'new-plan-next']);

export interface TipCondition {
  signal?: TipSignal;
  /** Inclusive. */
  levels?: [number, number];
  outcome?: RunSummary['outcome'];
}

export interface Tip {
  id: string;
  trigger: TipTrigger;
  when: TipCondition;
  /** Higher wins. */
  priority: number;
  /** How many other tips must be shown before this one can come back. */
  cooldown: number;
  text: string;
}

/** The trigger is the middle of the id: `bob-<trigger>-<name>`. */
function tip(
  id: string,
  priority: number,
  cooldown: number,
  when: TipCondition,
  text: string,
): Tip {
  const trigger = id.split('-')[1] as TipTrigger;
  return { id, trigger, when, priority, cooldown, text };
}

const at = (level: number): TipCondition => ({ levels: [level, level] });

/** The isles the tips are about, by what happens there. */
const HOME_KEYS = introLevel('f');
const MIDDLE = introLevel('d');
const RING = introLevel('s');
const LITTLE = introLevel('a');
const { even: ANY, moves: ONE_HAND, mixups: MIXUPS, noticed: EYES_UP } = SKILL_LEVEL;
const { pace: STEADY, check: CHECK } = SKILL_LEVEL;

export const TIPS: readonly Tip[] = [
  // ---- before a crossing
  tip('bob-before-bumps', 10, 8, {}, 'Feel for F and J. They have not moved. I checked.'),
  tip(
    'bob-before-shoulders',
    10,
    10,
    {},
    'Check your shoulders. Mine would be up by now, if I had any.',
  ),
  tip('bob-before-moths', 10, 10, {}, 'The moths will wait. They are very good at it.'),
  tip(
    'bob-before-home',
    30,
    8,
    at(HOME_KEYS),
    'Find the bumps first. Try it with your eyes shut, for style.',
  ),
  tip(
    'bob-before-middle',
    30,
    8,
    at(MIDDLE),
    'D and K live next door to the bumps. Send the middle fingers round.',
  ),
  tip(
    'bob-before-ring',
    30,
    8,
    at(RING),
    'The ring fingers are not keen. Go gently and they come round.',
  ),
  tip(
    'bob-before-little',
    30,
    8,
    at(LITTLE),
    'Little fingers today. Small does not mean optional.',
  ),
  tip(
    'bob-before-any',
    30,
    8,
    at(ANY),
    'No pattern this time. Type what is there, not what you hoped.',
  ),
  tip(
    'bob-before-onehand',
    30,
    8,
    at(ONE_HAND),
    'One hand works while the other has a nice sit down. Leave it on its keys.',
  ),
  tip(
    'bob-before-mixups',
    30,
    8,
    at(MIXUPS),
    'This text is made from your own mix-ups. I made it with care.',
  ),
  tip(
    'bob-before-eyesup',
    30,
    8,
    at(EYES_UP),
    'Misses are quiet from here. You will want to be looking.',
  ),
  tip(
    'bob-before-steady',
    30,
    8,
    at(STEADY),
    'Long lines today. Start at a pace you can finish at.',
  ),
  tip(
    'bob-before-check',
    30,
    8,
    at(CHECK),
    'No help today. You know more than you think, which is why we ask.',
  ),
  tip(
    'bob-before-rest',
    72,
    8,
    { signal: 'long-sitting' },
    "That's a fair stretch at the loom. More tomorrow beats all of it today.",
  ),
  tip(
    'bob-before-stuck-home',
    90,
    1,
    { signal: 'new-plan', levels: [HOME_KEYS, HOME_KEYS] },
    'The practice here has changed to shorter words, so you are not just doing it again.',
  ),
  tip(
    'bob-before-stuck-keys',
    90,
    1,
    { signal: 'new-plan', levels: [MIDDLE, ANY] },
    'The practice here has changed, so you are not just doing it again.',
  ),
  tip(
    'bob-before-stuck-moves',
    90,
    1,
    { signal: 'stuck', levels: [ONE_HAND, MIXUPS] },
    'Not there yet. That is allowed. Every clean letter still counts.',
  ),
  tip(
    'bob-before-stuck-check',
    90,
    1,
    { signal: 'stuck', levels: [CHECK, CHECK] },
    'No hurry with the check. Each try shows what is left, and nothing is lost.',
  ),
  tip(
    'bob-before-stuck-eyes',
    90,
    1,
    { signal: 'new-plan', levels: [EYES_UP, EYES_UP] },
    'The practice here has changed. The miss sound comes back for a few lines.',
  ),
  tip(
    'bob-before-stuck-steady',
    90,
    1,
    { signal: 'new-plan', levels: [STEADY, STEADY] },
    'The practice here has changed. Shorter lines, and no shame in them.',
  ),
  tip(
    'bob-before-slipped',
    55,
    6,
    { signal: 'slipped', levels: [HOME_KEYS, CHECK - 1] },
    '{key} has been wobbly. It gets extra turns. Use your {finger}.',
  ),
  tip(
    'bob-before-mixup',
    50,
    6,
    { signal: 'mixup' },
    '{key} and {key2} keep swapping hats. {key} is your {finger}, {key2} your {finger2}.',
  ),
  tip(
    'bob-before-behind',
    45,
    8,
    { signal: 'little-behind', levels: [LITTLE, CHECK - 1] },
    "{key} gets extra turns for now. It's a {finger} job.",
  ),
  tip(
    'bob-before-near',
    48,
    6,
    { signal: 'near-total' },
    '{key} needs {left} more clean presses to reach {total}. I have polished a bell.',
  ),
  tip(
    'bob-before-owed',
    60,
    4,
    { signal: 'total-owed' },
    'The check is passed. Only practice is owed now, mostly on {key}.',
  ),

  // ---- between lines: 12 words at most
  tip('bob-line-hand', 80, 6, { signal: 'hand-moved' }, 'A key next door. Feel for F and J.'),
  tip(
    'bob-line-hand-again',
    80,
    6,
    { signal: 'hand-moved' },
    "Find the bumps again. They're where you left them.",
  ),
  tip(
    'bob-line-rough',
    40,
    8,
    { signal: 'rough-line', levels: [HOME_KEYS, CHECK - 1] },
    'Knotty one. The next is gentler.',
  ),
  tip('bob-line-clean', 20, 9, { signal: 'clean-line' }, 'Not a thread out of place.'),
  tip(
    'bob-line-mixup',
    30,
    12,
    { signal: 'mixup', levels: [HOME_KEYS, MIXUPS] },
    '{key}: {finger}. {key2}: {finger2}.',
  ),
  tip(
    'bob-line-eyes',
    8,
    15,
    { levels: [EYES_UP, CHECK] },
    'Watch the words. They like the attention.',
  ),

  // ---- results
  tip(
    'bob-results-done',
    100,
    50,
    { outcome: 'phase done' },
    "The edge holds. I'm not crying, it's oil.",
  ),
  tip(
    'bob-results-passed',
    60,
    4,
    { outcome: 'passed' },
    'Passed. Not bad, and I mean that in the full brass sense.',
  ),
  tip(
    'bob-results-gate-close',
    89,
    2,
    { signal: 'gate-close' },
    'Stars still needed for isle {gate}: {left}. Nearly there.',
  ),
  tip(
    'bob-results-gate-isle',
    88,
    2,
    { signal: 'gate-closed' },
    'Isle {gate} wants more stars. {isle} has the most left to give.',
  ),
  tip(
    'bob-results-travels',
    85,
    2,
    { outcome: 'travels on' },
    "On we go. What's unfinished comes along as a loose end.",
  ),
  tip(
    'bob-results-keep',
    25,
    4,
    { outcome: 'keep going' },
    'Not yet. Nothing is lost, and every clean letter still counts.',
  ),
  tip(
    'bob-results-not-enough',
    58,
    5,
    { signal: 'not-enough', outcome: 'keep going' },
    'Not enough presses to say either way yet. It only means more crossings.',
  ),
  tip(
    'bob-results-stuck',
    90,
    1,
    { signal: 'new-plan-next', levels: [HOME_KEYS, ANY] },
    'Next time the practice changes, to give you another way in.',
  ),
  tip(
    'bob-results-kept',
    78,
    2,
    { signal: 'new-kept' },
    '{key} is Kept. It held up on a later visit, which is the real test.',
  ),
  tip(
    'bob-results-solid',
    68,
    2,
    { signal: 'new-solid' },
    '{key} has gone solid. It will ask for less help now.',
  ),
  tip(
    'bob-results-slipped',
    70,
    6,
    { signal: 'slipped' },
    '{key} slipped a little. The best keys do. Go gently and use your {finger}.',
  ),
  tip(
    'bob-results-mixup',
    65,
    6,
    { signal: 'mixup' },
    '{key} and {key2} traded places. Use your {finger} for {key}, your {finger2} for {key2}.',
  ),
  tip(
    'bob-results-behind',
    50,
    8,
    { signal: 'little-behind', levels: [LITTLE, CHECK] },
    'Keys out at the edge take longer. {key} will get there.',
  ),
  tip(
    'bob-results-notice',
    55,
    7,
    { signal: 'slow-notice', levels: [ANY, CHECK] },
    'A few slips ran on a while. A glance at the line catches them early.',
  ),
  tip(
    'bob-results-hand',
    75,
    6,
    { signal: 'hand-moved' },
    'A stray key turned up. Hands wander. F and J bring them home.',
  ),
  tip(
    'bob-results-carried',
    52,
    5,
    { signal: 'carried' },
    "One loose end in the bag. It'll get its turn.",
  ),
  tip('bob-results-tied', 62, 3, { signal: 'tied-off' }, 'Loose end tied. I do enjoy a tied end.'),
  tip(
    'bob-results-near',
    45,
    6,
    { signal: 'near-total' },
    '{key} is {left} clean presses short of {total}. Nearly there.',
  ),
  tip(
    'bob-results-owed',
    80,
    3,
    { signal: 'total-owed' },
    'No need to take the check again. Just practise until {key} reaches {total}.',
  ),
  tip(
    'bob-results-practice',
    35,
    8,
    { signal: 'practice' },
    'Practice still counts, every clean letter of it.',
  ),
  tip(
    'bob-results-rest',
    72,
    8,
    { signal: 'long-sitting' },
    'Several crossings in a row. A rest does some of the learning for you.',
  ),
  tip(
    'bob-results-tidy',
    40,
    8,
    { signal: 'clean-run' },
    'Very tidy. I had a speech ready for mishaps, and now look.',
  ),
  tip(
    'bob-results-days',
    12,
    15,
    {},
    "A little on several days beats a heap in one go. I didn't make that up.",
  ),

  // ---- market
  tip(
    'bob-market-firm',
    10,
    3,
    {},
    'Nothing here makes typing easier. I asked. They were very firm.',
  ),
  tip('bob-market-sail', 10, 3, {}, "A new sail won't find a key for you. It does look lovely."),
  tip(
    'bob-market-thread',
    10,
    3,
    {},
    'That dust was loose thread once. Good to see it put to use.',
  ),
  tip('bob-market-empty', 30, 5, { signal: 'no-dust' }, 'No dust just now. Looking is free.'),

  // ---- back after a day or more
  tip(
    'bob-return-cold',
    20,
    1,
    { signal: 'away' },
    'There you are. First few lines with no help, to see what stuck.',
  ),
  tip(
    'bob-return-place',
    20,
    1,
    { signal: 'away' },
    'Welcome back. I kept your place and oiled nothing.',
  ),
];

/** Line tips stay rare: none if one was among the last three shown. */
const LINE_GAP = 3;

function fill(text: string, slots: Slots): string {
  const filled = text.replace(/\{(\w+)\}/g, (_, name: string) => slots[name] ?? '');
  // A key's name can open any of the sentences.
  return filled.replace(/(^|[.?!] )([a-z])/g, (_, lead: string, first: string) =>
    lead.concat(first.toUpperCase()),
  );
}

/** The best tip for this moment, or null when Bobbin has nothing worth saying. */
export function pickTip(context: TipContext): { id: string; text: string } | null {
  const { trigger, record, game, summary, seed } = context;
  // After the end, what is said before and during a crossing is all for a beginner.
  if (record.phaseDone && (trigger === 'before' || trigger === 'line')) return null;
  if (trigger === 'line' && game.tips.slice(-LINE_GAP).some((id) => id.startsWith('bob-line-'))) {
    return null;
  }
  const level = summary?.level ?? context.isle ?? record.level;
  let best: { tip: Tip; slots: Slots }[] = [];
  for (const candidate of TIPS) {
    const { levels, outcome, signal } = candidate.when;
    if (candidate.trigger !== trigger) continue;
    if (context.quiet && !(signal && STUCK_SIGNALS.has(signal))) continue;
    if (record.phaseDone && signal === 'hand-moved') continue;
    if (levels && (level < levels[0] || level > levels[1])) continue;
    if (outcome && summary?.outcome !== outcome) continue;
    if (candidate.cooldown > 0 && game.tips.slice(-candidate.cooldown).includes(candidate.id)) {
      continue;
    }
    const slots = signal ? SIGNALS[signal](context) : {};
    if (!slots) continue;
    const top = best[0]?.tip.priority ?? Number.NEGATIVE_INFINITY;
    if (candidate.priority > top) best = [{ tip: candidate, slots }];
    else if (candidate.priority === top) best.push({ tip: candidate, slots });
  }
  const chosen = best[Math.abs(Math.trunc(seed)) % best.length];
  return chosen ? { id: chosen.tip.id, text: fill(chosen.tip.text, chosen.slots) } : null;
}
