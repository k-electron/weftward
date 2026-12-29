/**
 * The in-game handbook. Assumes the reader has never played a game like this. Numbers and rules are
 * read from the level file, so they can't drift from what the game does.
 */
import type { Level, Phase } from '../core/config/types.ts';
import { PAIR_RIGHT_NEEDED } from '../core/learner/record.ts';
import type { Key } from '../core/types.ts';
import { CLOTH_STEP } from '../game/crossing.ts';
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

const listed = new Intl.ListFormat('en-GB', { type: 'conjunction' });
const isles = (which: readonly number[]) =>
  `${which.length > 1 ? 'isles' : 'isle'} ${listed.format(which.map(String))}`;
const percent = (share: number) => Math.round(share * 100);
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const keyName = (key: Key) => (key === ' ' ? 'space' : key.toUpperCase());

/** What one isle's knots ask, in words. `paced` is false until the learner may hear about pace. */
function knotsAsk(phase: Phase, level: Level, paced: boolean): string {
  const { pass, newKeys } = level;
  const { total } = phase;
  const asks: string[] = [];
  const last: string[] = [];
  if (pass.solid === 'all') asks.push('all nine keys are solid');
  else if (pass.solid) {
    const keys = pass.solid === 'new' ? newKeys : [...pass.solid];
    asks.push(`${listed.format(keys.map(keyName))} are solid`);
  }
  if (pass.kept === 'all') asks.push('every key is Kept');
  if (pass.unslipped && pass.unslipped !== 'none' && pass.solid !== 'all') {
    asks.push('no older key has slipped');
  }
  if (pass.even !== undefined) asks.push('none still leaves you hunting');
  if (pass.moves === 'all') {
    asks.push('every move between two fingers of one hand is tried 3 times');
    asks.push('none is right half the time or less');
  }
  if (pass.pairs === 'own') {
    asks.push(`each mix-up is right ${PAIR_RIGHT_NEEDED} of the last 10 times, both ways`);
  }
  if (pass.noticed) {
    asks.push('you are back within two presses after 8 of your last 10 misses');
  }
  if (pass.score !== undefined) {
    asks.push(`${percent(pass.score)} in 100 are right first time in one crossing`);
  }
  if (pass.pace !== undefined && paced) asks.push(`you keep up ${pass.pace} words a minute`);
  if (pass.fade !== undefined) {
    asks.push(`the second half is no more than ${percent(pass.fade)} in 100 worse than the first`);
  }
  if (pass.total !== undefined) last.push(`${total.presses} clean presses on every key`);
  if (pass.sessions !== undefined) last.push(`${pass.sessions} sittings`);

  let words = sentence(listed.format(asks));
  if (pass.noticed) words += '. A crossing with 95 in 100 right counts too';
  if (last.length) words += `. Then ${listed.format(last)}, which can come afterwards`;
  if (pass.runs !== undefined && pass.runs > 1) {
    words += pass.runs === 2 ? '. Two crossings' : `. ${pass.runs} crossings`;
    if (level.when.noMixups.pass?.runs === 1) words += ', or one if you have no mix-ups';
  }
  return `${words}.`;
}

/** Two ways to reach a gate with the isles below it: one isle shining, or all of them steady. */
function gateWays(need: number, isleCount: number): string[][] {
  const fill = (next: (stars: number[]) => number) => {
    const stars = new Array<number>(isleCount).fill(1);
    for (let i = isleCount; i < need; i++) {
      const at = next(stars);
      stars[at] = (stars[at] ?? 0) + 1;
    }
    return [...stars.map(String), String(Math.max(need, isleCount))];
  };
  const shining = fill((stars) => stars.findIndex((n) => n < 3));
  const steady = fill((stars) => stars.indexOf(Math.min(...stars)));
  return [
    ['One shining isle', ...shining],
    ['Steady all round', ...steady],
  ];
}

