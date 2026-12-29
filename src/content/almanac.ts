/** The in-game handbook. Assumes the reader has never played a game like this. */
import type { Key } from '../core/types.ts';
import { ISLES } from './isles.ts';

export type Block =
  | { type: 'paragraph'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'keys'; keys: Key[]; caption: string };

export const SECTIONS = [
  'Start here',
  'How a crossing works',
  'How learning works',
  'The world',
  'Market',
  'Questions',
  'Glossary',
  "What we know and don't",
] as const;

export type Section = (typeof SECTIONS)[number];

export interface Entry {
  id: string;
  section: Section;
  title: string;
  body: Block[];
  seeAlso: string[];
  /** Keep out of the contents list until the learner is on this level. */
  fromLevel?: number;
}

const p = (text: string): Block => ({ type: 'paragraph', text });
const list = (...items: string[]): Block => ({ type: 'list', items });
const table = (head: string[], ...rows: string[][]): Block => ({ type: 'table', head, rows });
const keys = (which: string, caption: string): Block => ({
  type: 'keys',
  keys: [...which],
  caption,
});

function entry(
  id: string,
  section: Section,
  title: string,
  seeAlso: string[],
  ...body: Block[]
): Entry {
  return { id, section, title, seeAlso, body };
}

export const ALMANAC: readonly Entry[] = [
  entry(
    'start-minute',
    'Start here',
    'How to play in one minute',
    ['start-sit', 'cross-thread'],
    list(
      'Pick an isle in Homerow, the home town.',
      'A crossing is 5 to 10 lines. Type each line as you see it.',
      'Clean letters score. Misses cost nothing.',
      'At the end, see what the isle still needs and spend your dust.',
    ),
    p(
      'In menus, F goes left, J goes right and space chooses. Arrows, Enter, Esc and the mouse work too.',
    ),
  ),
  entry(
    'start-sit',
    'Start here',
    'Sit well',
    ['start-home'],
    list(
      'Feet on the floor, back supported, shoulders loose.',
      'Elbows by your sides, wrists level and not pressing down hard.',
      'Fingers gently curved, resting on the home row.',
      'Screen in front of you, near eye height.',
      'Stop if anything hurts.',
    ),
  ),
  entry(
    'start-fingers',
    'Start here',
    'Which finger goes where',
    ['start-home', 'q-fingers'],
    keys('asdfjkl;', 'Eight fingers rest on eight keys. A thumb takes space.'),
    table(
      ['Finger', 'Left hand', 'Right hand'],
      ['Little', 'A', ';'],
      ['Ring', 'S', 'L'],
      ['Middle', 'D', 'K'],
      ['Index', 'F', 'J'],
      ['Thumb', 'Space, with one thumb', 'Space, with one thumb'],
    ),
  ),
  entry(
    'start-home',
    'Start here',
    'Finding home by feel',
    ['start-fingers', 'start-eyes'],
    keys('fj', 'F and J each have a small bump.'),
    p(
      'Run your index fingers along the middle row until you feel the two bumps. Let the other fingers fall into place beside them. Do this every time you sit down.',
    ),
  ),
  entry(
    'start-eyes',
    'Start here',
    'Eyes up',
    ['start-home', 'learn-help'],
    p('Watch the line, not the keyboard. You will want to peek. Feel for the bumps instead.'),
    p('If you stop on a key you do not know yet, help shows it on screen.'),
  ),
  entry(
    'start-slips',
    'Start here',
    'What to do when you slip',
    ['q-backspace', 'cross-thread'],
    p(
      'The line waits at the letter you missed. Press the right key and carry on. There is nothing to delete.',
    ),
    p(
      'If you skip a letter and type on, start again from the lit letter. If you do not notice, the screen takes you back.',
    ),
    p('One slip counts as one miss, however many keys you press before you get back.'),
  ),

  entry(
    'cross-thread',
    'How a crossing works',
    'Thread and tension',
    ['cross-pull', 'cross-charms'],
    list(
      'Each letter or space typed without a miss adds 1 Thread.',
      'Each group with no miss adds 1 Tension. Tension starts at 1.',
      'A miss adds nothing and takes nothing away.',
      'Both start again on the next line.',
    ),
    p(
      'A group is the letters between spaces. The line "fj jf fjj" has 3 groups, and 9 presses with the 2 spaces.',
    ),
    table(
      ['What happens', 'Thread', 'Tension', 'Weave'],
      ['All clean', '9', '4', '36'],
      ['One miss in "jf"', '8', '3', '24'],
    ),
  ),
  entry(
    'cross-pull',
    'How a crossing works',
    'The pull',
    ['cross-thread', 'cross-moths'],
    p(
      'At the end of a line the loom pulls. Thread times Tension makes Weave. A band of sky appears where you typed, and it sweeps up moths.',
    ),
  ),
  entry(
    'cross-moths',
    'How a crossing works',
    'Moths',
    ['cross-pull', 'world-moths'],
    p(
      'Moths move one beat each time you press a key. Stop to think and they stop too. They cannot hurt you, and you cannot lose to them.',
    ),
    p(
      'Clean letters throw needles at them. A moth caught by a needle or the pull leaves dust. A moth you miss just flies off.',
    ),
  ),
  entry(
    'cross-charms',
    'How a crossing works',
    'Charms',
    ['market-charms', 'cross-thread'],
    p(
      'A charm is a small rule that changes your score. Before a crossing, and after lines 3 and 6, you pick one of three. A town building can add a fourth.',
    ),
    p(
      'Charms last until the crossing ends. They never change the words, the help or what you must show.',
    ),
  ),
  entry(
    'cross-knots',
    'How a crossing works',
    'Knots and guardians',
    ['world-ten', 'cross-stars', 'learn-states'],
    p(
      'Each isle has a guardian moth, tied on with knots. Each knot is one thing to show. Charms cannot loosen them.',
    ),
    table(
      ['Isle', 'What the knots ask'],
      ['1', 'F, J and space are solid'],
      ['2', 'D and K are solid, and no older key has slipped'],
      ['3', 'S and L are solid, and no older key has slipped'],
      ['4', 'A and ; are solid, and no older key has slipped'],
      ['5', 'All nine are solid, and none leaves you hunting far longer than the rest'],
      [
        '6',
        'All 24 moves between two fingers of one hand tried, none at 5 or fewer of its last 10. Two crossings.',
      ],
      [
        '7',
        'Each mix-up right 8 of the last 10 times, both ways. Two crossings, or one if you have no mix-ups.',
      ],
      ['8', 'Back within two presses after 8 of your last 10 misses. Two crossings.'],
      [
        '9',
        '85 in 100 right first time at a gentle pace, with the second half holding up. Two crossings.',
      ],
      [
        '10',
        'All nine solid and Kept, a clean enough crossing at a gentle pace, the practice total and three sittings',
      ],
    ),
  ),
  entry(
    'cross-stars',
    'How a crossing works',
    'Stars and gates',
    ['cross-knots', 'learn-states'],
    p(
      'Each isle can win back up to three stars. Your best counts, and you can replay an isle to raise it.',
    ),
    list(
      'One star: you moved on, even with loose ends.',
      'Two stars: every knot undone.',
      'Three stars: every knot undone, and one crossing there with 93 in 100 right.',
    ),
    p(
      'Isle 5 opens at 7 stars from isles 1 to 4. Isle 10 opens at 17 from isles 1 to 9. You choose where they come from. Two ways to reach 7:',
    ),
    table(
      ['Way', 'Isle 1', 'Isle 2', 'Isle 3', 'Isle 4', 'Total'],
      ['One shining isle', '3', '2', '1', '1', '7'],
      ['Steady all round', '2', '2', '2', '1', '7'],
    ),
    p(
      'Stars cannot replace the key checks. At isles 5 and 10 every key must still be solid, or strong isles could hide a weak D.',
    ),
    p('Stars come from typing alone. You cannot buy them.'),
  ),
  entry(
    'cross-results',
    'How a crossing works',
    'The words on the results screen',
    ['cross-stars', 'learn-loose'],
    table(
      ['Word', 'What it means'],
      ['Passed', 'Every knot is loose. You can move on.'],
      ['Keep going', 'Not shown yet. Nothing is lost.'],
      ['Not enough yet', 'Too few presses to say either way.'],
      ['Travels on', 'You move on and take the unfinished part with you.'],
      ['Phase done', 'The home row is finished.'],
      ['Right first time', 'Letters pressed correctly on the first try.'],
      ['Weave', 'Your score for the crossing.'],
      ['Best line', 'The biggest Weave from one line.'],
    ),
  ),

  entry(
    'learn-states',
    'How learning works',
    'New, settling, solid, Kept',
    ['learn-sittings', 'learn-help'],
    p('The game remembers your last 20 tries on each key.'),
    table(
      ['State', 'What it means'],
      ['New', 'Fewer than 12 of the last 20 right first time'],
      ['Settling', '12 or more, but not solid yet'],
      ['Solid', 'Reached 17 of 20. Stays solid unless it drops to 11.'],
      ['Kept', '17 of the first 20 again, in a later sitting'],
    ),
    p(
      'A bad patch is normal. Scoring 14 or 15 one day changes nothing. A key that drops to 11 has slipped, and gets more practice.',
    ),
  ),
  entry(
    'learn-help',
    'How learning works',
    "Why helped letters don't count",
    ['learn-states', 'start-eyes'],
    p(
      'Help appears if you pause or miss. A new key shows the key and finger. A key you know better waits longer and shows less. Slower typists get longer too.',
    ),
    p(
      'A letter typed with help showing counts neither way. Copying the answer does not show you know it.',
    ),
  ),
  entry(
    'learn-new-text',
    'How learning works',
    'Why the text changes every time',
    ['learn-mixups'],
    p('Every line is new, so you learn the keys and not one line by heart.'),
    p(
      'Early lines look like nonsense. Nine keys do not make many words, and nonsense gives every key a turn.',
    ),
  ),
  entry(
    'learn-mixups',
    'How learning works',
    'Mix-ups',
    ['learn-states', 'cross-knots'],
    p(
      "If you hit the same wrong key 3 times in a key's last 20 tries, that pair is a mix-up. Both keys may show side by side, and isle 7 is built from them.",
    ),
    p('A pair is sorted when each way round is right 8 of the last 10 times.'),
  ),
  entry(
    'learn-loose',
    'How learning works',
    'Loose ends',
    ['cross-results'],
    p(
      'After three crossings without a pass, most isles let you move on. What is missing becomes a loose end and keeps turning up.',
    ),
    p(
      'Tie off weak keys by isle 5, and moves and mix-ups by isle 10. Isles 1, 5 and 10 keep you until you pass.',
    ),
  ),
  entry(
    'learn-total',
    'How learning works',
    'The practice total',
    ['learn-states', 'q-today'],
    p(
      'Phase 1 asks for 300 clean presses on each of the nine keys. Clean means right first time with no help showing.',
    ),
    p('Your lowest key decides, so a pile of F cannot cover for a thin semicolon.'),
  ),
  entry(
    'learn-sittings',
    'How learning works',
    'Sittings, and why days matter',
    ['learn-states', 'q-today'],
    p(
      'A sitting is one go at the loom. It ends after four hours without a key press. The next one starts with a few lines and no help, to see what stayed.',
    ),
    p(
      'Practice spread over days sticks better than the same amount in one lump. A key is only Kept after it holds up in a later sitting.',
    ),
  ),
  entry(
    'learn-no-timer',
    'How learning works',
    "Why there's no timer",
    ['cross-moths'],
    p(
      'Rushing while you are still finding keys mostly means practising mistakes. So there are no countdowns, lives or lost points.',
    ),
    p(
      'Much later, on isles 9 and 10, there is a gentle pace to keep. You will hear about it then.',
    ),
  ),

  entry(
    'world-homerow',
    'The world',
    'Homerow',
    ['world-strands', 'market-town'],
    p(
      'The last town: eight houses and a long common, on the edge of the sky. It stops the rest coming undone, so you start here.',
    ),
  ),
  entry(
    'world-strands',
    'The world',
    'The Nine Strands',
    ['start-fingers'],
    table(
      ['Keys', 'Known as'],
      ['F and J', 'The Pins'],
      ['D and K', 'The Tall Pair'],
      ['S and L', 'The Ring-bound'],
      ['A and ;', 'The Small Hands'],
      ['Space', 'The Common Thread'],
    ),
  ),
  entry(
    'world-ten',
    'The world',
    'The Ten',
    ['cross-knots', 'world-moths'],
    p(
      'Ten guardian moths, one to an isle, ranked from 10 down to 1. Each leaves when you show the skill its isle teaches. You can look back at them in the shipyard.',
    ),
  ),
  ...ISLES.map(({ level, name, guardian }) => ({
    ...entry(
      `guardian-${level}`,
      'The world',
      guardian.name,
      ['world-ten'],
      p(`${guardian.title}. Number ${guardian.rank} of The Ten, tied to ${name}.`),
      p(guardian.temper),
    ),
    fromLevel: level,
  })),
  entry(
    'world-moths',
    'The world',
    'Moths',
    ['cross-moths', 'world-dust'],
    p(
      'Nibblers, dusters, cocoons and lantern moths. They came when people stopped watching what they wove. The stars went out after.',
    ),
  ),
  entry(
    'world-dust',
    'The world',
    'Dust',
    ['market-never-easier', 'world-moths'],
    p("The fine gold stuff off a moth's wings. It is what you spend in Homerow."),
  ),

  entry(
    'market-charms',
    'Market',
    'Charmwright',
    ['cross-charms', 'market-never-easier'],
    p(
      'Spend dust here to add new charms to the ones you can be offered. A bought charm goes into the draw, not straight into your hand.',
    ),
  ),
  entry(
    'market-town',
    'Market',
    'Town',
    ['world-homerow', 'market-never-easier'],
    p(
      'Raise buildings on the home isle. Each comes with a bit of its story. A few help with charms or dust, such as dealing the charms again.',
    ),
  ),
  entry(
    'market-shipyard',
    'Market',
    'Shipyard',
    ['world-ten'],
    p(
      'New sails, hulls and thread colours for the Weftward, all from plant dyes. They change the look and nothing else.',
    ),
  ),
  entry(
    'market-never-easier',
    'Market',
    'Nothing you buy makes typing easier',
    ['learn-help', 'cross-knots'],
    p(
      'No purchase changes the words, the help, the pass marks, your stars or your progress. Dust buys looks, score tricks and more dust.',
    ),
    p('Buy your way past a key and you would not learn it.'),
  ),

  entry(
    'q-fingers',
    'Questions',
    'Can the game see my fingers?',
    ['start-fingers'],
    p(
      'No. It only knows which key was pressed and when. It teaches the right finger and trusts you to use it. Sticking to it is your part.',
    ),
  ),
  entry(
    'q-backspace',
    'Questions',
    'Why no backspace?',
    ['start-slips'],
    p(
      'The line waits for the right key, so there is nothing to erase. Backspace would also pull your right little finger away from home.',
    ),
  ),
  entry(
    'q-today',
    'Questions',
    "Why can't I finish today?",
    ['learn-sittings', 'learn-total'],
    p(
      'The last check asks that each key held up in a later sitting, and that you have practised in at least three. Something learned an hour ago may be gone tomorrow.',
    ),
  ),
  entry(
    'q-gh',
    'Questions',
    'What about G and H?',
    ['start-home'],
    p(
      'They are on the middle row, but your index fingers have to leave home to reach them. They come in a later phase. In Phase 1, pressing one is a hint that a hand has moved.',
    ),
  ),
  entry(
    'q-layouts',
    'Questions',
    'I use another keyboard layout',
    ['start-fingers'],
    p(
      'Weftward teaches the US QWERTY layout. It reads where a key sits, not what your computer says it types. On another layout, the letters printed on your keys may not match the screen.',
    ),
  ),
  entry(
    'q-sticky',
    'Questions',
    'A key on my keyboard sticks',
    ['learn-states'],
    p(
      'A sticking or doubling key will add the odd miss. One miss rarely matters, since a key only needs 17 of 20. If it keeps happening, clean the keyboard or borrow another.',
    ),
  ),
  entry(
    'q-small-hands',
    'Questions',
    'I have small hands',
    ['start-sit'],
    p(
      'Phase 1 stays on one row, so there is little stretching. Keep your wrists still and your fingers curved. A smaller keyboard is fine if it has the bumps.',
    ),
  ),
  entry(
    'q-one-hand',
    'Questions',
    'Can I play with one hand?',
    ['q-fingers'],
    p(
      'You can, since the game only sees keys. But its lessons and finger advice are made for two hands. There are one-handed typing methods, and this game does not teach them.',
    ),
  ),

  entry(
    'glossary',
    'Glossary',
    'Every word in the game',
    [],
    table(
      ['Word', 'Meaning'],
      ['Bobbin', 'The brass spool-bird who gives advice'],
      ['Charm', 'A score rule you pick for one crossing'],
      ['Clean', 'Right first time, with no help showing'],
      ['Crossing', 'One round of 5 to 10 lines'],
      ['Dust', 'What moths leave behind, and what you spend'],
      ['Group', 'The letters between two spaces'],
      ['Guardian', 'The moth tied to an isle'],
      ['Home row', 'The middle row of the keyboard, where fingers rest'],
      ['Homerow', 'The town you start from'],
      ['Isle', 'One level'],
      ['Kept', 'A solid key that held up in a later sitting'],
      ['Knot', 'One thing an isle asks you to show'],
      ['Loose end', 'Something unfinished that comes with you'],
      ['Mix-up', 'Two keys you keep swapping'],
      ['Phase', 'A stage of the course. Phase 1 is the home row.'],
      ['Pull', 'The scoring moment at the end of a line'],
      ['Sitting', 'One session, ending after four quiet hours'],
      ['Solid', '17 of the last 20, until it drops to 11'],
      ['Star', 'Up to three per isle, won by typing. Some isles open at a star total.'],
      ['Strand', 'One key, as a thread of the sky'],
      ['Tension', 'Grows with each group typed with no miss'],
      ['Thread', 'Grows with each letter typed without a miss'],
      ['Weave', 'Thread times Tension: your score'],
      ['Weftward', 'Your flying loom-shuttle'],
    ),
  ),

  entry(
    'know',
    "What we know and don't",
    'What rests on study, and what is a guess',
    ['learn-sittings', 'learn-states'],
    p('Some of this has evidence behind it, mostly from small studies of adults:'),
    list(
      'Spreading practice over days works better than long lumps.',
      'Watching the screen seems to help a new skill stick.',
      'People learn where keys are fairly soon. Making it a habit takes far more presses.',
      'Help that fades as you improve looks better than help that is always there. This was tested on piano, not typing.',
    ),
    p('Much of the rest is reasoned guesswork:'),
    list(
      'The pass marks: 17 of 20, 8 of 10 and 300 presses a key.',
      'Making the line wait, and having no backspace.',
      'The order of the keys, the number of isles and the star gates.',
      'Whether a game teaches any faster than plain drills. We would not promise that.',
    ),
    p('The numbers were tried on made-up learners, not yet on many real ones.'),
  ),
];

export function almanacEntry(id: string): Entry | null {
  return ALMANAC.find((e) => e.id === id) ?? null;
}
