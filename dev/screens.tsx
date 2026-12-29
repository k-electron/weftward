/**
 * Every reading screen with made-up players, for looking at and screenshots. Dev server only.
 * /dev/screens.html?screen=book&profile=mid  (profiles: new, mid, gate, done)  &shot hides the bar
 */
import { render } from 'preact';
import { newProfile } from '../src/app/document.ts';
import type { Profile, RunLog } from '../src/app/profile.ts';
import {
  type CrossingResult,
  lastResult,
  profile,
  type Screen,
  screen,
  stage,
} from '../src/app/store.ts';
import { ALL, HOME } from '../src/core/layout.ts';
import type { KeyRecord, Requirement, RunSummary } from '../src/core/types.ts';
import { startNav } from '../src/ui/nav.ts';
import { Almanac } from '../src/ui/screens/Almanac.tsx';
import { Book } from '../src/ui/screens/Book.tsx';
import { Homerow } from '../src/ui/screens/Homerow.tsx';
import { Market } from '../src/ui/screens/Market.tsx';
import { Results } from '../src/ui/screens/Results.tsx';
import { SettingsScreen } from '../src/ui/screens/Settings.tsx';
import '../src/ui/styles/base.css';
import '../src/ui/styles/play.css';

const HOUR = 3_600_000;
const NOW = Date.now();

let seed = 7;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

function key(
  right: number,
  extra: Partial<KeyRecord> = {},
  wrongKey = 'g',
  total = 200,
): KeyRecord {
  const last = Array.from({ length: 20 }, (_, i) => (i * 7) % 20 < right);
  return {
    last,
    solid: right >= 17,
    slipped: false,
    kept: false,
    solidSitting: right >= 17 ? 1 : null,
    sittingFirst: last,
    clean: total,
    judged: Math.round(total * 1.12),
    wrong: last.map((ok) => (ok ? null : wrongKey)),
    times: Array.from({ length: 20 }, () => 380 + Math.round(random() * 80)),
    ...extra,
  };
}

function runs(count: number, lastLevel: number): RunLog[] {
  return Array.from({ length: count }, (_, i) => {
    const level = Math.max(1, Math.ceil(((i + 1) / count) * lastLevel));
    const clean = Math.min(
      0.99,
      0.74 + (i / count) * 0.18 + (random() - 0.5) * 0.08 - (level < 5 ? 0.03 : 0),
    );
    const misses = Math.round((1 - clean) * 160);
    const caught = Math.round(misses * (0.55 + (i / count) * 0.3));
    return {
      at: NOW - (count - i) * 5 * HOUR,
      sitting: 1 + Math.floor(i / 4),
      level,
      mode: i % 7 === 5 ? 'practice' : 'level',
      outcome: 'passed',
      clean,
      wpm: 7 + (i / count) * 9 + random() * 2,
      presses: 180,
      durationMs: 200_000,
      weave: 400,
      dust: 30,
      keys: Object.fromEntries(
        ALL.map((k) => {
          const bad = k === 's' ? 5 : k === 'a' && i > count - 4 ? 6 : Math.round(random() * 2);
          return [k, [18 - bad, bad, 1, 420]];
        }),
      ),
      swaps: { 's/d': 2 },
      skips: 1,
      noticed: [caught, misses],
      atOnce: Math.round(caught * 0.6),
      requirements: [],
    };
  });
}

function fresh(): Profile {
  return { ...newProfile(NOW, { reduceMotion: false, highContrast: false }), onboarded: true };
}

