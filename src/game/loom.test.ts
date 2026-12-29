import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng.ts';
import { CHARMS, STARTER_CHARMS } from './charms.ts';
import { createLoom, replay } from './loom.ts';
import { makeLine, reply, type SimPress, typeText } from './sim.ts';
import type { CharmId, GameEvent } from './types.ts';

type How = 'clean' | 'helped' | 'miss' | 'slow';

const words = ['fj', 'ads', 'lk;j', 'f', 'asdfa', 'jkl'];
const text = words.join(' ');
const parts = words.map((w) => ({ text: w, kind: 'any' as const }));
function presses(i: number, how: How): SimPress[] {
  const expected = text[i] as string;
  const press = (more: Parameters<typeof reply>[0]): SimPress => ({
    reply: reply(more),
    expected,
    hit: 'g',
  });
  const right = (cleanLetter: boolean) => press({ cursor: i + 1, cleanLetter });
  if (how === 'clean') return [right(true)];
  if (how === 'helped') return [right(false)];
  const wrong = press({ live: 'wrong', cursor: i, cleanLetter: false });
  if (how === 'miss') return [wrong, right(false)];
  const lost = press({ live: 'lost', cursor: i, cleanLetter: false });
  return [wrong, lost, press({ live: 'lost', cursor: i, steppedBackTo: i }), right(false)];
}

/** Types two lines; `how` picks what happens to each letter of each line. */
function weave(charms: CharmId[], how: (i: number, line: number) => How = () => 'clean') {
  const loom = createLoom('d');
  loom.state.charms = charms;
  const events: GameEvent[] = [];
  const lines = [0, 1].map((line) => {
    loom.lineStart(parts, text);
    for (let i = 0; i < text.length; i++)
      for (const p of presses(i, how(i, line)))
        events.push(...loom.press(p.reply, p.expected, p.hit).events);
    const pull = loom.lineEnd();
    events.push(...pull.events);
    return { weave: pull.weave, thread: loom.state.thread, tension: loom.state.tension };
  });
  return { loom, events, lines, total: loom.state.weave };
}

const all = CHARMS.map((c) => c.id);

describe('the loom', () => {
  it('gives 1 Thread a right letter, 1 Tension a clean group, and carries Tension on', () => {
    const { lines, total, loom } = weave([]);
    expect(lines[0]).toEqual({ thread: text.length, tension: 7, weave: text.length * 7 });
    // The same clean line is worth more the second time.
    expect(lines[1]).toEqual({ thread: text.length, tension: 13, weave: text.length * 13 });
    expect(total).toBe(text.length * 20);
    expect(loom.state).toMatchObject({ line: 2, bestLine: text.length * 13 });
  });

  it('adds nothing for a miss and takes nothing away', () => {
    const { lines, events } = weave([], (i) => (i === 3 ? 'miss' : 'clean'));
    expect(lines[0]).toMatchObject({ thread: text.length - 1, tension: 6 });
    expect(events).toContainEqual({ type: 'miss', index: 3, expected: 'a', hit: 'g' });
  });

  it('pays no Thread and no Tension for a letter a moved hand got wrong, and no miss', () => {
    const line = (caps: boolean, after: Parameters<typeof reply>[0][]) => {
      const loom = createLoom(null);
      loom.lineStart([{ text: 'fj', kind: 'any' }], 'fj');
      if (caps) loom.handMoved(0);
      const events = [...after, { cursor: 1 }, { cursor: 2, lineDone: true }].flatMap(
        (more, i) => loom.press(reply(more), i < after.length + 1 ? 'f' : 'j', 'g').events,
      );
      return { loom, events: events.map((e) => e.type) };
    };
    const offHome = { live: 'wrong', cursor: 0, handMoved: true } as const;

    for (const { loom, events } of [line(false, [offHome]), line(true, [])]) {
      expect(loom.state).toMatchObject({ thread: 1, tension: 1 });
      expect(events).not.toContain('miss');
    }
    // A real wrong key on the same letter is a miss all the same.
    const both = line(false, [offHome, { live: 'lost', cursor: 0 }]);
    expect(both.loom.state).toMatchObject({ thread: 1, tension: 1 });
  });

  it('counts a helped letter and lets its group stay whole', () => {
    expect(weave([], () => 'helped').lines).toEqual(weave([]).lines);
  });

  it('pays once for a letter taken back and typed again', () => {
    const loom = createLoom(null);
    loom.lineStart([{ text: 'fj', kind: 'any' }], 'fj');
    loom.press(reply({ cursor: 1 }), 'f', 'f');
    loom.press(reply({ live: 'lost', cursor: 1, steppedBackTo: 0 }), 'j', 'k');
    loom.press(reply({ cursor: 1 }), 'f', 'f');
    loom.press(reply({ cursor: 2 }), 'j', 'j');
    expect(loom.state.thread).toBe(2);
  });

  it('says when a miss was put right within two presses, and not after more', () => {
    const recovered = (how: How) =>
      weave([], (i) => (i === 0 ? how : 'clean')).events.filter((e) => e.type === 'recovered');
    expect(recovered('miss')).toHaveLength(2);
    expect(recovered('slow')).toHaveLength(0);
  });

  it('starts Thread afresh each line, and never lets Tension drop', () => {
    const { lines } = weave([], (i, line) => (line === 0 && i === 0 ? 'miss' : 'clean'));
    expect(lines[1]).toMatchObject({ thread: text.length, tension: 12 });
    expect(weave([], () => 'miss').lines[1]).toMatchObject({ thread: 0, tension: 1 });
  });

  it('weaves a saved line again to the same Weave, whatever happened on it', () => {
    const rng = createRng(3);
    for (let seed = 0; seed < 300; seed++) {
      const loom = createLoom('j');
      loom.state.charms = rng.shuffle(all).slice(0, 5);
      loom.state.tension = 1 + rng.int(20);
      // Words are also run together into phrases, which the loom counts as one group.
      const made = makeLine(rng, 1 + rng.int(10));
      const [a, b, ...rest] = made.parts;
      const phrase = a && b && { text: `${a.text} ${b.text}`, kind: 'phrase' as const };
      const line = { text: made.text, parts: seed % 2 && phrase ? [phrase, ...rest] : made.parts };
      loom.lineStart(line.parts, line.text);
      if (seed % 7 === 0) loom.handMoved(rng.int(line.text.length));
      for (const p of typeText(rng, line.text, { accuracy: 0.8, helped: 0.1, noticed: 0.5 }))
        loom.press(p.reply, p.expected, p.hit);
      const pull = loom.lineEnd();
      const again = replay(pull.line, loom.state.charms, pull.line.tension, 'j');
      expect(again.weave, `${seed}: ${line.text} ${pull.line.marks}`).toBe(pull.weave);
      // What the charms added, taken away, leaves what the letters and words made.
      const added = pull.steps.reduce((n, s) => n + s.thread, 0);
      expect(added).toBe(loom.state.charmThread);
    }
  });
});

