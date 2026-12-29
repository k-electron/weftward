/** The news at the top of the results, the one line of what got better, and what's next. Pure. */
import type { RunLog } from '../../app/profile.ts';
import { pressesAt } from '../../app/runlog.ts';
import { isleFor } from '../../content/isles.ts';
import { healthy, keyTruth } from '../../content/keytruth.ts';
import { strandFor } from '../../content/strands.ts';
import { byWeakness } from '../../core/index.ts';
import { ALL } from '../../core/layout.ts';
import { runShare } from '../../core/scorer/measures.ts';
import type { Key, LearnerRecord, LetterVerdict, RunSummary } from '../../core/types.ts';
import { checkAhead, checkWords } from '../components/check.ts';
import { type Rise, rises, riseWords } from '../components/keyrow.ts';
import { list, sentence } from '../components/words.ts';
import { dippedKeys, keyName, toldApart } from './analysis.ts';
import { findings } from './findings.ts';
import { BARS, introLevel, PHASE } from './phase.ts';

export interface Better {
  /** False when nothing got better: the text then only says what was practised. */
  improved: boolean;
  text: string;
  /** The keys the text praises, which nothing on the same screen may then fault. */
  keys: Key[];
}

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

/**
 * The presses that went at each key in this crossing, help or none, wrong tries and all: a press
 * is each time a key goes down, not each letter of the line.
 */
function presses(summary: RunSummary): Map<Key, number> {
  const count = new Map<Key, number>();
  const letters: LetterVerdict[] = summary.lines.flatMap((line) => line.letters);
  for (const letter of letters)
    count.set(letter.key, (count.get(letter.key) ?? 0) + pressesAt([letter]));
  return count;
}

/** What they did, which is true and theirs however much help was showing. */
function practised(summary: RunSummary, only: readonly Key[], before: readonly RunLog[]): string {
  const typed = presses(summary);
  const own = only.filter((k) => typed.has(k));
  const keys = inOrder(own.length ? own : typed.keys());
  const total = keys.reduce((n, k) => n + (typed.get(k) ?? 0), 0);
  if (!total) return 'You made the crossing';
  const what = keys.length === ALL.length ? 'all nine keys' : names(keys);
  const first = before.some((r) => r.level === summary.isle) ? '' : ', first time out';
  return `${total.toLocaleString('en-GB')} presses on ${what}${first}`;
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
  record: LearnerRecord,
  rising: readonly Key[],
  keys: readonly Key[],
): { text: string; keys: Key[] } | null {
  // A key is only praised if it is still in good shape, or still filling, now.
  const truth = (k: Key) => keyTruth(record.keys[k]);
  const among = (found: Iterable<Key>, fair: (k: Key) => boolean) =>
    inOrder(found).filter((k) => keys.includes(k) && fair(k));
  const good = (k: Key) => healthy(truth(k));
  const filling = (k: Key) => truth(k).standing === 'filling';
  const are = (some: readonly Key[]) => `${names(some)} ${some.length === 1 ? 'is' : 'are'}`;
  const say = (some: Key[], text: string) => (some.length ? { text, keys: some } : null);
  const moved = (to: 'solid' | 'settling') =>
    summary.changes
      .filter((c) => c.to === to && c.from !== 'solid')
      .filter((c) => to === 'solid' || c.from === 'new')
      .map((c) => c.key);
  const kept = among(summary.newlyKept, good);
  const solid = among(moved('solid'), good);
  const settling = among(moved('settling'), filling);
  const risen = among(rising, filling);
  return (
    say(kept, `${names(kept)} held up on a later visit`) ??
    say(solid, `${are(solid)} solid`) ??
    say(settling, `${are(settling)} getting steady`) ??
    say(risen, `${are(risen)} filling up`)
  );
}

/**
 * The news for the headline. `before` holds the crossings that came before this one, oldest first,
 * `record` the keys as they are now, and `rising` the keys that rose.
 */
export function better(
  summary: RunSummary,
  before: readonly RunLog[],
  record: LearnerRecord,
  rising: readonly Key[] = [],
): Better {
  const typed = presses(summary);
  // An isle whose keys never came up has nothing to say about them.
  const about = aboutKeys(summary).some((k) => typed.has(k)) ? aboutKeys(summary) : [];
  const news = newsOf(summary, record, rising, about.length ? about : ALL);
  if (news) return { improved: true, text: sentence(news.text), keys: news.keys };
  return { improved: false, text: practised(summary, about, before), keys: [] };
}

/** Shares closer than this are about the same. */
const SAME = 2;