function mid(level: number, stars: Record<number, number>): Profile {
  const p = fresh();
  const passed = Array.from({ length: level - 1 }, (_, i) => i + 1);
  const moves: Record<string, boolean[]> = {};
  for (const hand of [HOME.slice(0, 4), HOME.slice(4)])
    for (const from of hand)
      for (const to of hand) {
        if (from === to) continue;
        const good = 6 + Math.floor(random() * 5);
        moves[`${from}>${to}`] = Array.from(
          { length: random() > 0.85 ? 3 : 10 },
          (_, i) => i < good,
        );
      }
  moves['s>d'] = [true, false, false, true, false, false, true, false, true, false];
  moves['k>;'] = [];
  return {
    ...p,
    learner: {
      ...p.learner,
      keys: {
        a: key(10, { slipped: true, solid: false }, 'q', 186),
        s: key(
          12,
          {
            wrong: [
              'd',
              null,
              'd',
              null,
              'd',
              null,
              null,
              'd',
              null,
              'd',
              null,
              'a',
              null,
              'd',
              null,
              null,
              'd',
              null,
              'a',
              null,
            ],
          },
          'd',
          142,
        ),
        d: key(17, {}, 's', 212),
        f: key(20, { kept: true }, 'd', 301),
        j: key(19, { kept: true }, 'k', 288),
        k: key(18, { kept: true }, 'j', 240),
        l: key(16, { solid: true }, 'k', 176),
        ';': key(17, { times: Array.from({ length: 20 }, () => 760) }, 'l', 131),
        ' ': key(20, { kept: true }, 'v', 420),
      },
      moves,
      mixups: { 's/d': [false, true, false, false, true, false, true, false, true, false] },
      noticed: [true, true, false, true, false, true, true, false, true, false],
      sitting: 4,
      runsThisSitting: 2,
      lastPressAt: NOW - 120_000,
      level,
      passed,
      stars,
      loose: [{ kind: 'move', id: 's>d', fromLevel: 3, dueLevel: 10 }],
    },
    game: {
      ...p.game,
      dust: 340,
      town: ['lamp', 'well', 'dye-vats'],
      finishes: [...p.game.finishes, 'sail-weld', 'thread-madder'],
      bestLine: 212,
      crossings: 14,
      pages: ['page-one-word', 'page-great-loom', 'page-selvage', 'page-copy-book'],
    },
    runs: runs(14, level),
  };
}

function done(): Profile {
  const p = mid(10, {});
  const keys = Object.fromEntries(
    ALL.map((k) => [k, key(19, { kept: true }, k === 'k' ? 'j' : 'k', 340)]),
  );
  return {
    ...p,
    learner: {
      ...p.learner,
      keys,
      moves: Object.fromEntries(Object.keys(p.learner.moves).map((m) => [m, Array(10).fill(true)])),
      mixups: {},
      noticed: Array(10).fill(true),
      passed: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      stars: { 1: 3, 2: 3, 3: 2, 4: 3, 5: 3, 6: 2, 7: 3, 8: 3, 9: 2, 10: 2 },
      loose: [],
      checkPassed: true,
      phaseDone: true,
    },
    game: { ...p.game, dust: 1260, crossings: 46, pages: p.game.pages },
    runs: runs(46, 10),
  };
}

const knot = (
  id: string,
  label: string,
  met: boolean,
  have: number,
  need: number,
  missing: string[] = [],
): Requirement => ({
  id,
  kind: id.startsWith('solid') ? 'solid' : 'moves',
  label,
  have,
  need,
  met,
  notEnough: false,
  missing,
});

