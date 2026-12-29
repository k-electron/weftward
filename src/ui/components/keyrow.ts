/** The one picture of progress: the nine keys, and how full each is. Pure. */
import { metKeys } from '../../core/index.ts';
import { HOME, keyName } from '../../core/layout.ts';
import type { Key, KeyRecord, LearnerRecord, Requirement } from '../../core/types.ts';
import { BARS, PHASE } from '../book/phase.ts';
import { sentence } from './words.ts';

export interface Spool {
  key: Key;
  /** Taught by now, or typed. */
  met: boolean;
  /** Right among its latest tries. */
  right: number;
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
    const { last, solid, kept } = typed(rec, pending?.[key] ?? []);
    const right = count(last);
    return {
      key,
      met: taught.has(key) || last.length > 0,
      right,
      fill: solid ? 1 : Math.min(1, right / BARS.solid),
      solid,
      kept: kept && solid,
      asked: asked?.has(key) ?? false,
      total: Math.min(1, (rec.clean + count(pending?.[key] ?? [])) / BARS.total),
    };
  });
}

/** A key that filled up, with its share right before and after. */
export interface Rise {
  key: Key;
  from: number;
  to: number;
}

/** Fewer tries than this before are too few to say where a key came from. */
const ENOUGH_BEFORE = 10;
/** A smaller rise than this is not worth a sentence. */
const WORTH_SAYING = 0.05;

/** The keys that filled most, the best one or two. */
export function rises(before: Keys, after: Keys): Rise[] {
  const share = (rec: KeyRecord) => count(rec.last) / rec.last.length;
  const fill = (rec: KeyRecord) => (rec.solid ? 1 : Math.min(1, count(rec.last) / BARS.solid));
  return HOME.concat(' ')
    .flatMap((key) => {
      const was = before[key] as KeyRecord;
      const now = after[key] as KeyRecord;
      const gain = fill(now) - fill(was);
      if (was.last.length < ENOUGH_BEFORE || gain <= 0) return [];
      const rise = { key, from: share(was), to: share(now), gain };
      return rise.to - rise.from >= WORTH_SAYING - 1e-9 ? [rise] : [];
    })
    .sort((a, b) => b.gain - a.gain)
    .slice(0, 2)
    .map(({ gain: _gain, ...rise }) => rise);
}

export const riseWords = ({ key, from, to }: Rise): string =>
  `${sentence(keyName(key))} went from ${Math.round(from * 100)}% to ${Math.round(to * 100)}% right.`;

/** Each mark on the picture, explained the first time it is on screen. */
const MARKS: { id: string; text: string; on: (all: readonly Spool[]) => boolean }[] = [
  { id: 'seen-keys', text: 'Keys fill as you learn them.', on: () => true },
  { id: 'seen-solid', text: 'Full and green is solid.', on: (all) => all.some((s) => s.solid) },
  {
    id: 'seen-kept',
    text: 'A lantern: it held after a rest.',
    on: (all) => all.some((s) => s.kept),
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
  const how = s.solid ? 'solid' : `${Math.min(s.right, BARS.solid)} of ${BARS.solid}`;
  return `${name}: ${how}${s.kept ? ', kept' : ''}${s.asked ? ', asked for here' : ''}${
    helped ? ', help showing, so not counting' : ''
  }`;
}
