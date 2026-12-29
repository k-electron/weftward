/** The one picture of progress: the nine keys, and how full each is. Pure. */

import { figure, healthy, keyTruth } from '../../content/keytruth.ts';
import { metKeys } from '../../core/index.ts';
import { HOME, keyName } from '../../core/layout.ts';
import type { Key, KeyRecord, LearnerRecord, Requirement } from '../../core/types.ts';
import { BARS, PHASE } from '../book/phase.ts';
import { sentence } from './words.ts';

export interface Spool {
  key: Key;
  /** Taught by now, or typed. */
  met: boolean;
  /** Right among its latest `of` tries. */
  right: number;
  of: number;
  /** Still solid, but short of the bar. */
  dipped: boolean;
  /** 0..1 of what solid needs. Full once solid, for as long as it stays solid. */
  fill: number;
  solid: boolean;
  /** Held up after a rest: the lantern. */
  kept: boolean;
  /** The isle still asks something of this key. */
  asked: boolean;
  /** 0..1 of the clean presses that finish the phase. */
  total: number;
}

type Keys = LearnerRecord['keys'];

const count = (verdicts: readonly boolean[]) => verdicts.filter(Boolean).length;

/** The keys an isle's test still wants something from. The practice total has its own thread. */
export const askedKeys = (requirements: readonly Requirement[]): Set<Key> =>
  new Set(
    requirements
      .filter((r) => !r.met && (r.kind === 'solid' || r.kind === 'unslipped' || r.kind === 'kept'))
      .flatMap((r) => r.missing),
  );

/** A key after the tries of the line still being typed, judged the way the record will be. */
function typed(rec: KeyRecord, pending: readonly boolean[]) {
  let { solid, kept } = rec;
  let last = rec.last;
  for (const right of pending) {
    last = [...last, right].slice(-BARS.of);
    if (!solid && count(last) >= BARS.solid) solid = true;
    else if (solid && count(last) <= BARS.slipped) solid = kept = false;
  }
  return { last, solid, kept };
}

export interface SpoolOptions {
  /** The isle whose keys have been taught. */
  level: number;
  asked?: ReadonlySet<Key>;
  /** Verdicts of the line under way. */
  pending?: Readonly<Record<Key, readonly boolean[]>>;
}

/** All nine keys, in the order of the row, space last. */
export function spools(keys: Keys, { level, asked, pending }: SpoolOptions): Spool[] {
  const taught = new Set([' ', ...metKeys(PHASE, level)]);
  return [...HOME, ' '].map((key) => {
    const rec = keys[key] as KeyRecord;
    const now = typed(rec, pending?.[key] ?? []);
    const { last, solid, kept } = now;
    const { right, of, standing } = keyTruth({ ...rec, ...now });
    return {
      key,
      met: taught.has(key) || last.length > 0,
      right,
      of,
      dipped: standing === 'dipped',
      fill: solid ? 1 : Math.min(1, right / BARS.solid),
      solid,
      kept: kept && solid,
      asked: asked?.has(key) ?? false,
      total: Math.min(1, (rec.clean + count(pending?.[key] ?? [])) / BARS.total),
    };
  });
}

/** A key that got better: how many of its latest tries are right, then and now. */
export interface Rise {
  key: Key;
  from: number;
  to: number;
  of: number;
}

/** A smaller rise than this many tries is not worth a sentence. */
const WORTH_SAYING = 2;

/**
 * The keys that rose most, the best one or two. Only like is set against like: the same number of
 * latest tries, then and now. A key that now wants care, or has slipped, is not praised.
 */
export function rises(before: Keys, after: Keys): Rise[] {
  return HOME.concat(' ')
    .flatMap((key) => {
      const was = keyTruth(before[key]);
      const now = keyTruth(after[key]);
      if (was.of !== now.of || now.of < BARS.solid) return [];
      if (now.standing !== 'filling' && !healthy(now)) return [];
      return now.right - was.right >= WORTH_SAYING
        ? [{ key, from: was.right, to: now.right, of: now.of }]
        : [];
    })
    .sort((a, b) => b.to - b.from - (a.to - a.from))
    .slice(0, 2);
}

export const riseWords = ({ key, from, to, of }: Rise): string =>
  `${sentence(keyName(key))}: ${figure({ right: to, of })} right now, up from ${from}.`;

/** Each mark on the picture, explained the first time it is on screen. */
const MARKS: { id: string; text: string; on: (all: readonly Spool[]) => boolean }[] = [
  { id: 'seen-keys', text: 'Keys fill as you get them right.', on: () => true },
  {
    id: 'seen-solid',
    text: `Green is solid: right ${BARS.solid} of the last ${BARS.of} times.`,
    on: (all) => all.some((s) => s.solid),
  },
  {
    id: 'seen-kept',
    text: 'A lantern: still right on a later visit.',
    on: (all) => all.some((s) => s.kept),
  },
  {
    id: 'seen-dipped',
    text: 'A small dot: still solid, but it wants a little care.',
    on: (all) => all.some((s) => s.dipped),
  },
  {
    id: 'seen-asked',
    text: 'A gold edge: this isle asks for it.',
    on: (all) => all.some((s) => s.asked && !(s.solid && s.kept)),
  },
];

/** The marks now on screen that haven't been explained. `told` is `GameSave.tips`. */
export const legendFor = (all: readonly Spool[], told: readonly string[]) =>
  MARKS.filter((mark) => mark.on(all) && !told.includes(mark.id));

/** What a screen reader hears for one key. */
export function spoolWords(s: Spool, helped = false): string {
  const name = sentence(keyName(s.key));
  if (!s.met) return `${name}: not met yet`;
  const count = s.of ? `${figure(s)} right` : 'not typed yet';
  const how = s.solid ? `solid, ${count}` : count;
  return `${name}: ${how}${s.kept ? ', kept' : ''}${s.dipped ? ', wants a little care' : ''}${
    s.asked ? ', asked for here' : ''
  }${helped ? ', help showing, so not counting' : ''}`;
}
