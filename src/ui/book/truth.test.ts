/** Over any record at all, no screen praises and faults one key, or gives it two figures. */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { RunLog } from '../../app/profile.ts';
import { pickTip } from '../../content/advisor.ts';
import { keyTruth } from '../../content/keytruth.ts';
import { newRecord } from '../../core/index.ts';
import { ALL, keyName } from '../../core/layout.ts';
import type {
  Key,
  KeyState,
  LearnerRecord,
  LetterVerdict,
  Requirement,
  RunSummary,
} from '../../core/types.ts';
import { newGameSave } from '../../game/shop.ts';
import { changeWords, headline, subline } from '../components/words.ts';
import { BARS, keyStats } from './analysis.ts';
import { findings } from './findings.ts';
import { crossingWords, waitingWords } from './story.ts';

/**
 * A key's presses: how often it was right before this crossing and during it, which differ so that
 * keys rise and dip, and what the crossing's knots say of it.
 */
const history = fc.record({
  skill: fc.integer({ min: 4, max: 10 }),
  today: fc.integer({ min: 4, max: 10 }),
  before: fc.array(fc.nat(9), { minLength: 0, maxLength: 60, size: 'max' }),
  during: fc.array(fc.nat(9), { maxLength: 30, size: 'max' }),
  keptIfSolid: fc.boolean(),
  knot: fc.constantFrom('none', 'solid', 'unslipped', 'kept', 'total'),
});

type History = typeof history extends fc.Arbitrary<infer T> ? T : never;

/** Solid latches at 17 of 20 and lets go at 11, as the game keeps it. */
function play(record: LearnerRecord, key: Key, tries: readonly boolean[]): void {
  const rec = record.keys[key];
  if (!rec) return;
  for (const right of tries) {
    rec.last = [...rec.last, right].slice(-BARS.of);
    const held = rec.last.filter(Boolean).length;
    if (!rec.solid && rec.last.length >= BARS.of && held >= BARS.solid) {
      rec.solid = true;
      rec.slipped = false;
    } else if (rec.solid && held <= BARS.slipped) {
      rec.solid = false;
      rec.kept = false;
      rec.slipped = true;
    }
    rec.judged += 1;
    if (right) rec.clean += 1;
  }
}

const state = (record: LearnerRecord, key: Key): KeyState => {
  const rec = record.keys[key];
  if (rec?.solid) return 'solid';
  return (rec?.last.filter(Boolean).length ?? 0) >= 12 ? 'settling' : 'new';
};

/** One crossing as the game would report it, from nine keys' histories. */
function crossing(nine: readonly History[], level: number, practice: boolean) {
  const record = newRecord();
  record.level = level;
  const letters: LetterVerdict[] = [];
  const keys: Record<string, number[]> = {};
  const verdicts = (skill: number, rolls: readonly number[]) => rolls.map((roll) => roll < skill);
  ALL.forEach((key, i) => {
    const h = nine[i] as History;
    play(record, key, verdicts(h.skill, h.before));
  });
  const before = structuredClone(record.keys);
  const were = ALL.map((key) => state(record, key));
  const kept: Key[] = [];
  ALL.forEach((key, i) => {
    const h = nine[i] as History;
    const now = verdicts(h.today, h.during);
    play(record, key, now);
    const clean = now.filter(Boolean).length;
    keys[key] = [clean, now.length - clean, 0, 0];
    for (const right of now)
      letters.push({
        index: letters.length,
        key,
        verdict: right ? 'clean' : 'missed',
        tries: 1,
        pressesLost: 0,
        ms: 300,
      });
    const rec = record.keys[key];
    if (rec?.solid && h.keptIfSolid) {
      if (!rec.kept) kept.push(key);
      rec.kept = true;
    }
  });
  const clean = letters.filter((l) => l.verdict === 'clean').length;
  const summary: RunSummary = {
    level,
    isle: level,
    mode: practice ? 'practice' : 'level',
    lines: [
      {
        letters,
        clean: clean / Math.max(1, letters.length),
        judged: letters.length,
        offHome: 0,
        swaps: [],
        duration: 1,
        wpm: 10,
      },
    ],
    texts: [],
    clean: clean / Math.max(1, letters.length),
    wpm: 10,
    requirements: ALL.flatMap((key, i): Requirement[] => {
      const { knot } = nine[i] as History;
      const rec = record.keys[key];
      if (knot === 'none' || !rec) return [];
      const met = { solid: rec.solid, unslipped: !rec.slipped, kept: rec.kept, total: false }[knot];
      const have = keyTruth(rec).right;
      return [
        {
          id: `${knot}:${key}`,
          kind: knot,
          label: key,
          have,
          need: 17,
          met,
          notEnough: false,
          missing: met ? [] : [key],
        },
      ];
    }),
    outcome: 'keep going',
    tiedOff: [],
    carried: [],
    changes: ALL.flatMap((key, i) => {
      const to = state(record, key);
      return to === were[i] ? [] : [{ key, from: were[i] as KeyState, to }];
    }),
    newlyKept: kept,
    nextLevel: level,
    stars: { before: 0, after: 0 },
    gate: null,
  };
  const run = {
    level,
    mode: 'level',
    clean: 0.8,
    sitting: 1,
    keys,
    requirements: [],
  } as unknown as RunLog;
  return { record, before, summary, runs: [run] };
}

