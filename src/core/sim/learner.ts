/**
 * Made-up learners, for checking the rules before real people meet them. They follow habits we
 * chose, not real hands: they skip letters, hit nearby keys, notice late and pause, get surer and
 * quicker with practice, and get a key right far more often when help is showing.
 */
import { ALL, HOME, MIRROR } from '../layout.ts';
import { createRng } from '../rng.ts';
import type { HelpDirective, Key, LinePlan, PressReply, Run } from '../types.ts';

export interface Kind {
  name: string;
  /** Chance of the right key when a key is new, and where practice levels off. */
  accuracy: [start: number, ceiling: number];
  /** Presses of a key to close most of that gap. */
  learns: number;
  /** Milliseconds a press, at first and once practised. */
  pace: [start: number, floor: number];
  /** After a wrong key, the chance of typing on without noticing. */
  typesOn: number;
  /** While typing on, the chance of noticing after each press. */
  notices: number;
  skips: number;
  /** One key that never gets past this. */
  stuck?: { key: Key; at: number };
}

const steady: Kind = {
  name: 'Steady',
  accuracy: [0.8, 0.97],
  learns: 90,
  pace: [1300, 480],
  typesOn: 0.25,
  notices: 0.6,
  skips: 0.006,
};

export const KINDS = {
  quick: {
    ...steady,
    name: 'Quick',
    accuracy: [0.87, 0.985],
    learns: 50,
    pace: [900, 350],
    skips: 0.004,
  },
  steady,
  'slow-to-learn': {
    ...steady,
    name: 'Slow to learn',
    accuracy: [0.72, 0.965],
    learns: 220,
    pace: [1600, 560],
  },
  'slow-to-notice': { ...steady, name: 'Slow to notice a slip', typesOn: 0.75, notices: 0.2 },
  'very-slow': { ...steady, name: 'Very slow hands', pace: [2600, 950] },
  careful: {
    ...steady,
    name: 'Careful, one finger',
    accuracy: [0.93, 0.985],
    learns: 80,
    pace: [1700, 800],
    typesOn: 0.05,
    skips: 0.001,
  },
  'levels-at-90': { ...steady, name: 'Levels off at 90%', accuracy: [0.75, 0.9], skips: 0.008 },
  'levels-at-85': { ...steady, name: 'Levels off at 85%', accuracy: [0.72, 0.85], skips: 0.008 },
  'stuck-key': { ...steady, name: 'One key stuck at 70%', stuck: { key: 's', at: 0.7 } },
} satisfies Record<string, Kind>;

export type KindName = keyof typeof KINDS;

/** Chance of the right key with help in view. */
const HELPED = 0.97;
/** How much a confusion fades whenever its two keys turn up next to each other. */
const WEARS = 0.97;

export interface Typist {
  readonly kind: Kind;
  /** Keys pressed so far. */
  readonly presses: number;
  /** Types the line the run is waiting on, and returns the reply to the last press. */
  type(run: Run, plan: LinePlan): PressReply;
}

export function createTypist(kind: Kind, seed: number): Typist {
  const rng = createRng(seed);
  const practised = new Map<Key, number>();
  // Each learner starts out mixing up one pair of neighbours, and F with J a little.
  const left = rng.int(3);
  const swaps = new Map<string, number>([
    [`${HOME[left]}${HOME[left + 1]}`, 0.08 + 0.08 * rng.next()],
    ['fj', 0.04 * rng.next()],
  ]);
  let t = 0;
  let presses = 0;

  const gain = (key: Key) => 1 - Math.exp(-(practised.get(key) ?? 0) / kind.learns);

  function accuracy(key: Key): number {
    const [start, ceiling] = kind.accuracy;
    if (kind.stuck?.key === key) return Math.min(kind.stuck.at, start + gain(key));
    return start + (ceiling - start) * gain(key);
  }

  function pause(key: Key): number {
    const [start, floor] = kind.pace;
    const usual = floor + (start - floor) * (1 - gain(key));
    // Mostly near the usual time, now and then a long think.
    return usual * Math.exp(0.35 * (rng.next() + rng.next() + rng.next() - 1.5) * 2);
  }

  function wrongKey(asked: Key, keys: readonly Key[]): Key {
    for (const [pair, rate] of swaps) {
      if (pair.includes(asked) && rng.next() < rate * 4) return pair.replace(asked, '') as Key;
    }
    const at = HOME.indexOf(asked);
    const near = [HOME[at - 1], HOME[at + 1], MIRROR[asked], at === 3 ? 'g' : undefined].filter(
      (key): key is Key => key !== undefined,
    );
    return rng.pick(asked === ' ' || at < 0 ? keys : near);
  }

  function type(run: Run, plan: LinePlan): PressReply {
    const { text } = plan;
    const keys = ALL.filter((key) => text.includes(key));
    let help: HelpDirective = plan.help;
    let cursor = 0;
    let at = 0;
    let lost = false;
    /** Milliseconds since the last right letter. */
    let stalled = 0;
    for (;;) {
      if (at >= text.length || (lost && rng.next() < kind.notices)) lost = false;
      if (!lost) at = cursor;
      if (!lost && at + 1 < text.length && text[at] !== ' ' && rng.next() < kind.skips) {
        at++;
        lost = true;
      }
      const asked = text.charAt(at);
      const wait = pause(asked);
      t += wait;
      const waiting = text.charAt(cursor);
      stalled += wait;
      const helped =
        help.now.some((cue) => cue.key === waiting) ||
        (help.ifIdle !== null && (help.ifIdle.sinceRight ? stalled : wait) > help.ifIdle.afterMs);
      // A swap makes the right key less likely until the two have been told apart enough.
      let chance = accuracy(asked);
      for (const [pair, rate] of swaps) if (pair.includes(asked)) chance -= rate;
      if (helped && !lost) chance = Math.max(chance, HELPED);
      const right = rng.next() < chance;
      const key = right ? asked : wrongKey(asked, keys);
      const reply = run.press({ key, t: Math.round(t), helped });
      presses++;
      practised.set(asked, (practised.get(asked) ?? 0) + 1);
      const before = text.charAt(at - 1);
      for (const [pair, rate] of swaps) {
        if (before !== asked && pair.includes(before) && pair.includes(asked)) {
          swaps.set(pair, rate * WEARS);
        }
      }
      if (reply.lineDone) return reply;
      help = reply.help;
      if (reply.live === 'right') stalled = 0;
      cursor = reply.cursor;
      if (reply.steppedBackTo !== null) lost = false;
      else if (right) at++;
      else if (rng.next() < kind.typesOn) {
        at++;
        lost = true;
      }
    }
  }

  return {
    kind,
    get presses() {
      return presses;
    },
    type,
  };
}
