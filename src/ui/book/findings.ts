/** "Work on this next": the few things the record can honestly point to, most useful first. */
import type { RunLog } from '../../app/profile.ts';
import { shows } from '../../content/shows.ts';
import { byWeakness } from '../../core/index.ts';
import { ALL, fingerLabel, OFF_HOME } from '../../core/layout.ts';
import type { Key, LearnerRecord } from '../../core/types.ts';
import { SOLID_RULE } from '../components/knotwords.ts';
import { sentence } from '../components/words.ts';
import {
  BARS,
  confusions,
  findingRatio,
  handMoves,
  type KeyStat,
  keyName,
  keyStats,
  moveMark,
  roughKeys,
} from './analysis.ts';
import { introLevel, PHASE, SKILL_LEVEL } from './phase.ts';

export type FindingKind =
  'total' | 'slipped' | 'weak' | 'rough' | 'mixup' | 'noticed' | 'move' | 'fade' | 'slow';

export interface Finding {
  id: string;
  kind: FindingKind;
  title: string;
  /** What the record shows. */
  evidence: string;
  /** Why it is worth the next crossing, and what to try. */
  why: string;
  keys: Key[];
  /** The level to play to work on it. */
  level: number;
}

interface Ranked extends Finding {
  score: number;
}

/** Fewer judged presses than this in all and the record is mostly noise. */
export const ENOUGH_PRESSES = 60;

export const judgedPresses = (record: LearnerRecord): number =>
  Object.values(record.keys).reduce((n, k) => n + k.judged, 0);

export const hasEvidence = (record: LearnerRecord): boolean =>
  judgedPresses(record) >= ENOUGH_PRESSES;

/** A skill has its own level once the learner has got that far; before then, the keys' level. */
const skillLevel = (record: LearnerRecord, skill: number, keys: readonly Key[]): number =>
  record.level >= skill || record.phaseDone
    ? skill
    : Math.min(record.level, Math.max(...keys.map(introLevel)));

/** "left ring finger", or just "thumb". */
const fingerWords = (key: Key): string =>
  key === ' ' ? 'thumb' : `${fingerLabel(key).toLowerCase()} finger`;

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

function hitName(hit: string): string {
  return hit === 'Backspace' || hit === 'CapsLock' ? hit : keyName(hit);
}

function keyFindings(record: LearnerRecord, stats: readonly KeyStat[]): Ranked[] {
  // The same order as anywhere else a weak key is named.
  const order = byWeakness(record);
  return stats.flatMap((s): Ranked[] => {
    const missed = s.of - s.right;
    const name = keyName(s.key);
    const slipped = s.mark === 'slipped';
    // Four misses in the window means 17 of 20 is out of reach until they roll off.
    const weak = (s.mark === 'new' || s.mark === 'settling') && missed > BARS.of - BARS.solid;
    if (!slipped && !(weak && s.of >= 8)) return [];
    const top = s.hits[0];
    const instead =
      top && top.count >= 3 ? ` You pressed ${hitName(top.key)} ${times(top.count)}.` : '';
    return [
      {
        id: `key:${s.key}`,
        kind: slipped ? 'slipped' : 'weak',
        title: slipped ? `Win back ${name}` : sentence(`${name} needs more work`),
        evidence: `Right first time on ${s.right} of its last ${s.of}.${instead}`,
        why: slipped
          ? `It was solid and has come loose. Rest your hands home and let your ${fingerWords(s.key)} find it again.`
          : `${SOLID_RULE} Go gently and use your ${fingerWords(s.key)} each time.`,
        keys: [s.key],
        level: introLevel(s.key),
        score: (slipped ? 900 : 700) - order.indexOf(s.key),
      },
    ];
  });
}

/** Keys still counted as solid that are missing a lot lately. */
function roughFindings(record: LearnerRecord): Ranked[] {
  return roughKeys(record).map((r): Ranked => {
    const name = keyName(r.key);
    return {
      id: `rough:${r.key}`,
      kind: 'rough',
      title: `Give ${name} a touch-up`,
      evidence: `Right first time on ${r.right} of its last ${r.of}.`,
      why: `It is still solid. A few careful turns will keep it so, with your ${fingerWords(r.key)}.`,
      keys: [r.key],
      level: introLevel(r.key),
      score: 600 - byWeakness(record).indexOf(r.key),
    };
  });
}

function mixupFindings(record: LearnerRecord, taken: ReadonlySet<Key>): Ranked[] {
  return confusions(record).flatMap((c): Ranked[] => {
    if (c.count < 3 || taken.has(c.asked)) return [];
    // A key of this phase that no line has asked for yet is not one to tell apart.
    if (ALL.includes(c.hit) && !record.keys[c.hit]?.judged) return [];
    const tries = record.mixups[`${c.asked}/${c.hit}`];
    // Passed since: the old misses are only still in the window.
    if (tries && tries.length >= BARS.skillOf && tries.filter(Boolean).length >= BARS.skillPass)
      return [];
    const asked = keyName(c.asked);
    const hit = hitName(c.hit);
    const drifted = OFF_HOME.includes(c.hit) || !ALL.includes(c.hit);
    return [
      {
        id: `mixup:${c.asked}/${c.hit}`,
        kind: 'mixup',
        title: drifted ? `Stay home when you reach ${asked}` : `Tell ${asked} from ${hit}`,
        evidence: `When the line asked for ${asked}, you pressed ${hit} ${times(c.count)} in its last ${c.of}.`,
        why: drifted
          ? 'That key is off the home row, so a hand has probably crept. Find the little bumps on F and J.'
          : `Say each letter to yourself as you go. ${sentence(asked)} is your ${fingerWords(c.asked)}.`,
        keys: ALL.includes(c.hit) ? [c.asked, c.hit] : [c.asked],
        level: skillLevel(
          record,
          SKILL_LEVEL.mixups,
          ALL.includes(c.hit) ? [c.asked, c.hit] : [c.asked],
        ),
        score: 500 + c.count * 10,
      },
    ];
  });
}

