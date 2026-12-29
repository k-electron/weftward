/** One run to one isle: the loom, the swarm, the charm pick and the guardian's knots. */
import { createRng } from '../core/rng.ts';
import type { Key, LineGoal, Requirement } from '../core/types.ts';
import { CHARMS, charmById, STARTER_CHARMS, unlearned } from './charms.ts';
import { createLoom, replay } from './loom.ts';
import { createSwarm } from './moths.ts';
import { barFor, counted, isNewBest, MARK_DUST, marksFor, pullSize, sum } from './pull.ts';
import { TOWN } from './shop.ts';
import type {
  ByHeld,
  Charm,
  CharmId,
  Crossing,
  GameEvent,
  LineRecord,
  Marks,
  MothFell,
  Rarity,
  TownPiece,
} from './types.ts';

export interface CrossingOptions {
  level: number;
  seed: number;
  /** Seed for the charms on offer, if they should not follow `seed`. */
  draftSeed?: number;
  charmsKnown: readonly CharmId[];
  /** Ids of the town pieces built. */
  town: readonly string[];
  keysInPlay: readonly Key[];
  weakestKey: Key | null;
  /** What this isle's lines are built to do. */
  goal?: LineGoal;
  /** The most any line has shown in earlier crossings. */
  topLine?: number;
  /** The last isle's guardian stays until the whole phase is done. */
  finalIsle?: boolean;
  /** A replay: its knots send nobody off, so there is no `allLoose`. */
  practice?: boolean;
  /** The charms held from earlier crossings of this visit. */
  held?: readonly CharmId[];
  /** Whether this crossing still has its charm pick: before line 1, or after the warm-up. */
  pick?: boolean;
  /** The last line of the crossing before, for the cards to show their worth on. */
  last?: LineRecord | null;
  /** The best lines by charms held, from earlier crossings, each as if Tension had started at 1. */
  bests?: ByHeld;
  /** The fewest lines this crossing can take, warm-up included: what marks and bests count. */
  fewest?: number;
  /** The best Weave a line so far holding this many charms. Omit for a crossing with no marks. */
  rateFor?: (held: number) => number;
  /** Lines with no help that open this crossing. The charm is dealt after them. */
  warmup?: number;
  /** The charms dealt last crossing: others come first this time. */
  lastOpening?: readonly CharmId[];
}

/** The most charms a visit holds. */
export const MAX_HELD = 5;

/** Knots about keys, which only come undone when a key really slips. */
const SLIPS: ReadonlySet<Requirement['kind']> = new Set(['solid', 'unslipped']);
const RARITY_WEIGHT: Record<Rarity, number> = { common: 10, fine: 7, rare: 3, storied: 1.5 };

