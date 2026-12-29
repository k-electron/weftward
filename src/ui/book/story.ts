/** The news at the top of the results, and what to work on next. Pure. */
import type { RunLog } from '../../app/profile.ts';
import { isleFor } from '../../content/isles.ts';
import { strandFor } from '../../content/strands.ts';
import { ALL } from '../../core/layout.ts';
import type { Key, LearnerRecord, LetterVerdict, RunSummary } from '../../core/types.ts';
import { list, sentence } from '../components/words.ts';
import { keyName, percent, roughKeys, toldApart } from './analysis.ts';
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

/** `only` narrows it to the isle's own keys, where it has any. */
function practised(summary: RunSummary, only: readonly Key[]): string {
  const typed = [...keyShares(summary)];
  const shares = new Map(only.length ? typed.filter(([k]) => only.includes(k)) : typed);
  const keys = inOrder(shares.keys());
  const what = keys.length === ALL.length ? 'all nine keys' : names(keys);
  const judged = [...shares.values()].reduce((n, s) => n + s.of, 0);
  const right = [...shares.values()].reduce((n, s) => n + s.right, 0);
  if (!judged) return `You practised ${what}, with help showing`;
  const all = judged + [...shares.values()].reduce((n, s) => n + s.helped, 0);
  if (judged < PHASE.stars.judged * all) return `You practised ${what}, mostly with help showing`;
  if (right === judged) return `${sentence(what)}: every letter without help was right`;
  return `You practised ${what}`;
}

/**
 * The keys a crossing was about, which its news and next step lead with: the ones asked for, or
 * else the ones its isle brings in.
 */
const aboutKeys = (summary: RunSummary): Key[] =>
  inOrder(summary.focus ?? PHASE.levels[summary.isle - 1]?.newKeys ?? []);

/** Something that got better for one of `keys`, or null. */
function newsOf(
  summary: RunSummary,
  before: readonly RunLog[],
  keys: readonly Key[],
): string | null {
  const among = (found: Iterable<Key>) => inOrder(found).filter((k) => keys.includes(k));
  const are = (some: readonly Key[]) => `${names(some)} ${some.length === 1 ? 'is' : 'are'}`;
  const kept = among(summary.newlyKept);
  if (kept.length) return `${names(kept)} held up after a rest`;
  const moved = (to: 'solid' | 'settling') =>
    among(
      summary.changes
        .filter((c) => c.to === to && c.from !== 'solid')
        .filter((c) => to === 'solid' || c.from === 'new')
        .map((c) => c.key),
    );
  const solid = moved('solid');
  if (solid.length) return `${are(solid)} solid`;
  const settling = moved('settling');
  if (settling.length) return `${are(settling)} getting steady`;
  const up = risen(summary, before).filter((u) => keys.includes(u.key));
  const [first] = up;
  if (first && up.length === 1)
    return `${keyName(first.key)} went from ${percent(first.was)} to ${percent(first.now)} right`;
  return up.length ? `${are(up.map((u) => u.key))} getting cleaner` : null;
}

/** How some keys did in this crossing, going by the letters typed without help. */
function howDid(summary: RunSummary, keys: readonly Key[]): string {
  const shares = keyShares(summary);
  const of = keys.reduce((n, k) => n + (shares.get(k)?.of ?? 0), 0);
  const right = keys.reduce((n, k) => n + (shares.get(k)?.right ?? 0), 0);
  if (!of) return `You practised ${names(keys)}, with help showing`;
  return `${names(keys)}: right first time on ${right} of ${of}`;
}

/** `before` holds the crossings that came before this one, oldest first. */
export function better(summary: RunSummary, before: readonly RunLog[]): Better {
  const yes = (text: string): Better => ({ improved: true, text: sentence(text) });
  const shares = keyShares(summary);
  // An isle whose keys never came up has nothing to say about them.
  const about = aboutKeys(summary).some((k) => shares.has(k)) ? aboutKeys(summary) : [];
  const news = newsOf(summary, before, about.length ? about : ALL);
  if (news) return yes(news);
  // Someone who asked for a key hears how it went.
  if (summary.focus && about.length)
    return { improved: false, text: sentence(howDid(summary, about)) };
  const last = before.findLast((r) => r.level === summary.isle && toldApart(r));
  const told = [...shares.values()];
  const judged = told.reduce((n, s) => n + s.of, 0);
  const all = told.reduce((n, s) => n + s.of + s.helped, 0);
  if (last && judged >= PHASE.stars.judged * all && summary.clean - last.clean >= SHARE_RISE)
    return yes(`More letters right first time than last time here`);
  return { improved: false, text: practised(summary, about) };
}

/** Up to two keys to name: those the crossing was about first, then the weakest lately. */
function weakest(record: LearnerRecord, keys: readonly Key[], about: readonly Key[]): Key[] {
  const share = (k: Key) => {
    const last = record.keys[k]?.last ?? [];
    return last.length ? last.filter(Boolean).length / last.length : 0;
  };
  const other = (k: Key) => Number(!about.includes(k));
  return [...keys].sort((a, b) => other(a) - other(b) || share(a) - share(b)).slice(0, 2);
}

function workOn(record: LearnerRecord, keys: readonly Key[], about: readonly Key[] = []): string {
  const two = weakest(record, keys, about);
  const first = keys.length > 2 ? 'first' : 'next';
  return `Work on ${names(two)} ${first}: ${fingers(two)}.`;
}