function noticedFinding(record: LearnerRecord): Ranked[] {
  const v = record.noticed;
  const caught = v.filter(Boolean).length;
  if (v.length < 8 || caught / v.length >= BARS.skillPass / BARS.skillOf) return [];
  return [
    {
      id: 'noticed',
      kind: 'noticed',
      title: 'Catch slips sooner',
      evidence: `You got back within two presses on ${caught} of your last ${v.length} misses.`,
      why: 'Watch the line, not your hands. When the letter stops moving on, stop with it.',
      keys: [],
      level:
        record.level >= SKILL_LEVEL.noticed || record.phaseDone
          ? SKILL_LEVEL.noticed
          : record.level,
      score: 400 + (v.length - caught) * 5,
    },
  ];
}

function moveFindings(record: LearnerRecord): Ranked[] {
  const weak = [...handMoves(record, 'left'), ...handMoves(record, 'right')]
    .filter((m) => moveMark(m) === 'weak')
    .sort((a, b) => a.right / a.tries - b.right / b.tries);
  const worst = weak[0];
  if (!worst) return [];
  const from = keyName(worst.from);
  const to = keyName(worst.to);
  return [
    {
      id: `move:${worst.from}>${worst.to}`,
      kind: 'move',
      title: `Practise ${from} then ${to}`,
      evidence: `Going from ${from} to ${to}, you got ${to} right ${worst.right} of the last ${worst.tries} times.`,
      why: 'Two fingers of one hand can tug at each other. Let the first one rest as the next one moves.',
      keys: [worst.from, worst.to],
      level: skillLevel(record, SKILL_LEVEL.moves, [worst.from, worst.to]),
      score: 300 + (worst.tries - worst.right) * 5,
    },
  ];
}

/** Only one level checks the second half, so read the latest run that did. */
function fadeFinding(runs: readonly RunLog[]): Ranked[] {
  const last = [...runs].reverse().find((r) => r.requirements.some((q) => q.id.startsWith('fade')));
  const req = last?.requirements.find((q) => q.id.startsWith('fade'));
  if (!req || req.met) return [];
  return [
    {
      id: 'fade',
      kind: 'fade',
      title: 'Hold on to the end',
      evidence: 'In your last long crossing, the second half had more misses than the first.',
      why: 'Sit back between lines and shake out your hands. There is no clock on you.',
      keys: [],
      level: SKILL_LEVEL.fade,
      score: 250,
    },
  ];
}

function slowFinding(record: LearnerRecord, taken: ReadonlySet<Key>): Ranked[] {
  // Nothing about time until a level asks for evenness.
  if (record.level < SKILL_LEVEL.even && !record.phaseDone) return [];
  let worst: { key: Key; ratio: number } | null = null;
  for (const key of ALL) {
    const ratio = findingRatio(record, key);
    if (ratio !== null && ratio > 1.5 && !taken.has(key) && ratio > (worst?.ratio ?? 0))
      worst = { key, ratio };
  }
  if (!worst) return [];
  const name = keyName(worst.key);
  return [
    {
      id: `slow:${worst.key}`,
      kind: 'slow',
      title: `Get to know ${name}`,
      evidence: sentence(`${name} takes you longer to find than your other keys do.`),
      why: `Before you press it, picture where it sits under your ${fingerWords(worst.key)}.`,
      keys: [worst.key],
      level: skillLevel(record, SKILL_LEVEL.even, [worst.key]),
      score: 200 + worst.ratio,
    },
  ];
}

/** The practice total is only spoken of once it is what stands before the end. */
function totalFinding(record: LearnerRecord, stats: readonly KeyStat[]): Ranked[] {
  if (record.phaseDone || !shows(PHASE, record).total) return [];
  const [behind] = [...stats].sort((a, b) => a.total - b.total);
  if (!behind || behind.total >= BARS.total) return [];
  const late = record.checkPassed;
  const name = keyName(behind.key);
  return [
    {
      id: `total:${behind.key}`,
      kind: 'total',
      title: `Give ${name} more turns`,
      evidence: sentence(`${name} has ${behind.total} of its ${BARS.total} clean presses.`),
      why: late
        ? 'You passed the check. Every key needs its full count before the phase is done.'
        : 'Every key needs its full count before the phase is done.',
      keys: [behind.key],
      // Once late, this is the crossing Homerow offers: the last isle's, filled.
      level: late ? PHASE.levels.length : introLevel(behind.key),
      score: late ? 1000 : 150,
    },
  ];
}

export function findings(record: LearnerRecord, runs: readonly RunLog[], most = 3): Finding[] {
  if (!hasEvidence(record)) return [];
  const stats = keyStats(record);
  const keys = [...keyFindings(record, stats), ...roughFindings(record)];
  // One card a key: its weakness already says what gets pressed instead.
  const taken = new Set(keys.flatMap((f) => f.keys));
  const mixups = mixupFindings(record, taken);
  for (const f of mixups) for (const k of f.keys.slice(0, 1)) taken.add(k);
  return [
    ...keys,
    ...mixups,
    ...noticedFinding(record),
    ...moveFindings(record),
    ...fadeFinding(runs),
    ...slowFinding(record, taken),
    ...totalFinding(record, stats),
  ]
    .sort((a, b) => b.score - a.score)
    .slice(0, most)
    .map(({ score: _score, ...finding }) => finding);
}