/**
 * The one line that answers "am I getting better?". Only like is set against like: the share right
 * first time against the last crossing of the same kind at this isle, or a key against itself. A
 * fall is not pointed at: the figure stands alone. Empty where the isle asks for a share and no key
 * rose, as that ask already gives the figure and a second one could differ from it.
 */
export function betterLine(
  summary: RunSummary,
  before: readonly RunLog[],
  risen: readonly Rise[],
): string {
  const { enough } = runShare(summary.lines, PHASE.stars.judged);
  const whole = (share: number) => Math.round(share * 100);
  const last =
    summary.mode === 'level' && !summary.focus
      ? before.findLast((r) => r.level === summary.isle && r.mode === 'level' && toldApart(r))
      : undefined;
  const now = whole(summary.clean);
  const then = last && whole(last.clean);
  const share = `${now}% right first time`;
  const asked = summary.requirements.some((r) => r.kind === 'score');
  if (!asked && enough && then !== undefined && now - then >= SAME)
    return `${share}, up from ${then}% last time here.`;
  const [rise] = risen;
  if (rise) return riseWords(rise);
  if (asked) return '';
  if (!enough) return 'Help was on for most letters. It steps back by itself as they stick.';
  if (then !== undefined && Math.abs(now - then) < SAME)
    return `${share}, about the same as last time here.`;
  return `${share}.`;
}

/** Up to two of these to name, weakest first. A key just praised, or in good shape, is only kept
 * going.
 */
function workOn(record: LearnerRecord, keys: readonly Key[], praised: readonly Key[] = []): string {
  const faulty = keys.filter((k) => !praised.includes(k) && !healthy(keyTruth(record.keys[k])));
  if (!faulty.length) {
    const two = byWeakness(record, keys).slice(0, 2);
    return `Keep ${names(two)} going next: ${fingers(two)}.`;
  }
  const two = byWeakness(record, faulty).slice(0, 2);
  const first = faulty.length > 2 ? 'first' : 'next';
  return `Work on ${names(two)} ${first}: ${fingers(two)}.`;
}

/** Whether practising now could still keep this key: the first presses of a visit decide. */
function canKeepNow(record: LearnerRecord, key: Key): boolean {
  const k = record.keys[key];
  if (!k?.solid || k.solidSitting === null || k.solidSitting >= record.sitting) return false;
  const missed = k.sittingFirst.filter((right) => !right).length;
  return k.sittingFirst.length < BARS.of && missed <= BARS.of - BARS.solid;
}

/**
 * What the results say about a crossing just ended. `runs` includes it, `before` holds the keys as
 * they were on setting out, and `told` is the summary as the words about what's next should read
 * it. Whatever is praised in the news or in a key's rise is not faulted in the next step.
 */
export function crossingWords(
  record: LearnerRecord,
  before: LearnerRecord['keys'],
  summary: RunSummary,
  told: RunSummary,
  runs: readonly RunLog[],
): { news: string; better: string; next: string; praised: Key[] } {
  const risen = rises(before, record.keys);
  // The crossing just ended is already the newest in the record.
  const earlier = runs.slice(0, -1);
  const news = better(
    summary,
    earlier,
    record,
    risen.map((r) => r.key),
  );
  const praised = [...news.keys, ...risen.map((r) => r.key)];
  return {
    news: news.text,
    better: betterLine(summary, earlier, risen),
    next: nextUp(record, told, runs, praised),
    praised,
  };
}

/** While the check waits for a rest: what the keys still owe it. Null when they owe nothing. */
export function waitingWords(record: LearnerRecord): string | null {
  const owed = byWeakness(record).filter((k) => !record.keys[k]?.kept);
  const loose = owed.filter((k) => !record.keys[k]?.solid);
  const some = loose.length ? loose : owed;
  if (!some.length) return null;
  const one = some.length === 1;
  const who = some.length > 3 ? `${some.length} keys` : names(some);
  const how = some.length > 3 ? '' : ` ${sentence(fingers(some))}.`;
  if (loose.length)
    return `${sentence(who)} ${one ? 'has' : 'have'} to be solid again first.${how}`;
  if (some.some((k) => canKeepNow(record, k)))
    return `${sentence(who)} still ${one ? 'has' : 'have'} to hold up on a later visit. The check can do that, next time you play.`;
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
    return 'Nothing to practise first. One more visit, on another day or after a long break, finishes Phase 1.';
  return `Your next crossing has more ${names(two)} in it: ${fingers(two)}.`;
}

