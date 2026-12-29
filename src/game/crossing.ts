/** One run to one isle: the loom, the swarm, the charm drafts and the guardian's knots. */
import { createRng } from '../core/rng.ts';
import type { Key, Requirement } from '../core/types.ts';
import { CHARMS, charmById, STARTER_CHARMS } from './charms.ts';
import { createLoom } from './loom.ts';
import { createSwarm } from './moths.ts';
import { barFor, filledBy, MARK_DUST, marksFor } from './pull.ts';
import { TOWN } from './shop.ts';
import type {
  ByHeld,
  Charm,
  CharmId,
  Crossing,
  GameEvent,
  MothFell,
  Rarity,
  TownPiece,
} from './types.ts';

export interface CrossingOptions {
  level: number;
  seed: number;
  /** Seed for the charm drafts, if they should not follow `seed`. */
  draftSeed?: number;
  charmsKnown: readonly CharmId[];
  /** Ids of the town pieces built. */
  town: readonly string[];
  keysInPlay: readonly Key[];
  weakestKey: Key | null;
  /** The last isle's guardian stays until the whole phase is done. */
  finalIsle?: boolean;
  /** A replay: its knots send nobody off, so there is no `allLoose`. */
  practice?: boolean;
  /** The best line on this isle from earlier crossings. 0 or absent on a first visit. */
  bestLine?: number;
  /** The best lines by charms held, from earlier crossings. */
  held?: ByHeld;
  /** The fewest lines this crossing can take, warm-up included: what the marks are set for. */
  fewest?: number;
  /** Best Weave a line so far, to set the marks from. Omit for a crossing with none. */
  rate?: number;
  /** Lines with no help that open this crossing. The first charm is dealt after them. */
  warmup?: number;
  /** The first charms dealt last crossing: others come first this time. */
  lastOpening?: readonly CharmId[];
}

/** A draft waits before the first line, and again once this many lines are woven. */
export const DRAFT_AFTER: readonly number[] = [0, 2, 4];

/** Knots about keys, which only come undone when a key really slips. */
const SLIPS: ReadonlySet<Requirement['kind']> = new Set(['solid', 'unslipped']);
const RARITY_WEIGHT: Record<Rarity, number> = { common: 10, fine: 7, rare: 3, storied: 1.5 };

export function createCrossing(opts: CrossingOptions): Crossing {
  const { level, seed, keysInPlay, weakestKey } = opts;
  const perks = new Set<TownPiece['perk']>(
    TOWN.filter((t) => opts.town.includes(t.id)).map((t) => t.perk),
  );
  const known = new Set([...STARTER_CHARMS, ...opts.charmsKnown]);
  const inPlay = new Set([...keysInPlay, ' ']);

  const loom = createLoom(weakestKey);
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
  let due = warmup === 0;
  let rerolls = perks.has('reroll') ? 1 : 0;
  /** Ids of knots that have been shown loose, and the latest reading of every knot. */
  const loose = new Set<string>();
  let knots: Requirement[] = [];
  let saidAllLoose = false;
  const fewest = opts.fewest ?? 0;
  const marks = opts.rate && fewest > 0 ? marksFor(opts.rate, fewest) : null;
  /** Earlier bests by charms held, with this crossing's lines added as they are woven. */
  const lines: ByHeld = { ...opts.held, [level]: { ...opts.held?.[level] } };
  const heldBest: Record<number, number> = {};
  const lineWeaves: number[] = [];
  /** What was dealt last: it comes round again only when there is nothing else. */
  let dealt = new Set<CharmId>(opts.lastOpening);
  let opening: CharmId[] = [...(opts.lastOpening ?? [])];

  const pool = () =>
    CHARMS.filter(
      (c) =>
        known.has(c.id) &&
        !loom.state.charms.includes(c.id) &&
        (c.needs ?? []).every((k) => inPlay.has(k)) &&
        (!c.weakest || weakestKey !== null) &&
        (c.fromLevel ?? 1) <= level,
    );

  function deal(): Charm[] | null {
    const all = pool();
    const fresh = all.filter((c) => !dealt.has(c.id));
    const stale = all.filter((c) => dealt.has(c.id));
    const offer: Charm[] = [];
    const size = perks.has('fourthCharm') ? 4 : 3;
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
    if (loom.state.line === 0 && offer.length > 0) opening = [...dealt];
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
      const wave = swarm.spawn(text.length, loom.state.line, loom.swarm());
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

    lineEnd(score, before, after, last = false) {
      const held = loom.state.charms.length;
      const out = loom.lineEnd(score, opts.bestLine, barFor(lines, level, held));
      heldBest[held] = Math.max(heldBest[held] ?? 0, out.weave);
      (lines[level] as Record<number, number>)[held] = Math.max(
        lines[level]?.[held] ?? 0,
        out.weave,
      );
      const events = out.events;
      const caught = swarm.pull(out.weave);
      const dustTimes = out.dustTimes * times();
      // The line's multipliers cover the dust its needles caught too.
      const owed = (lineDust + caught.reduce((n, m) => n + m.dust, 0)) * (dustTimes - 1) + spare;
      const bonus = Math.floor(owed);
      spare = owed - bonus;
      reap(caught, events, bonus);

      lineWeaves.push(out.weave);
      if (marks) {
        marks.filled = filledBy(lineWeaves, fewest);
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
      if (allHold && !saidAllLoose && !last && !opts.practice) {
        saidAllLoose = true;
        events.push({ type: 'allLoose' });
      }
      if (!last && DRAFT_AFTER.includes(loom.state.line - warmup)) {
        due = true;
        choices = null;
      }
      return events;
    },

    draft() {
      if (!due) return null;
      choices ??= deal();
      return choices && [...choices];
    },

    take(id) {
      if (!choices?.some((c) => c.id === id) || !charmById(id)) return;
      loom.state.charms = [...loom.state.charms, id];
      choices = null;
      due = false;
    },

    reroll() {
      if (!due || !choices || rerolls === 0) return null;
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
      const { weave, bestLine } = loom.state;
      return {
        level,
        dust,
        weave,
        bestLine,
        heldBest,
        felled,
        rate:
          fewest > 0 && lineWeaves.length >= fewest ? filledBy(lineWeaves, fewest) / fewest : null,
        retied: requirements.filter((r) => !r.met && loose.has(r.id)),
        opening,
        events,
      };
    },
  };
}
