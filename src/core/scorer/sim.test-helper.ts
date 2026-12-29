/** A made-up typist who knows which letters they truly missed, for testing the line scorer. */
import { createRng } from '../rng.ts';
import { createLineScorer } from './line.ts';

export interface Typist {
  /** Chance of pressing the wrong key for a letter. */
  wrong: number;
  /** Chance of leaving a letter out and typing on. */
  skip: number;
  /** After a wrong key, the chance of not noticing and typing on. */
  typeOn: number;
  /** While typing on, the chance of noticing after each press. */
  notice: number;
}

export interface Tally {
  missed: number;
  found: number;
  blamed: number;
  rightlyBlamed: number;
}

const KEYS = 'asdfjkl;';

function makeLine(rng: ReturnType<typeof createRng>): string {
  const groups: string[] = [];
  for (let length = 0; length < 22; ) {
    const size = Math.min(2 + rng.int(3), 22 - length);
    let group = '';
    while (group.length < size) group += rng.pick([...KEYS]);
    groups.push(group);
    length += size;
  }
  return groups.join(' ');
}

export function simulate(typist: Typist, lines: number, stepIn: number, seed: number): Tally {
  const rng = createRng(seed);
  const tally: Tally = { missed: 0, found: 0, blamed: 0, rightlyBlamed: 0 };

  for (let line = 0; line < lines; line++) {
    const text = makeLine(rng);
    const scorer = createLineScorer(text, { stepIn });
    const truth = new Set<number>();
    let at = 0;
    let lost = false;
    let t = 0;
    const press = (key: string) => {
      t += 300;
      return scorer.press({ key, t, helped: false });
    };

    for (let guard = 0; scorer.cursor < text.length && guard < 1000; guard++) {
      // Back in step with the screen, by looking or because they ran off the end.
      if (at >= text.length || (lost && rng.next() < typist.notice)) lost = false;
      if (!lost) at = scorer.cursor;

      if (rng.next() < typist.skip && at + 1 < text.length && text[at] !== ' ') {
        truth.add(at);
        at++;
        lost = true;
      }
      const expected = text.charAt(at);
      const mistaken = rng.next() < typist.wrong;
      let key = expected;
      if (mistaken) {
        truth.add(at);
        do key = rng.pick([...KEYS, ' ']);
        while (key === expected);
      }
      const reply = press(key);
      if (reply.steppedBackTo !== null) {
        lost = false;
        continue;
      }
      if (!mistaken) at++;
      else if (rng.next() < typist.typeOn) {
        at++;
        lost = true;
      }
    }

    for (const letter of scorer.finish().letters) {
      const truly = truth.has(letter.index);
      const blamed = letter.verdict === 'missed';
      if (truly) tally.missed++;
      if (truly && blamed) tally.found++;
      if (blamed) tally.blamed++;
      if (blamed && truly) tally.rightlyBlamed++;
    }
  }
  return tally;
}