const named = (text: string): Key[] =>
  ALL.filter((key) => new RegExp(`\\b${keyName(key)}\\b`, key.length > 1 ? 'i' : '').test(text));

/** The keys a line of text speaks well of, and the keys it finds something wrong with. */
function verdictOf(line: string): { praised: Key[]; faulted: Key[] } {
  const praise = line.match(
    /^(.+?) (?:is|are) (?:now )?(?:solid|kept|getting steady|filling up)\b|^(.+?) held up\b|^(\S+): \d+ of \d+ right now/,
  );
  const fault = line.match(
    /^(?:Work on|Give|Win back|Keep on with) (.+?)(?: next| first| a little care)?(?::|$)|^(.+?) (?:needs more work|has slipped|has come loose|is still solid, and wants|has been wobbly)/,
  );
  return {
    praised: named(praise?.slice(1).find(Boolean) ?? ''),
    // "Keep on with" is no fault: it is what's said of a key with nothing wrong.
    faulted: /^Keep on with/.test(line) ? [] : named(fault?.slice(1).find(Boolean) ?? ''),
  };
}

/** Every "N of M" said about one key, leaving out sums such as the 300 presses and pairs of keys. */
function figures(line: string): [Key, string][] {
  const keys = named(line);
  const [key] = keys;
  if (keys.length !== 1 || !key || /\bmove\b|you pressed|When the line/.test(line)) return [];
  return [...line.matchAll(/(\d+) of (?:its |the )?(?:last )?(\d+)/g)]
    .filter((m) => Number(m[2]) <= BARS.of)
    .map((m) => [key, `${m[1]} of ${m[2]}`]);
}

const sentences = (texts: readonly string[]): string[] =>
  texts.flatMap((t) => t.split(/(?<=\.)\s+/)).filter(Boolean);

describe('one truth for each key', () => {
  it('never praises and faults a key on one screen, or shows two figures for it', async () => {
    await fc.assert(
      fc.property(
        fc.array(history, { minLength: ALL.length, maxLength: ALL.length }),
        fc.integer({ min: 1, max: 9 }),
        fc.boolean(),
        (nine, level, practice) => {
          const { record, before, summary, runs } = crossing(nine, level, practice);
          const words = crossingWords(record, before, summary, summary, runs);
          const tip = pickTip({
            trigger: 'results',
            record,
            game: newGameSave(),
            summary,
            praised: words.praised,
            now: 0,
            seed: 0,
          });
          const isle = { here: 'Here', next: 'There' };
          const results = sentences([
            headline(summary, isle, false, words.news),
            subline(summary, 'The guardian', false),
            words.better,
            words.next,
            ...changeWords(summary, record),
            waitingWords(record) ?? '',
            tip?.text ?? '',
          ]);
          const found = findings(record, runs, 20);
          const book = sentences(found.flatMap((f) => [f.title, f.evidence]));

          for (const screen of [results, book]) {
            const said = screen.map(verdictOf);
            const praised = new Set(said.flatMap((v) => v.praised));
            const faulted = said.flatMap((v) => v.faulted);
            expect(faulted.filter((key) => praised.has(key))).toEqual([]);
            // A key in good shape is never found fault with at all.
            for (const key of [...praised, ...faulted]) {
              const { standing } = keyTruth(record.keys[key]);
              if (faulted.includes(key)) expect(['solid', 'kept']).not.toContain(standing);
              else expect(['slipped', 'dipped']).not.toContain(standing);
            }
          }
          const shown = [...results, ...book].flatMap(figures);
          const caps = keyStats(record).map(
            (s) => [s.key, `${s.right} of ${s.of}`] as [Key, string],
          );
          for (const [key, figure] of [...shown, ...caps]) {
            const truth = keyTruth(record.keys[key]);
            expect(`${key}: ${figure}`).toBe(`${key}: ${truth.right} of ${truth.of}`);
          }
        },
      ),
      { numRuns: 1000 },
    );
  });
});
