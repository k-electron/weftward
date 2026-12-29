/** Turns one line's settings and the learner's record into an order for the generator. */
import type { Level, Phase, Settings } from '../config/types.ts';
import { HOME, KEYS, LEFT, RIGHT } from '../layout.ts';
import { confusedPairs, keyState, slowKeys, weakKeys } from '../learner/record.ts';
import type { Key, KeyState, LearnerRecord, LineOrder } from '../types.ts';

/** Every key introduced up to and including a level. */
export function metKeys(phase: Phase, level: number): Key[] {
  const met = new Set(phase.levels.slice(0, level).flatMap((l) => l.newKeys));
  return HOME.filter((key) => met.has(key));
}

/** Choices that follow the learner or the level, so they can come down to one key. */
const CAN_BE_LONE: readonly string[] = ['weak', 'new', 'old'];

/**
 * One key alone can't make a finger move. Its company is the next key on the same hand, towards the
 * index finger, and that hand's index finger key; the other side where those run out.
 */
function withPartners(key: Key, met: readonly Key[]): Key[] {
  const inwards = LEFT.includes(key) ? LEFT : [...RIGHT].reverse();
  const at = inwards.indexOf(key);
  const near = [inwards[at + 1], inwards.at(-1), inwards[at - 1], inwards[at - 2]].filter(
    (other): other is Key => other !== undefined && other !== key && met.includes(other),
  );
  const company = [...new Set(near)].slice(0, 2);
  return met.filter((k) => k === key || company.includes(k));
}

function chooseKeys(
  phase: Phase,
  number: number,
  choice: string,
  record: LearnerRecord,
  slow: ReadonlySet<Key>,
): Key[] {
  const met = metKeys(phase, number);
  const fresh = (phase.levels[number - 1] as Level).newKeys;
  let keys: readonly Key[];
  if (choice === 'met') keys = met;
  else if (choice === 'new') keys = met.filter((k) => fresh.includes(k));
  else if (choice === 'old') keys = met.filter((k) => !fresh.includes(k));
  else if (choice === 'known') {
    // A warm-up is for what was learned before: this level's new keys follow it until solid.
    const typed = HOME.filter((k) => (record.keys[k]?.judged ?? 0) > 0);
    const old = typed.filter((k) => !fresh.includes(k) || record.keys[k]?.solid);
    keys = old.length > 1 ? old : typed;
  } else if (choice === 'weak') {
    const weak = weakKeys(record);
    keys = met.filter((k) => weak.includes(k) || slow.has(k));
  } else keys = met.filter((k) => choice.includes(k));
  if (keys.length === 1 && CAN_BE_LONE.includes(choice)) return withPartners(keys[0] as Key, met);
  return keys.length > 0 ? [...keys] : met;
}

/** Every two keys that sit side by side under one hand. */
function neighbours(keys: readonly Key[]): string[] {
  return keys.flatMap((a) =>
    keys
      .filter((b) => KEYS[b]?.hand === KEYS[a]?.hand && KEYS[b]?.col === (KEYS[a]?.col ?? 0) + 1)
      .map((b) => a + b),
  );
}

/** Raises the weights of some keys until together they have `share` of the presses. */
function leanOn(weights: Record<Key, number>, some: ReadonlySet<Key>, share: number): void {
  let mine = 0;
  let rest = 0;
  for (const [key, weight] of Object.entries(weights)) {
    if (some.has(key)) mine += weight;
    else rest += weight;
  }
  const by = (share * rest) / ((1 - share) * mine);
  if (!(by > 1) || !Number.isFinite(by)) return;
  for (const key of some) weights[key] = (weights[key] ?? 0) * by;
}

export function stateOf(record: LearnerRecord, key: Key): KeyState {
  const kept = record.keys[key];
  return kept ? keyState(kept) : 'new';
}

/** Keys whose clean presses lag the others, while they still owe practice. */
function behindKeys(phase: Phase, keys: readonly Key[], record: LearnerRecord): Set<Key> {
  const clean = (key: Key) => Math.min(record.keys[key]?.clean ?? 0, phase.total.presses);
  const mean = keys.reduce((sum, key) => sum + clean(key), 0) / keys.length;
  return new Set(keys.filter((key) => clean(key) < phase.behind * mean));
}