describe('charms', () => {
  it('has four rarities, 8 known from the start', () => {
    expect(new Set(CHARMS.map((c) => c.rarity)).size).toBe(4);
    expect(STARTER_CHARMS).toHaveLength(8);
    expect(new Set(all).size).toBe(CHARMS.length);
  });

  it('never lower a line', () => {
    const mixed = (i: number): How => (['clean', 'miss', 'clean', 'helped'] as const)[i % 4] as How;
    for (const how of [() => 'clean' as const, mixed]) {
      const bare = weave([], how).total;
      for (const id of all) expect(weave([id], how).total, id).toBeGreaterThanOrEqual(bare);
      for (const e of weave(all, how).events) {
        if (e.type !== 'charm') continue;
        expect(e.effect.thread ?? 0).toBeGreaterThanOrEqual(0);
        expect(e.effect.tension ?? 0).toBeGreaterThanOrEqual(0);
        expect(e.effect.times ?? 1).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('stay quiet when every letter was missed or typed with help', () => {
    for (const how of ['miss', 'slow', 'helped'] as const) {
      expect(
        weave(all, () => how).events.filter((e) => e.type === 'charm'),
        how,
      ).toEqual([]);
    }
  });

  it('pay for a line with a rough group in it, when enough of the rest is clean', () => {
    // One miss in "ads": 'fj' clean, then 'lk;j', 'f', 'asdfa', 'jkl' in a row.
    const rough = (i: number): How => (i === 3 ? 'miss' : 'clean');
    const bare = weave([], rough).lines[0]?.weave as number;
    const times = (id: CharmId) => (weave([id], rough).lines[0]?.weave as number) / bare;
    expect(times('whole-cloth')).toBeCloseTo(1.75, 1);
    expect(times('unbroken-bolt')).toBeCloseTo(2);
  });

  it('never make a miss or a wait for help worth it, alone or in pairs', () => {
    const pairs = all.flatMap((a, i) => all.slice(i + 1).map((b) => [a, b]));
    const sets = [all, ...all.map((id) => [id]), ...pairs];
    for (const charms of sets) {
      for (const realMiss of [-1, 0, 7]) {
        const base = (i: number, line: number): How =>
          line === 0 && i === realMiss ? 'slow' : 'clean';
        const honest = weave(charms, base).total;
        for (let at = 0; at < text.length; at++) {
          if (at === realMiss) continue;
          for (const how of ['miss', 'slow', 'helped'] as const) {
            const total = weave(charms, (i, line) =>
              line === 0 && i === at ? how : base(i, line),
            ).total;
            expect(total, `${charms[0]} ${how} at ${at}`).toBeLessThanOrEqual(honest);
          }
        }
      }
    }
  });
});