/** `reached` is the learner's level. Pace is only mentioned once they get to the isle that has it. */
export function almanac(phase: Phase, reached: number): Entry[] {
  const { bars } = phase;
  const presses = phase.total.presses;
  const first = phase.levels[0] as Level;
  const [fewest, most] = first.settings.lines;
  const cold = phase.levels.find((l) => l.start)?.start?.count ?? 0;
  const numbered = phase.levels.map((level, i) => ({ level, isle: i + 1 }));
  const where = (test: (level: Level) => boolean) =>
    numbered.filter(({ level }) => test(level)).map(({ isle }) => isle);
  const cloth = (isle: number) => Math.round((1 + CLOTH_STEP * (isle - 1)) * 10) / 10;
  const gates = numbered.filter(({ level }) => level.needsStars > 0);
  const firstGate = gates[0];
  const paced = where((l) => l.pass.pace !== undefined);
  const mayHearPace = reached >= (paced[0] ?? Infinity);
  const carryAfter = phase.levels.find((l) => l.carryAfter !== null)?.carryAfter ?? 0;
  const stay = where((l) => l.carryAfter === null);
  const allKeys = where((l) => l.pass.solid === 'all');
  const check = phase.levels.at(-1) as Level;
  const quiet = where((l) => !l.settings.sound);

  return [
    entry(
      'start-minute',
      'Start here',
      'How to play in one minute',
      ['start-sit', 'cross-thread'],
      list(
        'Pick an isle in Homerow, the home town.',
        `A crossing is usually ${fewest} to ${most} lines. Type each line as you see it.`,
        `The first crossing of a sitting starts with ${cold} extra lines and no help.`,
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
      p('If you pause or miss, help shows you the key on screen.'),
      p(
        `On ${isles(where((l) => l.settings.show === 'phrase'))} the line comes a piece at a time. A small stitch after the letters means more is coming. It is not a key.`,
      ),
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
      p(`On ${isles(quiet)} a miss makes no sound. Watch the screen and you will see it at once.`),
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
      'cross-cloth',
      'How a crossing works',
      'Isle cloth',
      ['cross-pull', 'cross-best'],
      p(
        `Cloth on farther isles is worth more. Each isle's cloth is worth a tenth more Weave than the one before, so isle ${phase.levels.length} is worth ${cloth(phase.levels.length)} times isle 1.`,
      ),
      p(
        'After a pull, the sum shows it as Isle cloth, beside anything your charms multiply by. Weave is rounded to a whole number.',
      ),
      p('It only changes your score. The moths do not feel it.'),
    ),
    entry(
      'cross-best',
      'How a crossing works',
      'Isle best',
      ['cross-pull', 'cross-cloth'],
      p(
        'The most Weave you have made to an isle in one crossing is kept. It shows under Weave, and turns gold once you beat it.',
      ),
      p('It is for fun. No knot, star or purchase depends on it.'),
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
        'A charm is a small rule that changes your score. From your second crossing on, you pick one of three before you start and after lines 2 and 4. A town building can add a fourth.',
      ),
      p(
        'Charms last until the crossing ends. They never change the words, the help or what you must show.',
      ),
    ),
    entry(
      'cross-knots',
      'How a crossing works',
      'Knots and guardians',
      ['cross-loose-knots', 'world-ten', 'cross-stars', 'learn-states'],
      p(
        'Each isle has a guardian moth, tied on with knots. Each knot is one thing to show. Charms cannot untie them.',
      ),
      p(
        `The guardian leaves only when you finish a crossing with every knot holding. On isle ${phase.levels.length} it leaves when all of Phase 1 is done.`,
      ),
      table(
        ['Isle', 'What the knots ask'],
        ...numbered.map(({ level, isle }) => [String(isle), knotsAsk(phase, level, mayHearPace)]),
      ),
    ),
    entry(
      'cross-loose-knots',
      'How a crossing works',
      'Loose knots',
      ['cross-knots', 'cross-results'],
      p(
        'A knot comes loose the moment you meet it, and stays loose for the rest of that crossing. When every knot is loose, finish the crossing.',
      ),
      p(
        'A knot marked "being checked" was already met when you set out, but typing could still undo it, so it is not ticked yet.',
      ),
      p(
        'The finish looks at them all once more. If a loose knot did not hold, the results say which.',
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
        'Two stars: every knot untied.',
        `Three stars: every knot untied, and one crossing there with ${percent(phase.stars.fine)} in 100 right. Only letters typed without help count, and they must be at least ${percent(phase.stars.judged)} in 100 of the crossing.`,
      ),
      p(
        `${gates
          .map(
            ({ level, isle }) =>
              `Isle ${isle} opens at ${level.needsStars} stars from isles 1 to ${isle - 1}.`,
          )
          .join(
            ' ',
          )} You choose where they come from. Two ways to reach ${firstGate?.level.needsStars}:`,
      ),
      table(
        [
          'Way',
          ...numbered.slice(0, (firstGate?.isle ?? 1) - 1).map(({ isle }) => `Isle ${isle}`),
          'Total',
        ],
        ...gateWays(firstGate?.level.needsStars ?? 0, (firstGate?.isle ?? 1) - 1),
      ),
      p(
        `Stars cannot replace the key checks. At ${isles(allKeys)} every key must still be solid, or strong isles could hide a weak D.`,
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
        ['The guardian has gone', 'Every knot is untied. You move on.'],
        ['Untied', 'That knot is done.'],
        ['Still tied', 'That knot is not done yet.'],
        ['Keep going', 'Not shown yet. Nothing is lost.'],
        ['Not enough to tell yet', 'Too few presses to say either way.'],
        ['Onwards', 'You move on and take the unfinished part with you.'],
        ['Good practice', 'A replay. It moves nothing on, but can win stars.'],
        ['The edge of the sky holds', 'The home row is finished.'],
        [
          'Right first time',
          'Letters you got on the first try, with no help showing. With too much help, it cannot tell.',
        ],
        ['Weave', 'Your score for the crossing.'],
        ['Best line', 'The biggest Weave from one line.'],
      ),
    ),

    entry(
      'learn-states',
      'How learning works',
      'New, settling, solid, Kept',
      ['learn-sittings', 'learn-help'],
      p(`The game remembers your last ${bars.of} tries on each key.`),
      table(
        ['State', 'What it means'],
        ['New', `Fewer than ${bars.settling} of the last ${bars.of} right first time`],
        ['Settling', `${bars.settling} or more, but not solid yet`],
        [
          'Solid',
          `Reached ${bars.solid} of ${bars.of}. Stays solid unless it drops to ${bars.slipped}.`,
        ],
        ['Kept', `${bars.solid} of the first ${bars.of} again, in a later sitting`],
      ),
      p(
        `A bad patch is normal. Scoring ${bars.slipped + 3} or ${bars.slipped + 4} one day changes nothing. A key that drops to ${bars.slipped} has slipped, and gets more practice.`,
      ),
    ),
    entry(
      'learn-help',
      'How learning works',
      "Why helped letters don't count",
      ['learn-states', 'start-eyes'],
      p(
        'Help appears if you pause or miss. A new key shows the key and finger. A key you know better waits longer and shows less. The first lines of a sitting and the last isle have none.',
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
        `If you hit the same wrong key 3 times in a key's last ${bars.of} tries, that pair is a mix-up. The key you need then lights up, with the other one drawn faintly beside it and marked “not”, and ${isles(where((l) => l.pass.pairs === 'own'))} is built from them.`,
      ),
      p(`A pair is sorted when each way round is right ${PAIR_RIGHT_NEEDED} of the last 10 times.`),
    ),
    entry(
      'learn-loose',
      'How learning works',
      'Loose ends',
      ['cross-results'],
      p(
        `After ${carryAfter} crossings without a pass, most isles let you move on. What is missing becomes a loose end and keeps turning up.`,
      ),
      p(
        `Tie off weak keys by isle ${allKeys[0]}, and moves and mix-ups by isle ${phase.levels.length}. ${sentence(isles(stay))} keep you until you pass.`,
      ),
    ),
    entry(
      'learn-total',
      'How learning works',
      'The practice total',
      ['learn-states', 'q-today'],
      p(
        `Phase 1 asks for ${presses} clean presses on each of the nine keys. Clean means right first time with no help showing.`,
      ),
      p('Your lowest key decides, so a pile of F cannot cover for a thin semicolon.'),
    ),
    entry(
      'learn-sittings',
      'How learning works',
      'Sittings, and why days matter',
      ['learn-states', 'q-today'],
      p(
        `A sitting is one go at the loom. It ends after ${phase.sittingGapHours} hours without a key press. The next one starts with a few lines and no help, to see what stayed.`,
      ),
      p(
        'Practice spread over days sticks better than the same amount in one lump. A key is only Kept after it holds up in a later sitting.',
      ),
      p(
        `Isle ${phase.levels.length} is the check. It comes first thing in a new sitting, with no help. If it is not there yet, you practise and try again in a later sitting.`,
      ),
    ),
    entry(
      'learn-no-timer',
      'How learning works',
      "Why there's no timer",
      ['cross-moths'],
      p(
        'While you are still finding keys, what counts is pressing the right one. A clock mostly makes people practise mistakes. So there are no countdowns, lives or lost points.',
      ),
      ...(mayHearPace
        ? [
            p(
              `On ${isles(paced)} there is a gentle pace to keep: ${paced.map((n) => phase.levels[n - 1]?.pass.pace).join(' and then ')} words a minute. ${sentence(isles(where((l) => l.settings.beat !== null)))} has a soft beat: a tick for each letter or space. It is a guide, not a race. Stop for 3 seconds and it waits for your next press. You can turn it off in Settings.`,
            ),
          ]
        : []),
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
        'Ten guardian moths, one to an isle, ranked from 10 down to 1. Each leaves at the end of a crossing that shows the skill its isle teaches. The last one waits until all of Phase 1 is done. You can look back at them in the shipyard.',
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
        `The last check asks that each key held up in a later sitting, and that you have practised in at least ${check.pass.sessions}. Something learned an hour ago may be gone tomorrow.`,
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
        `A sticking or doubling key will add the odd miss. One miss rarely matters, since a key only needs ${bars.solid} of ${bars.of}. If it keeps happening, clean the keyboard or borrow another.`,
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
        ['Crossing', `One round of lines, usually ${fewest} to ${most}`],
        ['Dust', 'What moths leave behind, and what you spend'],
        ['Group', 'The letters between two spaces'],
        ['Guardian', 'The moth tied to an isle'],
        ['Home row', 'The middle row of the keyboard, where fingers rest'],
        ['Homerow', 'The town you start from'],
        ['Isle', 'One step of the course, with its own guardian'],
        ['Isle best', 'The most Weave you have made to an isle in one crossing'],
        ['Isle cloth', 'What an isle multiplies your Weave by'],
        ['Kept', 'A solid key that held up in a later sitting'],
        ['Knot', 'One thing an isle asks you to show'],
        ['Loose end', 'Something unfinished that comes with you'],
        ['Loose knot', 'A knot you have met. It stays loose until the crossing ends.'],
        ['Mix-up', 'Two keys you keep swapping'],
        ['Phase', 'A stage of the course. Phase 1 is the home row.'],
        ['Pull', 'The scoring moment at the end of a line'],
        ['Sitting', `One go at the loom, ending after ${phase.sittingGapHours} quiet hours`],
        ['Solid', `${bars.solid} of the last ${bars.of}, until it drops to ${bars.slipped}`],
        ['Star', 'Up to three per isle, won by typing. Some isles open at a star total.'],
        ['Strand', 'One key, as a thread of the sky'],
        ['Tension', 'Grows with each group typed with no miss'],
        ['Thread', 'Grows with each letter typed without a miss'],
        ['Weave', 'Thread times Tension, then any charms and isle cloth: your score'],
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
        `The pass marks: ${bars.solid} of ${bars.of}, ${PAIR_RIGHT_NEEDED} of 10 and ${presses} presses a key.`,
        'Making the line wait, and having no backspace.',
        'The order of the keys, the number of isles and the star gates.',
        'Whether a game teaches any better than plain drills. We would not promise that.',
      ),
      p('The numbers were tried on made-up learners, not yet on many real ones.'),
    ),
  ];
}