/** Whether practising now could still keep this key: the first presses of a visit decide. */
function canKeepNow(record: LearnerRecord, key: Key): boolean {
  const k = record.keys[key];
  if (!k?.solid || k.solidSitting === null || k.solidSitting >= record.sitting) return false;
  const missed = k.sittingFirst.filter((right) => !right).length;
  return k.sittingFirst.length < BARS.of && missed <= BARS.of - BARS.solid;
}

/** While the check waits for a rest: what the keys still owe it. Null when they owe nothing. */
export function waitingWords(record: LearnerRecord): string | null {
  const owed = ALL.filter((k) => !record.keys[k]?.kept);
  const loose = owed.filter((k) => !record.keys[k]?.solid);
  const some = loose.length ? loose : owed;
  if (!some.length) return null;
  const one = some.length === 1;
  const who = some.length > 3 ? `${some.length} keys` : names(some);
  const how = some.length > 3 ? '' : ` ${sentence(fingers(some))}.`;
  if (loose.length)
    return `${sentence(who)} ${one ? 'has' : 'have'} to be solid again first.${how}`;
  if (some.some((k) => canKeepNow(record, k)))
    return `${sentence(who)} still ${one ? 'has' : 'have'} to hold up after a rest. The check can do that, at your next visit.`;
  return `${sentence(who)} ${one ? 'gets its' : 'get their'} next chance at your next visit.${how}`;
}

/**
 * Once the check is passed: the next crossing is filled with what is behind, or, with every key
 * there, nothing is left but to come back.
 */
function owedWords(record: LearnerRecord): string {
  const clean = (k: Key) => record.keys[k]?.clean ?? 0;
  const two = ALL.filter((k) => clean(k) < BARS.total)
    .sort((a, b) => clean(a) - clean(b))
    .slice(0, 2);
  if (!two.length)
    return 'Nothing to practise first. Another visit, after a rest, finishes Phase 1.';
  return `Your next crossing has more ${names(two)} in it: ${fingers(two)}.`;
}

/** The knot still tied that says most about which keys to work on. */
function fromKnots(record: LearnerRecord, summary: RunSummary): string | null {
  const unmet = summary.requirements.filter((r) => !r.met);
  const of = (...kinds: string[]) =>
    unmet.filter((r) => kinds.includes(r.kind)).flatMap((r) => r.missing);

  const keys = inOrder(of('solid', 'unslipped', 'kept'));
  if (keys.length) return workOn(record, keys, aboutKeys(summary));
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
  return null;
}

/** The new keys of the isle ahead, if it brings any. */
function newKeys(level: number): string | null {
  const keys = ALL.filter((k) => k !== ' ' && introLevel(k) === level);
  return keys.length ? sentence(`${names(keys)} come next: ${fingers(keys)}.`) : null;
}

export function nextUp(
  record: LearnerRecord,
  summary: RunSummary,
  runs: readonly RunLog[],
): string {
  const done = 'Nothing is owed now. Any isle will keep your keys warm.';
  if (summary.outcome === 'phase done') return done;
  if (record.checkPassed && !record.phaseDone) return owedWords(record);
  if (summary.outcome === 'travels on') {
    const carried = inOrder(summary.carried.filter((e) => e.kind === 'key').map((e) => e.id));
    if (carried.length) return sentence(workOn(record, carried));
  }
  const moved = summary.outcome === 'passed' || summary.outcome === 'travels on';
  // After the end nothing is being asked for, so no knot or first-days advice is either.
  if (!moved && !record.phaseDone) {
    const knot = fromKnots(record, summary);
    if (knot) return knot;
  }
  const about = aboutKeys(summary);
  const wobbly = roughKeys(record);
  const roughOne = wobbly.find((r) => about.includes(r.key));
  const found = findings(record, runs, Number.POSITIVE_INFINITY);
  const ofThese = found.find((f) => f.keys.some((k) => about.includes(k)));
  // A crossing picked for a key answers about that key before anything else.
  if (summary.focus && !roughOne) {
    if (ofThese) return `${ofThese.title}: ${fingers(ofThese.keys.slice(0, 2))}.`;
    return `Keep ${names(about)} going next time: ${fingers(about)}.`;
  }
  const rough = roughOne ?? wobbly[0];
  if (rough) return `Take care with ${keyName(rough.key)} next: ${fingers([rough.key])}.`;
  if (summary.gate) return 'Replay any isle you like to win more stars.';
  if (moved) {
    const coming = newKeys(summary.nextLevel);
    if (coming) return sentence(coming);
  }
  const finding = ofThese ?? found[0];
  if (finding)
    return finding.keys.length
      ? `${finding.title}: ${fingers(finding.keys.slice(0, 2))}.`
      : `${finding.title}. ${finding.why}`;
  const ahead = moved ? isleFor(summary.nextLevel) : null;
  if (ahead)
    return `Next, ${ahead.name}: ${ahead.skill.charAt(0).toLowerCase()}${ahead.skill.slice(1)}`;
  if (record.phaseDone) return done;
  const onlyRuns = summary.requirements.every((r) => r.met || r.kind === 'runs');
  if (summary.mode === 'level' && onlyRuns)
    return 'One more crossing like that one and the guardian should go.';
  return `Set out again, keeping your hands home: ${fingers(['f', 'j'])}.`;
}