export interface Ordered {
  order: LineOrder;
  why: string[];
}

/** The share of a line's presses that keys asked for get: enough that no line goes without. */
const FOCUS_SHARE = 0.4;

export function orderLine(
  phase: Phase,
  number: number,
  settings: Settings,
  record: LearnerRecord,
  seed: number,
  /** Keys the learner asked for. The level has taught them. */
  focus: readonly Key[] = [],
): Ordered {
  // Where a level asks every key to come evenly, a slow one needs work as much as a weak one.
  const { even } = (phase.levels[number - 1] as Level).pass;
  const slow = new Set(even === undefined ? [] : slowKeys(record, even));
  const chosen = chooseKeys(phase, number, settings.keys, record, slow);
  const keys = [...chosen, ...focus.filter((k) => !chosen.includes(k))];
  const why: string[] = [];

  let pairs =
    settings.pairs === 'none'
      ? []
      : settings.pairs === 'own'
        ? confusedPairs(record).slice(0, phase.mixupPairs)
        : settings.pairs;
  const moves = { ...settings.moves };
  if (settings.feed) {
    const owed = record.loose.flatMap((end) =>
      end.kind === 'move' || end.kind === 'pair' ? [end.id.replace(/[^a-z;]/g, '')] : [],
    );
    const inPlay = owed.filter((pair) => [...pair].every((key) => keys.includes(key)));
    if (inPlay.length > 0) {
      pairs = [...pairs, ...inPlay];
      moves.mixup = Math.max(moves.mixup ?? 0, 1);
      why.push(`Still to tie off: ${[...new Set(inPlay)].map(spell).join(', ')}`);
    }
  }
  pairs = [...new Set(pairs.map((pair) => [...pair].slice(0, 2).join('')))].filter((pair) =>
    [...pair].every((key) => keys.includes(key)),
  );
  // With no mix-ups on record, a line about them works on every pair of neighbours.
  if (settings.goal === 'mix-ups' && pairs.length === 0) pairs = neighbours(keys);

  const behind = settings.feed ? behindKeys(phase, keys, record) : new Set<Key>();
  const owes = (key: Key) => Math.max(0, phase.total.presses - (record.keys[key]?.clean ?? 0));
  // Nothing owed by any key leaves them all even.
  const most = settings.owed === null ? 0 : Math.max(0, ...keys.map(owes));
  // The confused keys of a mix-up line get their share below, so `extra` is for the others.
  const confused = new Set(settings.goal === 'mix-ups' ? pairs.join('') : '');
  const weights: Record<Key, number> = {};
  const fed: string[] = [];
  const due: string[] = [];
  for (const key of keys) {
    let weight = 1;
    if (settings.feed) {
      const state = stateOf(record, key);
      if (state !== 'solid') weight = phase.weights[state];
      else if (slow.has(key)) weight = phase.weights.new;
      if (behind.has(key) && most === 0) weight = Math.max(weight, phase.weights.behind);
      if (weight > 1) fed.push(spell(key));
    }
    if (most > 0) {
      weight *= Math.max(settings.owed as number, owes(key) / most);
      if (owes(key) > 0) due.push(spell(key));
    }
    if (!confused.has(key)) weight *= settings.extra[key] ?? 1;
    if (pairs.some((pair) => pair.includes(key))) weight *= phase.weights.pairs;
    weights[key] = weight;
  }
  if (confused.size > 0) leanOn(weights, confused, phase.mixupShare);
  if (focus.length > 0) {
    leanOn(weights, new Set(focus), FOCUS_SHARE);
    why.push(`You asked to practise ${focus.map(spell).join(', ')}`);
  }
  if (fed.length > 0) why.push(`Extra presses for ${fed.join(', ')}`);
  if (due.length > 0) why.push(`Practice still owed on ${due.join(', ')}`);

  return {
    order: {
      keys,
      size: settings.size,
      weights,
      wordKeys: keys.filter((key) => stateOf(record, key) === 'solid'),
      moves,
      pairs,
      read: settings.read,
      kinds: settings.kinds,
      longest: settings.longest,
      goal: settings.goal,
      seed,
      // A key that is owed a lot would otherwise end up in walls of its own.
      mixed: most > 0,
    },
    why,
  };
}

function spell(keys: string): string {
  return keys.toUpperCase().split('').join(' and ');
}
