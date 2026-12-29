/** Turning the record into short, kind sentences. */
import type { LooseEnd, Requirement, RunSummary } from '../../core/types.ts';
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
      return 'More letters right first time';
    case 'fade':
      return 'Holding on through the second half';
  }
}

/** Practice on an isle for its own sake, not the filling of the last isle's total. */
export const replayed = (summary: RunSummary): boolean =>
  summary.mode === 'practice' && summary.isle === summary.level;

/**
 * The big words at the top of the results: the news. A guardian has gone only if it was seen to go,
 * and where nothing is over, `news` says what got better or what was practised.
 */
export function headline(
  summary: RunSummary,
  guardian: string,
  guardianLeft: boolean,
  news: string,
): string {
  if (summary.outcome === 'phase done') return 'The edge of the sky holds';
  // A guardian can be beaten on a practice crossing too, and that is news all the same.
  if (guardianLeft) return `${guardian} has gone`;
  if (summary.outcome === 'passed' && !replayed(summary)) return 'You passed the check';
  if (summary.outcome === 'travels on' && !replayed(summary)) return 'Onwards';
  return news;
}

const COUNTS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

/** "One thing left here: space". Empty when only another crossing is left: "Next" says that. */
export function leftWords(knots: readonly Requirement[]): string {
  const left = knots.filter((k) => !k.met);
  if (left.every((k) => k.kind === 'runs')) return '';
  const [first] = left;
  if (left.length > 1 || !first) return `${COUNTS[left.length] ?? left.length} things left here`;
  const [key] = first.missing;
  if (first.kind === 'solid' && first.missing.length === 1 && key !== undefined)
    return `One thing left here: ${keyName(key)}`;
  return `One thing left here: ${first.label.charAt(0).toLowerCase()}${first.label.slice(1)}`;
}

/** A line under the headline, only where the headline needs one. */
export function subline(
  summary: RunSummary,
  guardian: string,
  guardianLeft: boolean,
  news = '',
  /** What became of the isle, for when its guardian has gone. */
  mendedLine = '',
): string {
  if (summary.outcome === 'phase done') return 'Every key is yours. Phase 1 is complete.';
  const mended = news ? `${news}. ${mendedLine}` : mendedLine;
  if (replayed(summary)) return guardianLeft ? mended : '';
  if (summary.outcome === 'travels on') return 'What is not finished yet comes with you.';
  // With the presses all in, only the visits are left, and more typing today won't add one.
  const short = summary.requirements.some((r) => r.kind === 'total' && !r.met);
  const stays = short
    ? `${guardian} stays until every key has ${BARS.total} clean presses`
    : `${guardian} stays until you have practised on ${BARS.sittings} separate visits`;
  // Filling the total: the check is passed, and this is all that is left.
  if (summary.isle !== summary.level) return `${stays}.`;
  if (summary.outcome !== 'passed')
    return summary.mode === 'level' ? leftWords(summary.requirements) : '';
  // The guardian has the headline, so what the learner did to earn it goes here.
  if (guardianLeft) return mended;
  return short ? `${stays}, on ${BARS.sittings} visits or more.` : `${stays}.`;
}

/** Knots that showed loose during the crossing and were tight again at the end. */
export function retiedWords(knots: readonly Requirement[]): string {
  if (!knots.length) return '';
  const one = knots.length === 1;
  const names = one ? `“${knots[0]?.label}”` : `${knots.length} of these`;
  return `${names} did not hold to the end, so ${one ? 'it is' : 'they are'} still tied.`;
}

/** What each key's state did in a crossing, and what travelled or was tied off. */
export function changeWords(summary: RunSummary): string[] {
  const kept = new Set(summary.newlyKept);
  return [
    ...summary.newlyKept.map((k) =>
      sentence(`${keyName(k)} is now kept. It held up after a rest.`),
    ),
    ...summary.changes
      .filter((c) => !(c.to === 'solid' && kept.has(c.key)))
      .map((c) => {
        if (c.to === 'solid') return sentence(`${keyName(c.key)} is now solid.`);
        if (c.from === 'solid')
          return sentence(`${keyName(c.key)} has come loose. It goes into your next lines.`);
        return c.to === 'settling'
          ? sentence(`${keyName(c.key)} is settling.`)
          : sentence(`${keyName(c.key)} is new again.`);
      }),
    ...summary.tiedOff.map((e) => `Tied off: ${looseWords(e)}.`),
    ...summary.carried.map((e) => `Comes with you: ${looseWords(e)}, by isle ${e.dueLevel}.`),
  ].map(sentence);
}

export function nextStarWords(stars: number, rules: { fine: number; judged: number }): string {
  if (stars <= 0) return 'Move on from this isle to win the first star.';
  if (stars === 1) return 'Untie every knot here to win the second star.';
  if (stars === 2)
    return `For the third, get ${percent(rules.fine)} of letters right first time in one crossing here. Only letters typed without help count, and they must be at least ${percent(rules.judged)} of the crossing.`;
  return 'All three stars. Nothing left to win here.';
}