export function createCrossing(opts: CrossingOptions): Crossing {
  const { level, seed, keysInPlay, weakestKey } = opts;
  const perks = new Set<TownPiece['perk']>(
    TOWN.filter((t) => opts.town.includes(t.id)).map((t) => t.perk),
  );
  const known = new Set([...STARTER_CHARMS, ...opts.charmsKnown]);

  const loom = createLoom(weakestKey);
  loom.state.charms = [...(opts.held ?? [])].slice(0, MAX_HELD);
  // Its own stream, so that rerolling never changes which moths come.
  const swarm = createSwarm(seed ^ 0x6d6f7468);
  const draftRng = createRng(opts.draftSeed ?? seed);

  let dust = 0;
  let felled = 0;
  let lineDust = 0;
  /** Fractions of a mote, kept until they add up. */
  let spare = 0;
  let choices: Charm[] | null = null;
  const warmup = opts.warmup ?? 0;
  let owed = opts.pick ?? true;
  const due = () => owed && loom.state.line >= warmup;
  let rerolls = perks.has('reroll') ? 1 : 0;
  /** Ids of knots that have been shown loose, and the latest reading of every knot. */
  const loose = new Set<string>();
  let knots: Requirement[] = [];
  let saidAllLoose = false;
  const fewest = opts.fewest ?? 0;
  /** Earlier bests by charms held, with this crossing's lines added as they are woven. */
  const lines: ByHeld = { ...opts.bests, [level]: { ...opts.bests?.[level] } };
  const heldBest: Record<number, number> = {};
  const lineWeaves: number[] = [];
  let bestsSaid = 0;
  let top = opts.topLine ?? 0;
  let last: LineRecord | null = opts.last ?? null;
  /** What was dealt last: it comes round again only when there is nothing else. */
  let dealt = new Set<CharmId>(opts.lastOpening);
  let opening: CharmId[] = [...(opts.lastOpening ?? [])];
  let marks: Marks | null = null;

  /** Marks go by the charms held, so they are set again when those change. None passed rings twice. */
  function setMarks(): void {
    const rate = opts.rateFor?.(loom.state.charms.length) ?? 0;
    if (!rate || fewest <= 0) return;
    const fresh = marksFor(rate, fewest);
    fresh.filled = sum(counted(lineWeaves, fewest));
    fresh.passed = marks?.passed ?? 0;
    marks = fresh;
  }
  setMarks();

  /** The hand with `id` in it, in place of `drop` if there is no room. Null if that can't be. */
  function withCharm(id: CharmId, drop?: CharmId): CharmId[] | null {
    const held = loom.state.charms;
    if (!charmById(id) || held.includes(id)) return null;
    if (held.length < MAX_HELD) return [...held, id];
    return drop && held.includes(drop) ? held.map((c) => (c === drop ? id : c)) : null;
  }

  function settle(charms: CharmId[]): void {
    loom.state.charms = charms;
    choices = null;
    owed = false;
    setMarks();
  }

  const size = perks.has('fourthCharm') ? 4 : 3;

  function pool(): Charm[] {
    const open = CHARMS.filter(
      (c) =>
        known.has(c.id) &&
        !loom.state.charms.includes(c.id) &&
        unlearned(c, keysInPlay).length === 0 &&
        (!c.weakest || weakestKey !== null) &&
        (c.fromLevel ?? 1) <= level,
    );
    // Charms ill suited to this isle stay away, unless that would leave nothing to choose from.
    const suited = open.filter((c) => !(opts.goal && c.notOn?.includes(opts.goal)));
    return suited.length < size ? open : suited;
  }

  function deal(): Charm[] | null {
    const all = pool();
    const fresh = all.filter((c) => !dealt.has(c.id));
    const stale = all.filter((c) => dealt.has(c.id));
    const offer: Charm[] = [];
    while (offer.length < size && fresh.length + stale.length > 0) {
      // Cards that pull different ways make a real choice. New ones come before old ones, but
      // never three that add to the same thing while any other can be had.
      const other = (c: Charm) => offer.every((o) => o.adds !== c.adds);
      const alike = (c: Charm) => offer.length > 1 && offer.every((o) => o.adds === c.adds);
      const left =
        [
          fresh.filter(other),
          fresh.filter((c) => !alike(c)),
          stale.filter(other),
          fresh,
          stale,
        ].find((list) => list.length > 0) ?? [];
      const pick = draftRng.weighted(left, (c) => RARITY_WEIGHT[c.rarity]);
      offer.push(pick);
      for (const from of [fresh, stale]) {
        if (from.includes(pick)) from.splice(from.indexOf(pick), 1);
      }
    }
    dealt = new Set(offer.map((c) => c.id));
    if (offer.length > 0) opening = [...dealt];
    return offer.length > 0 ? offer : null;
  }

  function reap(moths: MothFell[], events: GameEvent[], bonus = 0) {
    const caught = moths.reduce((n, m) => n + m.dust, 0);
    felled += moths.length;
    lineDust += caught;
    dust += caught + bonus;
    if (moths.length > 0 || bonus > 0) {
      events.push({ type: 'felled', moths, dust: caught + bonus });
    }
  }

  const times = () => (perks.has('dustTenth') ? 1.1 : 1);

  return {
    loom: loom.state,
    moths: swarm.moths,
    get dust() {
      return dust;
    },
    get marks() {
      return marks;
    },
    get rerolls() {
      return rerolls;
    },
    get knots() {
      // A key that has slipped is never shown as held.
      return knots.map((r) =>
        loose.has(r.id) && !r.met && !SLIPS.has(r.kind)
          ? { ...r, have: r.need, met: true, notEnough: false, missing: [] }
          : r,
      );
    },

    lineStart(parts, text) {
      loom.lineStart(parts, text);
      lineDust = 0;
      const left = swarm.drift();
      const wave = swarm.spawn(text.length, loom.state.line);
      return [
        ...(left.length > 0 ? [{ type: 'escaped' as const, ids: left }] : []),
        { type: 'spawn', moths: wave },
      ];
    },

    press(reply, expected, hit) {
      const out = loom.press(reply, expected, hit);
      const caught = [...(out.needle ? swarm.needle() : []), ...(out.volley ? swarm.volley() : [])];
      reap(caught, out.events);
      const { gone, arrived } = swarm.beat();
      if (gone.length > 0) out.events.push({ type: 'escaped', ids: gone });
      if (arrived.length > 0) out.events.push({ type: 'spawn', moths: arrived });
      return out.events;
    },

    handMoved(index) {
      loom.handMoved(index);
    },

    lineEnd(_score, before, after, final = false) {
      const held = loom.state.charms.length;
      const out = loom.lineEnd();
      last = out.line;
      // Judged apart from the Tension it inherited.
      const worth = replay(out.line, loom.state.charms, 1, weakestKey).weave;
      // Past every line before it, in this crossing or any other.
      const record = isNewBest(out.weave, top, bestsSaid);
      if (record) bestsSaid += 1;
      top = Math.max(top, out.weave);
      const size = record ? 'best' : pullSize(worth, barFor(lines, level, held));
      const byHeld = lines[level] as Record<number, number>;
      byHeld[held] = Math.max(byHeld[held] ?? 0, worth);
      lineWeaves.push(out.weave);
      if (fewest <= 0 || lineWeaves.length <= fewest) {
        heldBest[held] = Math.max(heldBest[held] ?? 0, worth);
      }
      const { thread, tension, times: multiplied, weave, fullyClean, steps } = out;
      const events: GameEvent[] = [
        ...out.events,
        { type: 'pull', thread, tension, times: multiplied, weave, fullyClean, steps, size },
      ];
      // Moths are caught by the line's own worth, so that carried Tension mints no dust.
      const caught = swarm.pull(worth);
      const owedDust = caught.reduce((n, m) => n + m.dust, 0);
      const extra = (lineDust + owedDust) * (times() - 1) + spare;
      const bonus = Math.floor(extra);
      spare = extra - bonus;
      reap(caught, events, bonus);

      if (marks) {
        marks.filled = sum(counted(lineWeaves, fewest));
        while (
          marks.passed < marks.at.length &&
          marks.filled >= (marks.at[marks.passed] as number)
        ) {
          const bonus = MARK_DUST[marks.passed] as number;
          dust += bonus;
          events.push({ type: 'mark', index: marks.passed, dust: bonus });
          marks.passed += 1;
        }
      }
      knots = after;
      for (const r of before) if (r.met) loose.add(r.id);
      for (const requirement of after) {
        if (requirement.met && !loose.has(requirement.id)) {
          loose.add(requirement.id);
          events.push({ type: 'knot', requirement });
        }
      }
      const allHold = after.length > 0 && after.every((r) => r.met);
      if (allHold && !saidAllLoose && !final && !opts.practice) {
        saidAllLoose = true;
        events.push({ type: 'allLoose' });
      }
      return events;
    },

    draft() {
      if (!due()) return null;
      choices ??= deal();
      return choices && [...choices];
    },

    take(id, drop) {
      const next = choices?.some((c) => c.id === id) ? withCharm(id, drop) : null;
      if (next) settle(next);
    },

    skip() {
      if (due() && loom.state.charms.length >= MAX_HELD) settle(loom.state.charms);
    },

    get full() {
      return loom.state.charms.length >= MAX_HELD;
    },

    preview(id, drop) {
      const next = withCharm(id, drop);
      if (!next || !last) return null;
      const weave = (charms: readonly CharmId[]) =>
        replay(last as LineRecord, charms, (last as LineRecord).tension, weakestKey).weave;
      return { from: weave(loom.state.charms), to: weave(next) };
    },

    get last() {
      return last;
    },

    reroll() {
      if (!due() || !choices || rerolls === 0) return null;
      rerolls -= 1;
      choices = deal();
      return choices && [...choices];
    },

    finish({ outcome, requirements }) {
      const events: GameEvent[] = [];
      if (outcome === 'phase done' || (outcome === 'passed' && !opts.finalIsle)) {
        const caught = swarm.sweep();
        const owed = caught.reduce((n, m) => n + m.dust, 0) * (times() - 1) + spare;
        reap(caught, events, Math.floor(owed));
        events.push({ type: 'guardianLeaves' });
      }
      const first = counted(lineWeaves, fewest);
      return {
        level,
        dust,
        weave: loom.state.weave,
        bestLine: Math.max(0, ...first),
        topLine: Math.max(0, ...lineWeaves),
        lines: [...lineWeaves],
        counting: Math.max(0, fewest - warmup),
        heldBest,
        held: loom.state.charms.length,
        felled,
        rate: fewest > 0 && first.length >= fewest ? sum(first) / fewest : null,
        retied: requirements.filter((r) => !r.met && loose.has(r.id)),
        opening,
        events,
      };
    },
  };
}
