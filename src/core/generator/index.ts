/**
 * Writes one line to order. Spend the press budget first, then place readable parts, then
 * finger moves, then check the rules and the goal. Readable text gives way before the goal,
 * the goal before the budget's last press or two, and the rules never.
 */
import { createRng, type Rng } from '../rng.ts';
import type { GeneratedLine, Key, LineOrder, LinePart, MoveKind } from '../types.ts';
import { meetsGoal, presses, readablePresses } from './goal.ts';
import { buildMove, MAX_GROUP, type MoveSource } from './moves.ts';
import { pickReadable } from './readable.ts';
import { followsRules, groupAllowed, tripleFree } from './rules.ts';

const ATTEMPTS = 40;

type Budget = Record<Key, number>;

/** Shares `size` presses among the keys by weight, to the last press. */
export function allocate(order: LineOrder, rng: Rng): Budget {
  const weights = order.keys.map((k) => Math.max(0, order.weights[k] ?? 1));
  const total = weights.reduce((a, b) => a + b, 0);
  const shares = order.keys.map((key, i) => {
    const exact = total ? (order.size * (weights[i] ?? 0)) / total : order.size / order.keys.length;
    return { key, whole: Math.floor(exact), rest: exact - Math.floor(exact) };
  });
  let spare = order.size - shares.reduce((sum, s) => sum + s.whole, 0);
  const budget: Budget = {};
  for (const s of rng.shuffle(shares).sort((a, b) => b.rest - a.rest)) {
    budget[s.key] = s.whole + (spare-- > 0 ? 1 : 0);
  }
  return budget;
}

/** For a mix-up line that keeps failing: move a press or two onto the confused keys. */
function lean(order: LineOrder, budget: Budget, by: number): Budget {
  const out = { ...budget };
  const inPair = (k: Key) => order.pairs.some((p) => p.includes(k));
  const others = order.keys.filter((k) => !inPair(k));
  for (const key of order.keys.filter(inPair)) {
    for (let n = 0; n < by; n++) {
      const donor = others
        .filter((k) => (out[k] ?? 0) > Math.max(0, (budget[k] ?? 0) - 2))
        .sort((a, b) => (out[b] ?? 0) - (out[a] ?? 0))[0];
      if (!donor) return out;
      out[donor] = (out[donor] ?? 0) - 1;
      out[key] = (out[key] ?? 0) + 1;
    }
  }
  return out;
}

/** Fills the line with finger moves until `size` presses are spent. */
function addMoves(source: MoveSource, order: LineOrder, parts: LinePart[]): boolean {
  const { rng } = source;
  const kinds = (Object.keys(order.moves) as MoveKind[]).filter((k) => (order.moves[k] ?? 0) > 0);
  if (kinds.length === 0) kinds.push('any');
  let room = order.size - parts.reduce((sum, p) => sum + presses(p.text), 0);
  const seen = (text: string) => parts.filter((p) => p.text === text).length;

  const spend = (group: string) => {
    for (const k of group) source.left[k] = (source.left[k] ?? 0) - 1;
    room -= group.length;
  };

  // A line that is mostly lone letters is dull, however much the step leans on them.
  const singles = Math.ceil(order.size / 4);
  // Few keys make few groups, so a mix-up line tries harder not to say one twice.
  const copies = order.goal === 'mix-ups' ? 1 : 2;

  const next = (): LinePart | null => {
    const full = parts.filter((p) => p.kind === 'single').length >= singles;
    const asked = kinds.filter((k) => !(full && k === 'single'));
    const inTurn: MoveKind[] = [];
    while (asked.length) {
      const kind = rng.weighted(asked, (k) => order.moves[k] ?? 1);
      asked.splice(asked.indexOf(kind), 1);
      inTurn.push(kind);
    }
    // Plain pairs and mixes stand in when what's left can't make any move that was asked for.
    for (const kind of [...inTurn, 'pair', 'any'] as const) {
      for (let tries = 0; tries < 3; tries++) {
        const text = buildMove(kind, source);
        if (!text || text.length > room) continue;
        // One key doubled tells nothing apart; its presses are tucked into other groups instead.
        const lone = text.length > 1 && new Set(text).size === 1;
        if (lone && (order.mixed || order.goal === 'mix-ups')) continue;
        if (room - text.length === 1 && !kinds.includes('single')) continue;
        if (seen(text) < copies || tries === 2) return { text, kind };
      }
    }
    return null;
  };

  while (room > 0) {
    const part = next();
    if (!part) break;
    parts.push(part);
    spend(part.text);
  }
  while (room > 0 && ((order.mixed && stretch(source, parts, true)) || stretch(source, parts))) {
    room--;
  }
  return room === 0;
}