/** The knot still tied that says most about which keys to work on. */
function fromKnots(
  record: LearnerRecord,
  summary: RunSummary,
  praised: readonly Key[],
): string | null {
  const unmet = summary.requirements.filter((r) => !r.met);
  const of = (...kinds: string[]) =>
    unmet.filter((r) => kinds.includes(r.kind)).flatMap((r) => r.missing);

  const loose = inOrder(of('solid', 'unslipped'));
  if (loose.length) return workOn(record, loose, praised);
  // Solid, and only waiting for a later visit to say so: nothing is wrong with these.
  const unkept = inOrder(of('kept'));
  if (unkept.length) {
    const who = unkept.length > 3 ? `${unkept.length} keys` : names(unkept);
    return `${sentence(who)} still ${unkept.length === 1 ? 'has' : 'have'} to hold up on a later visit.`;
  }
  // A move or a pair is not named where one of its keys was just praised.
  const fair = (id: string) => !id.split(/[>/]/).some((k) => praised.includes(k));
  const move = of('moves').find(fair);
  if (move) {
    const [from = '', to = ''] = move.split('>');
    return `Work on the move ${keyName(from)} then ${keyName(to)} next: ${finger(from)}, then ${finger(to)}.`;
  }
  const pair = of('pairs').find(fair);
  if (pair) {
    const [a = '', b = ''] = pair.split(/[>/]/);
    return `Work on telling ${keyName(a)} from ${keyName(b)} next: ${fingers([a, b])}.`;
  }
  const slow = inOrder(of('even')).find((k) => !praised.includes(k));
  if (slow !== undefined)
    return `Get to know ${keyName(slow)} next: it belongs to your ${finger(slow)}.`;
  const kinds = new Set(unmet.map((r) => r.kind));
  if (kinds.has('noticed'))
    return 'Next, catch a slip as it happens: watch the line, not your hands.';
  if (kinds.has('score'))
    return 'Next, get more right first time: let each finger rest home between presses.';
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
  /** The keys praised on the same screen. */
  praised: readonly Key[] = [],
): string {
  const done = 'Nothing is owed now. Any isle will keep your keys warm.';
  if (summary.outcome === 'phase done') return done;
  if (record.checkPassed && !record.phaseDone) return owedWords(record);
  const opened = summary.gateOpened ? isleFor(summary.gateOpened) : null;
  if (opened) {
    // The check waits for a rest even once the stars are there.
    const check = checkAhead(record);
    if (check && !check.open) return `You have the stars. ${checkWords(check)}`;
    return `You have the stars. ${opened.name} is open now.`;
  }
  if (summary.outcome === 'travels on') {
    const carried = inOrder(summary.carried.filter((e) => e.kind === 'key').map((e) => e.id));
    if (carried.length) return sentence(workOn(record, carried, praised));
  }
  const moved = summary.outcome === 'passed' || summary.outcome === 'travels on';
  // After the end nothing is being asked for, so no knot or first-days advice is either.
  if (!moved && !record.phaseDone) {
    const knot = fromKnots(record, summary, praised);
    if (knot) return knot;
  }
  const about = aboutKeys(summary);
  const dipped = dippedKeys(record).filter((r) => !praised.includes(r.key));
  const ownDipped = dipped.find((r) => about.includes(r.key));
  const found = findings(record, runs, Number.POSITIVE_INFINITY).filter(
    (f) => !f.keys.some((k) => praised.includes(k)),
  );
  const ofThese = found.find((f) => f.keys.some((k) => about.includes(k)));
  // A crossing picked for a key answers about that key before anything else.
  if (summary.focus && !ownDipped) {
    if (ofThese) return `${ofThese.title}: ${fingers(ofThese.keys.slice(0, 2))}.`;
    return `Keep ${names(about)} going next time: ${fingers(about)}.`;
  }
  const care = ownDipped ?? dipped[0];
  if (care) return `Give ${keyName(care.key)} a little care next: ${fingers([care.key])}.`;
  if (summary.gate) return 'Replay any isle you like to win more stars.';
  if (moved && !record.phaseDone) {
    const coming = newKeys(summary.nextLevel);
    if (coming) return sentence(coming);
  }
  const finding = ofThese ?? found[0];
  if (finding)
    return finding.keys.length
      ? `${finding.title}: ${fingers(finding.keys.slice(0, 2))}.`
      : `${finding.title}. ${finding.why}`;
  // Once the phase is done there is no isle ahead, however the crossing went.
  const ahead = moved && !record.phaseDone ? isleFor(summary.nextLevel) : null;
  if (ahead)
    return `Next, ${ahead.name}: ${ahead.skill.charAt(0).toLowerCase()}${ahead.skill.slice(1)}`;
  if (record.phaseDone) return done;
  const onlyRuns = summary.requirements.every((r) => r.met || r.kind === 'runs');
  if (summary.mode === 'level' && onlyRuns)
    return 'One more crossing like that one and the guardian should go.';
  return `Set out again, keeping your hands home: ${fingers(['f', 'j'])}.`;
}
