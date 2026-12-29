/** First-time flow. One idea at a time, and only when it first matters. */
import type { Phase } from '../core/config/types.ts';

export type TutorialTrigger =
  | 'onboarding'
  | 'crossing1-line2'
  | 'second-crossing'
  | 'first-results'
  | 'first-stars'
  | 'first-gate'
  | 'first-draft'
  | 'first-book'
  | 'first-market'
  | 'first-loose-end'
  | 'second-sitting'
  | 'quiet-misses'
  | 'pace'
  | 'check'
  | 'marks'
  | 'loose-knots';

export interface TutorialStep {
  id: string;
  trigger: TutorialTrigger;
  title: string;
  text: string;
}

export const TUTORIAL: readonly TutorialStep[] = [
  {
    id: 'tut-welcome',
    trigger: 'onboarding',
    title: 'Welcome aboard',
    text: 'The sky is coming apart. Each line you type stitches some back. A few lines make a crossing. Cross enough times and a lost isle, a floating island, comes home.',
  },
  {
    id: 'tut-sit',
    trigger: 'onboarding',
    title: 'Get comfy',
    text: 'Feet on the floor, shoulders loose, wrists level. Rest your hands lightly.',
  },
  {
    id: 'tut-hands',
    trigger: 'onboarding',
    title: 'Put your hands home',
    text: 'Left fingers on A S D F. Right fingers on J K L and semicolon, thumbs by space. Feel the bumps on F and J to find home without looking.',
  },
  {
    id: 'tut-fingers',
    trigger: 'onboarding',
    title: 'One key, one finger',
    text: 'Each key has its own finger, so your hands never get in a muddle. The game cannot see your fingers. Using the right one is your part of the deal.',
  },
  {
    id: 'tut-eyes',
    trigger: 'onboarding',
    title: 'Eyes on the screen',
    text: 'Look at the screen, not your hands. If you need a key, help will show up.',
  },
  {
    id: 'tut-waits',
    trigger: 'onboarding',
    title: 'The line waits for you',
    text: 'Press a wrong key and the line stays put until you press the right one. There is no backspace to worry about.',
  },
  {
    id: 'tut-weave',
    trigger: 'crossing1-line2',
    title: 'Weave, your score',
    text: 'Each line you finish makes Weave. The more you get right first time, the more it makes. A miss takes nothing away.',
  },
  {
    id: 'tut-sum',
    trigger: 'second-crossing',
    title: 'Thread times Tension',
    text: "Weave is Thread, this line's right letters, times Tension. A clean word, every letter right first time with no help showing, adds 1 Tension until the crossing ends.",
  },
  {
    id: 'tut-knots',
    trigger: 'first-results',
    title: 'Knots and guardians',
    text: 'A big moth guards each isle, tied there with knots. Turn the keys it asks for green to untie them, and the moth lets go.',
  },
  {
    id: 'tut-stars',
    trigger: 'first-stars',
    title: 'Stars',
    text: 'Each isle can give three stars: for moving on, for untying every knot and for hardly any slips. Some isles ahead open only once you have enough.',
  },
  {
    id: 'tut-gate',
    trigger: 'first-gate',
    title: 'A star gate',
    text: 'This isle opens at a star total. Replay whichever isles you like to win more. A strong one can make up for another.',
  },
  {
    id: 'tut-voyage',
    trigger: 'first-draft',
    title: 'Charms',
    text: 'A charm adds to your score. Pick one each crossing. They stay until you stop for the day, so your set grows.',
  },
  {
    id: 'tut-dust',
    trigger: 'first-market',
    title: 'Spending dust',
    text: 'Letters typed right with no help catch moths, and the moths leave dust. Spend it here. It is all for fun, and none of it makes typing easier.',
  },
  {
    id: 'tut-book',
    trigger: 'first-book',
    title: 'The Pattern Book',
    text: 'It is on your home screen now. It looks at each key and says what to practise next.',
  },
  {
    id: 'tut-loose',
    trigger: 'first-loose-end',
    title: 'A loose end',
    text: 'Something was not finished, so it comes with you. Tie off keys by isle {keys}, and moves and mix-ups by isle {last}.',
  },
  {
    id: 'tut-kept',
    trigger: 'second-sitting',
    title: 'Kept keys',
    text: 'Welcome back. The first lines have no help, unless you get stuck. A green key you still get right today is Kept, and lights a lantern.',
  },
  {
    id: 'tut-silent',
    trigger: 'quiet-misses',
    title: 'Quiet misses',
    text: 'From here a miss makes no sound. Watch the screen and you will see it at once. Then press the letter that is waiting.',
  },
  {
    id: 'tut-pace',
    trigger: 'pace',
    title: 'A gentle pace',
    text: 'Pace counts now: 8 words a minute, which is relaxed. The soft beat is a guide, not a race: a tick for each letter or space. Stop for 3 seconds and it waits for your next press.',
  },
  {
    id: 'tut-check',
    trigger: 'check',
    title: 'The check',
    text: 'First thing on a new visit, with no help: 85 in 100 letters and spaces right, at 10 words a minute. Every key must also hold up after a rest. Not there yet? Try again another visit.',
  },
  {
    id: 'tut-loose-knot',
    trigger: 'loose-knots',
    title: 'Loose knots',
    text: 'A knot comes loose when you meet it and stays loose all crossing. The finish looks again: if every knot holds, the guardian leaves.',
  },
  {
    id: 'tut-marks',
    trigger: 'marks',
    title: 'Three marks',
    text: 'The gold thread at the top fills as your first lines weave. Each mark you reach gives you extra moth dust to spend.',
  },
];

/**
 * Steps due at this moment that haven't been shown. `seen` is `GameSave.tips`. The isles a card
 * names are filled in from the phase: where every key is first asked for, and the last.
 */
export function tutorialSteps(
  phase: Phase,
  trigger: TutorialTrigger,
  seen: readonly string[],
): TutorialStep[] {
  const isles: Record<string, number> = {
    keys: phase.levels.findIndex((l) => l.pass.solid === 'all') + 1,
    last: phase.levels.length,
  };
  return TUTORIAL.filter((step) => step.trigger === trigger && !seen.includes(step.id)).map(
    (step) => ({
      ...step,
      text: step.text.replace(/\{(\w+)\}/g, (_, name: string) => String(isles[name])),
    }),
  );
}

/** What the play screen keeps to itself until the card that explains it has been shown. */
export const explained = (seen: readonly string[]) => ({
  /** The score, Weave. (`tut-pull` was an older save's card for it.) */
  pull: seen.includes('tut-weave') || seen.includes('tut-pull'),
  /** What makes it: Thread and Tension. */
  sum: seen.includes('tut-sum'),
  knots: seen.includes('tut-knots'),
  /** The three marks on the thread. */
  marks: seen.includes('tut-marks'),
});

export type Explained = ReturnType<typeof explained>;