function result(who: string, p: Profile): CrossingResult | null {
  if (who === 'new') return null;
  const finished = who === 'done';
  const gated = who === 'gate';
  const level = finished ? 10 : gated ? 4 : p.learner.level;
  const summary: RunSummary = {
    level,
    isle: level,
    mode: 'level',
    lines: [],
    texts: [],
    clean: finished ? 0.96 : 0.87,
    wpm: 13,
    requirements: finished
      ? [
          knot('solid:all', 'All nine keys are solid', true, 9, 9),
          knot('kept', 'Every key has held up', true, 9, 9),
        ]
      : gated
        ? [
            knot('solid:new', 'A and ; are solid', true, 2, 2),
            knot('moves', 'Every same-hand move is coming along', false, 19, 24, ['s>d']),
            knot('unslipped', 'No older key has slipped', true, 1, 1),
          ]
        : [
            knot('moves', 'Every same-hand move is coming along', false, 19, 24, ['s>d']),
            knot('solid:s', 'S is solid', false, 12, 17, ['s']),
            knot('unslipped', 'No older key has slipped', false, 0, 1, ['a']),
            knot('runs', 'Two crossings here', true, 2, 2),
          ],
    outcome: finished ? 'phase done' : gated ? 'passed' : 'keep going',
    tiedOff: finished ? [] : [{ kind: 'key', id: 'l', fromLevel: 3, dueLevel: 5 }],
    carried: gated ? [{ kind: 'move', id: 's>d', fromLevel: 4, dueLevel: 10 }] : [],
    changes: finished
      ? []
      : [
          { key: 'a', from: 'solid', to: 'settling' },
          { key: 'd', from: 'settling', to: 'solid' },
        ],
    newlyKept: finished ? [';'] : ['k'],
    nextLevel: finished ? 10 : p.learner.level,
    stars: { before: finished ? 1 : 0, after: finished ? 2 : gated ? 1 : 0 },
    gate: gated ? { level: 5, have: 6, need: 7 } : null,
  };
  // S and D as they were, a few misses ago, so their keys fill on the screen.
  const before = { ...p.learner.keys };
  for (const [k, missed] of [
    ['s', 4],
    ['d', 6],
  ] as const) {
    const rec = before[k];
    if (rec?.last.length && !finished) {
      before[k] = { ...rec, solid: false, last: rec.last.map((ok, i) => ok && i >= missed) };
    }
  }
  return {
    summary,
    before,
    asked: summary.requirements,
    taught: false,
    dust: 46,
    weave: 512,
    bestLine: 168,
    felled: 23,
    newRecord: !gated,
    reckoning: { lines: [], counting: 5, total: 512, counted: 512, previous: null, best: null },
    page: 'page-copy-book',
    retied: summary.requirements.filter((r) => r.id === 'unslipped' && !r.met),
    guardianLeft: summary.outcome !== 'keep going',
  };
}

const params = new URLSearchParams(location.search);
const who = params.get('profile') ?? 'mid';
const players: Record<string, () => Profile> = {
  new: fresh,
  mid: () => mid(6, { 1: 3, 2: 2, 3: 1, 4: 2, 5: 1 }),
  gate: () => mid(5, { 1: 2, 2: 1, 3: 1, 4: 2 }),
  done,
};
const player = (players[who] ?? (players.mid as () => Profile))();
profile.value = player;
lastResult.value = result(who, player);
const wanted = params.get('screen') ?? 'homerow';
screen.value = {
  name: wanted,
  ...(params.get('tab') ? { tab: params.get('tab') } : {}),
  ...(params.get('entry') ? { entry: params.get('entry') } : {}),
} as Screen;

function Gallery() {
  const at = screen.value;
  const link = (s: string, w: string) => `?screen=${s}&profile=${w}`;
  const body = () => {
    switch (at.name) {
      case 'homerow':
        return <Homerow />;
      case 'market':
        return <Market {...(at.tab ? { tab: at.tab } : {})} />;
      case 'results':
        return <Results />;
      case 'book':
        return <Book />;
      case 'almanac':
        return <Almanac {...(at.entry ? { entry: at.entry } : {})} />;
      case 'settings':
        return <SettingsScreen />;
      default:
        return (
          <p id="elsewhere">
            Would open: {at.name}
            {at.name === 'crossing' && at.practiceLevel ? ` (practice ${at.practiceLevel})` : ''}
          </p>
        );
    }
  };
  return (
    <>
      {body()}
      {!params.has('shot') && (
        <nav id="gallery">
          {['homerow', 'market', 'results', 'book', 'almanac', 'settings'].map((s) => (
            <a key={s} href={link(s, who)} aria-current={s === wanted ? 'page' : undefined}>
              {s}
            </a>
          ))}
          {Object.keys(players).map((w) => (
            <a key={w} href={link(wanted, w)} aria-current={w === who ? 'page' : undefined}>
              {w}
            </a>
          ))}
        </nav>
      )}
    </>
  );
}

document.documentElement.dataset.motion = 'full';
startNav();
const app = document.getElementById('app');
const canvas = document.getElementById('stage');
if (app) render(<Gallery />, app);
if (canvas && !params.has('flat')) {
  import('../src/render/stage.ts')
    .then(async ({ createStage }) => {
      stage.value = await createStage(canvas, player.settings);
    })
    .catch((error) => console.warn('No canvas', error));
}
