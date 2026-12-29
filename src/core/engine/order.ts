/** Turns one line's settings and the learner's record into an order for the generator. */
import type { Level, Phase, Settings } from '../config/types.ts';
import { HOME } from '../layout.ts';
import { confusedPairs, keyState, weakKeys } from '../learner/record.ts';
import type { Key, KeyState, LearnerRecord, LineOrder } from '../types.ts';

/** Every key introduced up to and including a level. */
export function metKeys(phase: Phase, level: number): Key[] {
  const met = new Set(phase.levels.slice(0, level).flatMap((l) => l.newKeys));
  return HOME.filter((key) => met.has(key));
}

function chooseKeys(phase: Phase, number: number, choice: string, record: LearnerRecord): Key[] {
  const met = metKeys(phase, number);
  const fresh = (phase.levels[number - 1] as Level).newKeys;
  let keys: readonly Key[];
  if (choice === 'met') keys = met;
  else if (choice === 'new') keys = met.filter((k) => fresh.includes(k));
  else if (choice === 'old') keys = met.filter((k) => !fresh.includes(k));
  else if (choice === 'known') keys = HOME.filter((k) => (record.keys[k]?.judged ?? 0) > 0);
  else if (choice === 'weak') {
    const weak = weakKeys(record);
    keys = met.filter((k) => weak.includes(k));
  } else keys = met.filter((k) => choice.includes(k));
  return keys.length > 0 ? [...keys] : met;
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

export function orderLine(
  phase: Phase,
  number: number,
  settings: Settings,
  record: LearnerRecord,
  seed: number,
): Ordered {
  const keys = chooseKeys(phase, number, settings.keys, record);
  const why: string[] = [];

  let pairs =
    settings.pairs === 'none'
      ? []
      : settings.pairs === 'own'
        ? confusedPairs(record)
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

  const behind = settings.feed ? behindKeys(phase, keys, record) : new Set<Key>();
  const weights: Record<Key, number> = {};
  const fed: string[] = [];
  for (const key of keys) {
    let weight = 1;
    if (settings.feed) {
      const state = stateOf(record, key);
      if (state !== 'solid') weight = phase.weights[state];
      if (behind.has(key)) weight = Math.max(weight, phase.weights.behind);
      if (weight > 1) fed.push(spell(key));
    }
    weight *= settings.extra[key] ?? 1;
    if (pairs.some((pair) => pair.includes(key))) weight *= phase.weights.pairs;
    weights[key] = weight;
  }
  if (fed.length > 0) why.push(`Extra presses for ${fed.join(', ')}`);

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
    },
    why,
  };
}

function spell(keys: string): string {
  return keys.toUpperCase().split('').join(' and ');
}