/**
 * Tucks one more press into a finger move that has space for it. With `apart`, only where it makes
 * no double, so a key that is owed a lot doesn't pile up beside itself.
 */
function stretch(source: MoveSource, parts: LinePart[], apart = false): boolean {
  const byNeed = source.rng
    .shuffle(source.keys)
    .sort((a, b) => (source.left[b] ?? 0) - (source.left[a] ?? 0));
  const moves = source.rng
    .shuffle(parts.filter((p) => !['piece', 'nonsense', 'word', 'phrase'].includes(p.kind)))
    .sort((a, b) => a.text.length - b.text.length);
  for (const key of byNeed) {
    for (const part of moves) {
      if (part.text.length >= MAX_GROUP) continue;
      for (let at = part.text.length; at >= 0; at--) {
        if (apart && (part.text[at - 1] === key || part.text[at] === key)) continue;
        const text = part.text.slice(0, at) + key + part.text.slice(at);
        if (!tripleFree(text) || !groupAllowed(text)) continue;
        part.text = text;
        if (part.kind === 'single') part.kind = 'any';
        source.left[key] = (source.left[key] ?? 0) - 1;
        return true;
      }
    }
  }
  return false;
}

/** Shuffles the parts, keeping repeats apart and no seam that breaks a rule. */
function arrange(rng: Rng, order: LineOrder, parts: readonly LinePart[]): LinePart[] | null {
  const pool = rng.shuffle(parts);
  const line: LinePart[] = [];
  while (pool.length) {
    const last = line.at(-1);
    const ok = (p: LinePart) => !last || followsRules([...line, p], order.keys, order.wordKeys);
    let at = pool.findIndex((p) => ok(p) && p.text !== last?.text);
    if (at === -1) at = pool.findIndex(ok);
    if (at === -1) return null;
    line.push(...pool.splice(at, 1));
  }
  return followsRules(line, order.keys, order.wordKeys) ? line : null;
}

function write(rng: Rng, order: LineOrder, budget: Budget, read: number): LinePart[] | null {
  const left = { ...budget };
  const wanted = Math.round(read * order.size);
  const slack = order.goal === 'readable' ? 2 : 1;
  const parts = wanted > 0 ? pickReadable(rng, order, left, wanted, slack) : [];
  const source: MoveSource = { rng, keys: order.keys, left, pairs: order.pairs };
  return addMoves(source, order, parts) ? arrange(rng, order, parts) : null;
}

/** How far a line is from what was ordered. 0 is spot on. */
function cost(order: LineOrder, budget: Budget, parts: LinePart[], goalMet: boolean): number {
  const text = parts.map((p) => p.text).join('');
  const drift = order.keys.reduce((sum, k) => {
    const off = Math.abs(text.split(k).length - 1 - (budget[k] ?? 0));
    return sum + Math.max(0, off - 1) * 10 + Math.max(0, off - 2) * 40;
  }, 0);
  // "About" the share asked for: within a fifth is close enough to stop looking.
  const enough = Math.floor(order.read * order.size * 0.8);
  const short = Math.max(0, enough - readablePresses(parts));
  return (goalMet ? 0 : 1000) + drift + short;
}

/** For orders nothing else can fill: single keys in turn, as far as the rules allow. */
function plain(order: LineOrder): LinePart[] {
  const size = order.keys.length > 1 ? order.size : Math.min(order.size, 2 * order.keys.length);
  return Array.from({ length: size }, (_, i) => ({
    text: order.keys[i % order.keys.length] as string,
    kind: 'single',
  }));
}

export function generateLine(order: LineOrder): GeneratedLine {
  const rng = createRng(order.seed);
  const budget = allocate(order, rng);
  let best: { parts: LinePart[]; goalMet: boolean; cost: number } | undefined;

  for (let attempt = 0; attempt < ATTEMPTS && order.keys.length > 0; attempt++) {
    // Later tries give up readable text, then bend the budget towards the goal.
    const late = order.goal === 'mix-ups' ? Math.floor(attempt / 8) : 0;
    const read = order.read * (1 - Math.min(late, 4) / 4);
    const parts = write(
      rng,
      order,
      late > 1 ? lean(order, budget, Math.min(late - 1, 2)) : budget,
      read,
    );
    if (!parts) continue;
    const goalMet = meetsGoal(order, parts);
    const c = cost(order, budget, parts, goalMet);
    if (!best || c < best.cost) best = { parts, goalMet, cost: c };
    if (best.cost === 0 || (attempt >= 12 && goalMet && best.cost <= 20)) break;
  }

  const parts = best?.parts ?? plain(order);
  return {
    text: parts.map((p) => p.text).join(' '),
    parts,
    goalMet: best?.goalMet ?? meetsGoal(order, parts),
  };
}
