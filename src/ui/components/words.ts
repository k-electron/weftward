/** Turning the record into short, kind sentences. */
import type { LooseEnd, Requirement, RunSummary } from '../../core/types.ts';
import { keyName, percent } from '../book/analysis.ts';
import { BARS } from '../book/phase.ts';

const listed = new Intl.ListFormat('en-GB', { type: 'conjunction' });

export const list = (items: readonly string[]): string => listed.format(items);

const keyList = (keys: readonly string[]): string => list(keys.map(keyName));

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

/** What a knot is still waiting on, named. Empty when its label already says it all. */
export function missingWords(knot: Requirement): string {
  const named = knot.missing.map((m) =>
    m.includes('>') || m.includes('/')
      ? pairWords(m).replace('telling ', '').replace(' from ', ' and ')
      : keyName(m),
  );
  // "S is solid" needs no "S to go" after it.
  if (!named.length || (named.length === 1 && knot.label.startsWith(`${named[0]} `))) return '';
  if (named.length > 3) return `${named.length} to go`;
  return `${list(named)} to go`;
}

const unsolid = (summary: RunSummary): string[] => [
  ...new Set(
    summary.requirements.filter((r) => !r.met && r.kind === 'solid').flatMap((r) => r.missing),
  ),
];

/** The big words at the top of the results. */
export function headline(summary: RunSummary, guardian: string): string {
  if (summary.outcome === 'phase done') return 'The edge of the sky holds';
  if (summary.mode === 'practice') return 'Good practice';
  if (summary.outcome === 'passed') return `${guardian} has gone`;
  if (summary.outcome === 'travels on') return 'Onwards';
  const keys = unsolid(summary);
  if (keys.length)
    return `Keep going: ${keyList(keys)} ${keys.length > 1 ? 'need' : 'needs'} a little more`;
  return 'Keep going';
}

export function subline(summary: RunSummary): string {
  if (summary.outcome === 'phase done') return 'Every key is yours. Phase 1 is complete.';
  if (summary.mode === 'practice') return 'Practice keeps your keys warm and can win stars.';
  if (summary.outcome === 'passed') return 'The isle is mended.';
  if (summary.outcome === 'travels on')
    return 'You move on. What is not finished yet comes with you.';
  if (unsolid(summary).length)
    return `A key is solid when ${BARS.solid} of its last ${BARS.of} are right first time.`;
  const first = summary.requirements.find((r) => !r.met);
  if (!first) return 'One more crossing and the guardian should go.';
  return first.notEnough
    ? `Not enough to tell yet. ${first.label}.`
    : `Still to show: ${first.label}.`;
}

export function nextStarWords(stars: number, rules: { fine: number; judged: number }): string {
  if (stars <= 0) return 'Move on from this isle to win the first star.';
  if (stars === 1) return 'Untie every knot here to win the second star.';
  if (stars === 2)
    return `For the third, get ${percent(rules.fine)} of letters right first time in one crossing here. Only letters typed without help count, and they must be at least ${percent(rules.judged)} of the crossing.`;
  return 'All three stars. Nothing left to win here.';
}
