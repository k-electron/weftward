/** Turning the record into short, kind sentences. */
import { healthy, keyTruth, keyWords } from '../../content/keytruth.ts';
import type { Key, LearnerRecord, LooseEnd, Requirement, RunSummary } from '../../core/types.ts';
import { keyName, percent } from '../book/analysis.ts';
import { BARS } from '../book/phase.ts';

const listed = new Intl.ListFormat('en-GB', { type: 'conjunction' });

export const list = (items: readonly string[]): string => listed.format(items);

/** "space" is lower case in the middle of a sentence, not at the start of one. */
export const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** A move "s>d" or a mix-up "s/d" in words. */
function pairWords(id: string): string {
  const [a = '', b = ''] = id.split(/[>/]/);
  return id.includes('>')
    ? `${keyName(a)} then ${keyName(b)}`
    : `telling ${keyName(a)} from ${keyName(b)}`;
}

export function looseWords(end: LooseEnd): string {
  switch (end.kind) {
    case 'key':
      return `Getting ${keyName(end.id)} solid`;
    case 'move':
      return `The move ${pairWords(end.id)}`;
    case 'pair':
      return pairWords(end.id).replace('telling', 'Telling');
    case 'noticed':
      return 'Catching slips sooner';
    case 'even':
      return `Getting to know ${keyName(end.id)}`;
    case 'pace':
      return 'A steady pace';
    case 'score':
      return 'More right first time';
    case 'fade':
      return 'Holding on through the second half';
  }
}

/** Practice on an isle for its own sake, not the filling of the last isle's total. */
export const replayed = (summary: RunSummary): boolean =>
  summary.mode === 'practice' && summary.isle === summary.level;

/** The big words at the top of the results: what was won, or done. A guardian is only said to be
 * beaten if it was seen to go, and where nothing is over, `news` says what got better or was done.
 */
export function headline(
  summary: RunSummary,
  /** The isle crossed, and the one the learner is on now. */
  isle: { here: string; next: string },
  guardianLeft: boolean,
  news: string,
): string {
  if (summary.outcome === 'phase done') return 'The edge of the sky holds';
  // A guardian can be beaten on a practice crossing too, and that is news all the same.
  if (guardianLeft) return `You freed ${isle.here}`;
  if (summary.outcome === 'passed' && !replayed(summary)) return 'You passed the check';
  if (summary.outcome === 'travels on' && !replayed(summary)) return `On to ${isle.next}`;
  if (onlyRunsLeft(summary)) return 'One more crossing to go';
  return news;
}

/** Everything is shown, and the isle only wants to see it again. */
function onlyRunsLeft(summary: RunSummary): boolean {
  const left = summary.requirements.filter((r) => !r.met);
  return !replayed(summary) && left.length > 0 && left.every((r) => r.kind === 'runs');
}

/** A line under the headline, only where the headline needs one. */
export function subline(summary: RunSummary, guardian: string, guardianLeft: boolean): string {
  if (summary.outcome === 'phase done') return 'Every key is yours. Phase 1 is complete.';
  if (replayed(summary)) return '';
  if (summary.outcome === 'travels on') return 'What is not finished yet comes with you.';
  if (onlyRunsLeft(summary) && !guardianLeft) return `${guardian} leaves after one more like that.`;
  // With the presses all in, only the visits are left, and more typing today won't add one.
  const short = summary.requirements.some((r) => r.kind === 'total' && !r.met);
  const stays = short
    ? `${guardian} stays until every key has been right ${BARS.total} times without help`
    : `${guardian} stays until you have practised on ${BARS.sittings} separate visits`;
  // Filling the total: the check is passed, and this is all that is left.
  if (summary.isle !== summary.level) return `${stays}.`;
  // What is left has its own list, and the next step names it.
  if (summary.outcome !== 'passed' || guardianLeft) return '';
  return short ? `${stays}, on ${BARS.sittings} visits or more.` : `${stays}.`;
}

/** Knots that showed loose during the crossing and were tight again at the end. */
export function retiedWords(knots: readonly Requirement[]): string {
  const [first] = knots;
  if (!first) return '';
  if (knots.length > 1) return `${knots.length} knots were tied again by the end.`;
  const keys = first.kind === 'solid' || first.kind === 'unslipped' ? first.missing : [];
  return keys.length > 0
    ? `${sentence(list(keys.map(keyName)))} slipped later on, so that knot is tied again.`
    : `This knot was tied again by the end: ${first.label}.`;
}

/** What each key's state did in a crossing, and what travelled or was tied off. */
export function changeWords(summary: RunSummary, record: LearnerRecord): string[] {
  const kept = new Set(summary.newlyKept);
  // "Now solid" and "now kept" are only said of a key still in good shape at the end.
  const won = (key: Key, words: string) => {
    const truth = keyTruth(record.keys[key]);
    return healthy(truth) ? words : keyWords(key, truth);
  };
  return [
    ...summary.newlyKept.map((k) =>
      won(k, `${keyName(k)} is now kept. It held up on a later visit.`),
    ),
    ...summary.changes
      .filter((c) => !(c.to === 'solid' && kept.has(c.key)))
      .map((c) => {
        if (c.to === 'solid') return won(c.key, `${keyName(c.key)} is now solid.`);
        if (c.from === 'solid')
          return `${keyName(c.key)} has come loose. It goes into your next lines.`;
        return c.to === 'settling'
          ? `${keyName(c.key)} is still filling.`
          : `${keyName(c.key)} has slipped back.`;
      }),
    ...summary.tiedOff.map((e) => `Tied off: ${looseWords(e)}.`),
    ...summary.carried.map((e) => `Comes with you: ${looseWords(e)}, by isle ${e.dueLevel}.`),
  ].map(sentence);
}

export function nextStarWords(stars: number, rules: { fine: number; judged: number }): string {
  if (stars <= 0) return 'Move on from this isle to win the first star.';
  if (stars === 1) return 'Untie every knot here to win the second star.';
  if (stars === 2)
    return `For the third, get ${percent(rules.fine)} of letters and spaces right first time in one crossing here. Only those typed without help count, and they must be at least ${percent(rules.judged)} of the crossing.`;
  return 'All three stars. Nothing left to win here.';
}
