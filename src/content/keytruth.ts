/**
 * One truth for one key: where it stands, the one figure for it, and the words. Every screen that
 * says any of the three comes here, so no two can disagree. Pure.
 */
import { keyName } from '../core/layout.ts';
import type { Key, KeyRecord } from '../core/types.ts';
import { PHASE } from './phase.ts';

const BARS = PHASE.bars;

/**
 * `dipped` is the one calm way a solid key is ever questioned: it is still solid, and green, but
 * short of what it took to get there.
 */
export type Standing = 'untried' | 'filling' | 'slipped' | 'dipped' | 'solid' | 'kept';

export interface KeyTruth {
  standing: Standing;
  /** Right first time, among its latest `of` tries without help. */
  right: number;
  of: number;
}

type Latest = Pick<KeyRecord, 'last' | 'solid' | 'kept' | 'slipped'>;

export function keyTruth(rec: Latest | undefined): KeyTruth {
  const right = rec?.last.filter(Boolean).length ?? 0;
  const of = rec?.last.length ?? 0;
  const standing: Standing = rec?.solid
    ? right < BARS.solid
      ? 'dipped'
      : rec.kept
        ? 'kept'
        : 'solid'
    : rec?.slipped
      ? 'slipped'
      : of
        ? 'filling'
        : 'untried';
  return { standing, right, of };
}

/** The one figure for a key. */
export const figure = ({ right, of }: Pick<KeyTruth, 'right' | 'of'>): string =>
  `${right} of ${of}`;

/** A key that may be praised, and may not be called weak. */
export const healthy = ({ standing }: KeyTruth): boolean =>
  standing === 'solid' || standing === 'kept';

/**
 * A key that may be called weak. One still filling has to have missed enough that solid is out of
 * reach until those tries are behind it.
 */
export const wantsWork = ({ standing, right, of }: KeyTruth): boolean =>
  standing === 'slipped' ||
  standing === 'dipped' ||
  (standing === 'filling' && of - right > BARS.of - BARS.solid);

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** The whole truth about a key in one sentence. */
export function keyWords(key: Key, truth: KeyTruth): string {
  const name = capital(keyName(key));
  const count = `${truth.right} of its last ${truth.of} right first time`;
  switch (truth.standing) {
    case 'untried':
      return `${name} has not been typed yet.`;
    case 'filling':
      return `${name} is still filling: ${count}.`;
    case 'slipped':
      return `${name} has slipped: ${count}.`;
    case 'dipped':
      return `${name} is still solid, and wants a little care: ${count}.`;
    case 'solid':
      return `${name} is solid: ${count}.`;
    case 'kept':
      return `${name} is kept: ${count}.`;
  }
}
