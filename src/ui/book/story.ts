/** The two sentences at the top of the results: what got better, and what to work on next. Pure. */
import type { RunLog } from '../../app/profile.ts';
import { isleFor } from '../../content/isles.ts';
import { strandFor } from '../../content/strands.ts';
import { ALL } from '../../core/layout.ts';
import type { Key, LearnerRecord, LetterVerdict, RunSummary } from '../../core/types.ts';
import { list, sentence } from '../components/words.ts';
import { keyName, percent, roughKey, toldApart } from './analysis.ts';
import { findings } from './findings.ts';
import { BARS, introLevel, PHASE } from './phase.ts';

export interface Better {
  /** False when nothing got better: the text then only says what was practised. */
  improved: boolean;
  text: string;
}

/** Fewer judged presses of a key than this in a crossing are too few to compare. */
const ENOUGH_OF_A_KEY = 10;
/** A rise this big in a key's share right first time is worth saying. */
const KEY_RISE = 0.1;
const SHARE_RISE = 0.03;

const names = (keys: readonly Key[]): string => list(keys.map(keyName));
const inOrder = (keys: Iterable<Key>): Key[] => {
  const wanted = new Set(keys);
  return ALL.filter((k) => wanted.has(k));
};

const finger = (key: Key): string => strandFor(key)?.finger ?? 'thumb';

/** "use your right index finger", or "left ring finger for S, left middle finger for D". */
const fingers = (keys: readonly Key[]): string =>
  keys.length === 1
    ? `use your ${finger(keys[0] as Key)}`
    : keys.map((k) => `${finger(k)} for ${keyName(k)}`).join(', ');

interface Share {
  right: number;
  of: number;
}

/** Each key's presses in this crossing that were typed without help. */
export function keyShares(summary: RunSummary): Map<Key, Share & { helped: number }> {
  const shares = new Map<Key, Share & { helped: number }>();
  const letters: LetterVerdict[] = summary.lines.flatMap((line) => line.letters);
  for (const { key, verdict } of letters) {
    const s = shares.get(key) ?? { right: 0, of: 0, helped: 0 };
    if (verdict === 'helped') s.helped++;
    else {
      s.of++;
      if (verdict === 'clean') s.right++;
    }
    shares.set(key, s);
  }
  return shares;
}

/** A key's share in the latest earlier crossing that typed it enough to say. */
function earlierShare(before: readonly RunLog[], key: Key): number | null {
  for (let i = before.length - 1; i >= 0; i--) {
    const [clean, missed] = before[i]?.keys[key] ?? [0, 0];
    if (clean + missed >= ENOUGH_OF_A_KEY) return clean / (clean + missed);
  }
  return null;
}

function risen(summary: RunSummary, before: readonly RunLog[]) {
  return [...keyShares(summary)]
    .flatMap(([key, s]) => {
      const was = earlierShare(before, key);
      if (was === null || s.of < ENOUGH_OF_A_KEY) return [];
      const now = s.right / s.of;
      return now - was >= KEY_RISE - 1e-9 ? [{ key, now, was }] : [];
    })
    .sort((a, b) => b.now - b.was - (a.now - a.was))
    .slice(0, 3);
}

function practised(summary: RunSummary): string {
  const shares = keyShares(summary);
  const keys = inOrder(shares.keys());
  const what = keys.length === ALL.length ? 'all nine keys' : names(keys);
  const judged = [...shares.values()].reduce((n, s) => n + s.of, 0);
  const right = [...shares.values()].reduce((n, s) => n + s.right, 0);
  if (!judged) return `You practised ${what} with help showing, so nothing is judged yet.`;
  const all = judged + [...shares.values()].reduce((n, s) => n + s.helped, 0);
  if (judged < PHASE.stars.judged * all) return `You practised ${what}, mostly with help showing.`;
  if (right === judged)
    return `You practised ${what}. Every letter you typed without help was right first time.`;
  return `You practised ${what}.`;
}

/** `before` holds the crossings that came before this one, oldest first. */
export function better(summary: RunSummary, before: readonly RunLog[]): Better {
  const yes = (text: string): Better => ({ improved: true, text: sentence(text) });
  const kept = inOrder(summary.newlyKept);
  if (kept.length) {
    const one = kept.length === 1;
    return yes(
      `${names(kept)} ${one ? 'is' : 'are'} now kept: ${one ? 'it' : 'they'} held up after a rest.`,
    );
  }
  const moved = (to: 'solid' | 'settling') =>
    inOrder(
      summary.changes
        .filter((c) => c.to === to && c.from !== 'solid')
        .filter((c) => to === 'solid' || c.from === 'new')
        .map((c) => c.key),
    );
  const solid = moved('solid');
  if (solid.length)
    return yes(
      `${names(solid)} ${solid.length === 1 ? 'is' : 'are'} now solid: right first time at least ${BARS.solid} of the last ${BARS.of}.`,
    );
  const settling = moved('settling');
  if (settling.length)
    return yes(
      `${names(settling)} ${settling.length === 1 ? 'is' : 'are'} settling: right first time at least ${BARS.settling} of the last ${BARS.of}.`,
    );
  const up = risen(summary, before);
  const [first] = up;
  if (first && up.length === 1)
    return yes(
      `${keyName(first.key)} was right first time more often than before: ${percent(first.now)}, up from ${percent(first.was)}.`,
    );
  if (up.length)
    return yes(`${names(up.map((u) => u.key))} were right first time more often than before.`);
  const last = before.findLast((r) => r.level === summary.level && toldApart(r));
  const told = [...keyShares(summary).values()];
  const judged = told.reduce((n, s) => n + s.of, 0);
  const all = told.reduce((n, s) => n + s.of + s.helped, 0);
  if (last && judged >= PHASE.stars.judged * all && summary.clean - last.clean >= SHARE_RISE)
    return yes(
      `More letters were right first time than last time on this isle: ${percent(summary.clean)}, up from ${percent(last.clean)}.`,
    );
  return { improved: false, text: practised(summary) };
}

