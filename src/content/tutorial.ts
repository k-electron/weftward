/** First-time flow. One idea at a time, and only when it first matters. */

export type TutorialTrigger =
  | 'onboarding'
  | 'crossing1-line2'
  | 'crossing1-line3'
  | 'first-results'
  | 'first-stars'
  | 'first-gate'
  | 'before-crossing2'
  | 'after-crossing2'
  | 'first-loose-end'
  | 'second-sitting'
  | 'quiet-misses'
  | 'pace'
  | 'check'
  | 'cloth'
  | 'isle-best'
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
    text: 'Left fingers on A S D F. Right fingers on J K L and ; with thumbs by space. Feel the bumps on F and J to find home without looking.',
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
    id: 'tut-thread',
    trigger: 'crossing1-line2',
    title: 'Thread and tension',
    text: 'Thread counts each letter or space you get right. Tension goes up by 1 for every group of letters with no miss. A miss takes nothing away.',
  },
  {
    id: 'tut-pull',
    trigger: 'crossing1-line3',
    title: 'The pull',
    text: 'At the end of a line, Thread times Tension makes Weave, your score. It mends a strip of sky and sweeps up moths. Caught moths leave Dust, which you can spend later. Moths cannot hurt you.',
  },
  {
    id: 'tut-knots',
    trigger: 'first-results',
    title: 'Knots and guardians',
    text: 'A guardian moth is tied to each isle with knots. Each knot is one thing to show, such as a key gone solid: right nearly every time. Finish with them all undone and it leaves. "Keep going" means not yet.',
  },
  {
    id: 'tut-stars',
    trigger: 'first-stars',
    title: 'Stars come back',
    text: 'The moths took the stars too. An isle gives one for moving on, two for untying every knot, three for a very clean crossing typed mostly without help. Your best counts.',
  },
  {
    id: 'tut-gate',
    trigger: 'first-gate',
    title: 'A star gate',
    text: 'This isle opens at a star total. Replay whichever isles you like to win more. A strong one can make up for another.',
  },
  {
    id: 'tut-charms',
    trigger: 'before-crossing2',
    title: 'Charms',
    text: 'A charm is a little rule that changes your score for this crossing only. Pick one of three. It never changes what you type. Press F or J to move, space to choose.',
  },
  {
    id: 'tut-dust',
    trigger: 'after-crossing2',
    title: 'Spending dust',
    text: 'Spend dust in Homerow on new charms, buildings or colours for the ship. It is all for fun and score. None of it makes typing easier.',
  },
  {
    id: 'tut-loose',
    trigger: 'first-loose-end',
    title: 'A loose end',
    text: 'Something was not finished, so it comes with you. Tie off keys by isle 5, and moves and mix-ups by isle 10.',
  },
  {
    id: 'tut-kept',
    trigger: 'second-sitting',
    title: 'Kept strands',
    text: 'Welcome back. You start cold, with no help. A solid key that holds up in this sitting becomes Kept. That is the one that stays with you.',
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
    text: 'First thing in a new sitting, with no help: 85 in 100 letters right, at 10 words a minute. If it is not there yet, you practise and try in a later sitting.',
  },
  {
    id: 'tut-cloth',
    trigger: 'cloth',
    title: 'Isle cloth',
    text: 'Cloth on farther isles is worth more, a tenth for each isle. That is the Isle cloth number in your sum. It is only for your score: the moths do not feel it.',
  },
  {
    id: 'tut-loose-knot',
    trigger: 'loose-knots',
    title: 'Loose knots',
    text: 'A knot comes loose when you meet it and stays loose all crossing. "Being checked" means you met it before. The finish looks again: if every knot holds, the guardian leaves.',
  },
  {
    id: 'tut-best',
    trigger: 'isle-best',
    title: 'Your isle best',
    text: 'The most Weave you have made here in one crossing is kept. Beat it and it turns gold. Nothing depends on it. It is just nice to beat.',
  },
];

/** Steps due at this moment that haven't been shown. `seen` is `GameSave.tips`. */
export function tutorialSteps(trigger: TutorialTrigger, seen: readonly string[]): TutorialStep[] {
  return TUTORIAL.filter((step) => step.trigger === trigger && !seen.includes(step.id));
}

/** What the play screen keeps to itself until the card that explains it has been shown. */
export const explained = (seen: readonly string[]) => ({
  /** Thread and Tension. */
  loom: seen.includes('tut-thread'),
  /** Weave and Dust. */
  pull: seen.includes('tut-pull'),
  knots: seen.includes('tut-knots'),
  /** The isle's best Weave. */
  best: seen.includes('tut-best'),
});

export type Explained = ReturnType<typeof explained>;