/** Up to two keys to name, the weakest lately first. */
function weakest(record: LearnerRecord, keys: readonly Key[]): Key[] {
  const share = (k: Key) => {
    const last = record.keys[k]?.last ?? [];
    return last.length ? last.filter(Boolean).length / last.length : 0;
  };
  return [...keys].sort((a, b) => share(a) - share(b)).slice(0, 2);
}

function workOn(record: LearnerRecord, keys: readonly Key[]): string {
  const two = weakest(record, keys);
  const first = keys.length > 2 ? 'first' : 'next';
  return `Work on ${names(two)} ${first}: ${fingers(two)}.`;
}

/** The knot still tied that says most about which keys to work on. */
function fromKnots(record: LearnerRecord, summary: RunSummary): string | null {
  const unmet = summary.requirements.filter((r) => !r.met);
  const of = (...kinds: string[]) =>
    unmet.filter((r) => kinds.includes(r.kind)).flatMap((r) => r.missing);

  const keys = inOrder(of('solid', 'unslipped', 'kept'));
  if (keys.length) return workOn(record, keys);
  const move = of('moves')[0];
  if (move) {
    const [from = '', to = ''] = move.split('>');
    return `Work on the move ${keyName(from)} then ${keyName(to)} next: ${finger(from)}, then ${finger(to)}.`;
  }
  const pair = of('pairs')[0];
  if (pair) {
    const [a = '', b = ''] = pair.split(/[>/]/);
    return `Work on telling ${keyName(a)} from ${keyName(b)} next: ${fingers([a, b])}.`;
  }
  const slow = inOrder(of('even'))[0];
  if (slow !== undefined)
    return `Get to know ${keyName(slow)} next: it belongs to your ${finger(slow)}.`;
  const kinds = new Set(unmet.map((r) => r.kind));
  if (kinds.has('noticed'))
    return 'Next, catch a slip as it happens: watch the line, not your hands.';
  if (kinds.has('score'))
    return 'Next, get more letters right first time: let each finger rest home between presses.';
  if (kinds.has('pace'))
    return `Next, keep a gentle, even pace of ${PHASE.levels[summary.level - 1]?.pass.pace} words a minute.`;
  if (kinds.has('fade')) return 'Next, stay steady to the end: shake your hands out between lines.';
  const short = inOrder(of('total'));
  if (short.length) {
    const two = [...short]
      .sort((a, b) => (record.keys[a]?.clean ?? 0) - (record.keys[b]?.clean ?? 0))
      .slice(0, 2);
    return `Give ${names(two)} more turns next: ${fingers(two)}.`;
  }
  return null;
}

/** The new keys of the isle ahead, if it brings any. */
function newKeys(level: number): string | null {
  const keys = ALL.filter((k) => k !== ' ' && introLevel(k) === level);
  return keys.length ? `${names(keys)} come next: ${fingers(keys)}.` : null;
}

export function nextUp(
  record: LearnerRecord,
  summary: RunSummary,
  runs: readonly RunLog[],
): string {
  if (summary.outcome === 'phase done')
    return 'Nothing is owed now. Any isle will keep your keys warm.';
  if (summary.outcome === 'travels on') {
    const carried = inOrder(summary.carried.filter((e) => e.kind === 'key').map((e) => e.id));
    if (carried.length) return sentence(workOn(record, carried));
  }
  const moved = summary.outcome === 'passed' || summary.outcome === 'travels on';
  if (!moved) {
    const knot = fromKnots(record, summary);
    if (knot) return knot;
  }
  const rough = roughKey(record);
  if (rough)
    return `${sentence(keyName(rough.key))} is still a bit wobbly, so work on it next: ${fingers([rough.key])}.`;
  if (summary.gate) return 'Replay any isle you like to win more stars.';
  if (moved) {
    const coming = newKeys(summary.nextLevel);
    if (coming) return sentence(coming);
  }
  const [finding] = findings(record, runs, 1);
  if (finding)
    return finding.keys.length
      ? `${finding.title}: ${fingers(finding.keys.slice(0, 2))}.`
      : `${finding.title}. ${finding.why}`;
  const ahead = moved ? isleFor(summary.nextLevel) : null;
  if (ahead)
    return `Next, ${ahead.name}: ${ahead.skill.charAt(0).toLowerCase()}${ahead.skill.slice(1)}`;
  const onlyRuns = summary.requirements.every((r) => r.met || r.kind === 'runs');
  if (summary.mode === 'level' && onlyRuns)
    return 'One more crossing like that one and the guardian should go.';
  return `Set out again, keeping your hands home: ${fingers(['f', 'j'])}.`;
}
