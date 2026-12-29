/**
 * What a crossing brought home, in order: the news, what is left here, what to work on and the way
 * on. Then a short row of numbers, the knots and any story page. The rest is behind "More".
 */

import { useState } from 'preact/hooks';
import { clock } from '../../app/clock.ts';
import type { Profile } from '../../app/profile.ts';
import {
  audio,
  type CrossingResult,
  go,
  lastResult,
  profile,
  updateProfile,
} from '../../app/store.ts';
import { pickTip } from '../../content/advisor.ts';
import { isleFor } from '../../content/isles.ts';
import { PAGES } from '../../content/pages.ts';
import { shows } from '../../content/shows.ts';
import { type TutorialStep, type TutorialTrigger, tutorialSteps } from '../../content/tutorial.ts';
import { runShare } from '../../core/scorer/measures.ts';
import type { Requirement, RunSummary, StarGate } from '../../core/types.ts';
import { keyMark, keyName, MARK_LABEL } from '../book/analysis.ts';
import { DataTable } from '../book/Figure.tsx';
import { PHASE } from '../book/phase.ts';
import { better, keyShares, nextUp, waitingWords } from '../book/story.ts';
import { checkAhead, checkWords, visitAhead, visitWords } from '../components/check.ts';
import { Dialog } from '../components/Dialog.tsx';
import { Dust } from '../components/Dust.tsx';
import { KeyHint } from '../components/KeyHint.tsx';
import {
  asksSolid,
  knotCount,
  knotShort,
  oldKnots,
  openKnots,
  SOLID_RULE,
} from '../components/knotwords.ts';
import { Meter } from '../components/Meter.tsx';
import { MoreBelow } from '../components/MoreBelow.tsx';
import { offeredIsle, setOut, waitsForRest } from '../components/play.ts';
import { Stars } from '../components/Stars.tsx';
import { useCheckGuard } from '../components/useCheckGuard.tsx';
import { useCountUp } from '../components/useCountUp.ts';
import { useQuietScene } from '../components/useScene.ts';
import { useScreenFocus } from '../components/useScreenFocus.ts';
import {
  changeWords,
  headline,
  nextStarWords,
  replayed,
  retiedWords,
  sentence,
  subline,
} from '../components/words.ts';
import '../styles/screens.css';

const number = (n: number): string => n.toLocaleString('en-GB');

/** The first tutorial card that is due after this crossing, if any. */
function dueCard(p: Profile, summary: RunSummary): TutorialStep | null {
  const due: [boolean, TutorialTrigger][] = [
    [summary.mode === 'level', 'first-results'],
    [shows(PHASE, p.learner).stars, 'first-stars'],
    [summary.gate !== null, 'first-gate'],
    [summary.carried.length > 0, 'first-loose-end'],
  ];
  for (const [now, trigger] of due) {
    const step = now ? tutorialSteps(PHASE, trigger, p.game.tips)[0] : undefined;
    if (step) return step;
  }
  return null;
}

const noteSeen = (id: string): void =>
  updateProfile((now) => ({ ...now, game: { ...now.game, tips: [...now.game.tips, id] } }));

interface Said {
  /** Null once put away. */
  card: TutorialStep | null;
  tip: { id: string; text: string } | null;
  better: ReturnType<typeof better>;
  next: string;
}

/** What was said about a crossing, so coming back from the Pattern Book finds the same page. */
const saidAbout = new WeakMap<CrossingResult, Said>();

function sayAbout(p: Profile, result: CrossingResult): Said {
  const { summary } = result;
  // A guardian beaten in practice is a pass, to the words about what comes next too.
  const told: RunSummary = result.guardianLeft ? { ...summary, outcome: 'passed' } : summary;
  // The crossing just ended is already the newest in the record.
  const said = saidAbout.get(result) ?? {
    card: dueCard(p, summary),
    tip: pickTip({
      trigger: 'results',
      record: p.learner,
      game: p.game,
      summary: told,
      quiet: !shows(PHASE, p.learner).advisor,
      now: clock.now(),
      seed: p.game.crossings,
    }),
    better: better(summary, p.runs.slice(0, -1)),
    next: nextUp(p.learner, told, p.runs),
  };
  saidAbout.set(result, said);
  return said;
}

/** The next star gate not yet passed, with the stars counted towards it. */
function gateAhead(p: Profile): StarGate | null {
  const { passed, stars } = p.learner;
  const at = PHASE.levels.findIndex((l, i) => l.needsStars > 0 && !passed.includes(i + 1));
  if (at < 0) return null;
  let have = 0;
  for (let level = 1; level <= at; level++) have += stars[level] ?? 0;
  return { level: at + 1, need: PHASE.levels[at]?.needsStars ?? 0, have };
}

function Knot({ knot, all = false }: { knot: Requirement; all?: boolean }) {
  const waiting = knot.notEnough ? 'not enough to tell yet' : knotShort(knot);
  const count = knotCount(knot);
  return (
    <li class={knot.met ? 'knot met' : 'knot'}>
      <span class="knot-mark" aria-hidden="true">
        {knot.met ? '✓' : '○'}
      </span>
      <span class="knot-label">
        {knot.label}
        {!knot.met && waiting && <span class="muted"> · {waiting}</span>}
      </span>
      <span class="knot-state">
        {knot.met ? (
          all && 'Untied'
        ) : count ? (
          <>
            <Meter have={knot.have} need={knot.need} />
            {count}
          </>
        ) : (
          'Still tied'
        )}
      </span>
    </li>
  );
}

/** The stars: shown when one was won, or while a gate ahead still wants more. */
function StarLine({ summary, ahead }: { summary: RunSummary; ahead: StarGate | null }) {
  const won = summary.stars.after - summary.stars.before;
  const wanted = ahead && ahead.have < ahead.need ? ahead : null;
  const any = summary.stars.after > 0 || (wanted?.have ?? 0) > 0;
  if (won <= 0 && !summary.gate && !(wanted && any)) return null;
  const gate = summary.gate ?? wanted;
  return (
    <p class="results-stars">
      <Stars count={summary.stars.after} />
      <span>
        {won > 0 && <strong>You won {won === 1 ? 'a star' : `${won} stars`} here. </strong>}
        {gate && `Isle ${gate.level} opens at ${gate.need} stars. You have ${gate.have}.`}
      </span>
    </p>
  );
}

function KeyTable({ p, summary }: { p: Profile; summary: RunSummary }) {
  const shares = keyShares(summary);
  const rows = Object.keys(p.learner.keys)
    .filter((key) => shares.has(key))
    .map((key) => {
      const s = shares.get(key) ?? { right: 0, of: 0, helped: 0 };
      return [
        sentence(keyName(key)),
        s.of ? `${s.right} of ${s.of}` : 'all with help',
        MARK_LABEL[keyMark(p.learner.keys[key])],
      ];
    });
  if (!rows.length) return null;
  return (
    <section>
      <h3>Your keys this crossing</h3>
      <p class="muted small">{SOLID_RULE}</p>
      <DataTable head={['Key', 'Right first time, without help', 'Now']} rows={rows} />
    </section>
  );
}

interface MoreProps {
  p: Profile;
  result: CrossingResult;
  tip: Said['tip'];
  onClose: () => void;
}

function More({ p, result, tip, onClose }: MoreProps) {
  const { summary } = result;
  const open = shows(PHASE, p.learner);
  const knots = openKnots(summary.requirements, oldKnots(p.runs, summary.isle));
  const changes = changeWords(summary);
  return (
    <Dialog title="More about this crossing" class="more">
      <div class="more-body scroll">
        {knots.length > 0 && (
          <section>
            <h3>Knots</h3>
            <ul class="knots">
              {knots.map((k) => (
                <Knot key={k.id} knot={k} all />
              ))}
            </ul>
          </section>
        )}
        <KeyTable p={p} summary={summary} />
        {changes.length > 0 && (
          <section>
            <h3>What changed</h3>
            <ul class="plain">
              {changes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h3>{open.stars ? 'Moths, lines and stars' : 'Moths and lines'}</h3>
          <ul class="plain">
            <li>
              {result.felled} {result.felled === 1 ? 'moth' : 'moths'} caught.
              {open.market && ' They left the dust.'}
            </li>
            <li>
              Your best line wove {number(result.bestLine)}
              {result.newRecord ? ', the most you have ever woven in one line.' : '.'}
            </li>
            {open.stars && summary.isle === summary.level && (
              <li>
                <Stars count={summary.stars.after} />{' '}
                {nextStarWords(summary.stars.after, PHASE.stars)}
              </li>
            )}
          </ul>
        </section>
        {tip && (
          <section>
            <h3>Bobbin, your brass bird, says</h3>
            <p>{tip.text}</p>
          </section>
        )}
      </div>
      <MoreBelow />
      <button type="button" class="btn" data-nav data-nav-first data-nav-back onClick={onClose}>
        Close
      </button>
    </Dialog>
  );
}

function Report({ p, result }: { p: Profile; result: CrossingResult }) {
  const { summary } = result;
  const isle = isleFor(summary.isle);
  const open = shows(PHASE, p.learner);
  // Stars go by `level`, so where that is not the isle shown they are left unsaid.
  const starsHere = open.stars && summary.isle === summary.level;
  const [said] = useState(() => sayAbout(p, result));
  const [card, setCard] = useState(said.card);
  const [more, setMore] = useState(false);
  const [reading, setReading] = useState(false);
  const still = p.settings.reduceMotion;
  const dust = useCountUp(result.dust, still);
  const weave = useCountUp(result.weave, still);
  // A share never counts up: every number on the way to it would be untrue.
  const clean = Math.round(summary.clean * 100);
  // With help showing for most letters, a share right first time would mislead.
  const { enough } = runShare(summary.lines, PHASE.stars.judged);
  const { start, warning } = useCheckGuard(p.learner);
  // The way on takes the focus again once the card is put away.
  useScreenFocus(card === null, true);

  const guardian = isle?.guardian.name ?? 'The guardian';
  const title = headline(summary, guardian, result.guardianLeft, said.better.text);
  // "Every letter was right" only says the share below again, so just real news goes under.
  const news = said.better.improved ? said.better.text : '';
  const under = subline(summary, guardian, result.guardianLeft, news, isle?.mended);
  const shown = openKnots(summary.requirements, oldKnots(p.runs, summary.isle));
  const tied = shown.filter((r) => !r.met);
  // A key the headline has just called solid is not ticked off again underneath.
  const knots = / solid$/.test(title) ? shown.filter((r) => !r.met || r.kind !== 'solid') : shown;
  const retied = retiedWords(result.retied);
  const check = checkAhead(p.learner);
  const page = open.story ? PAGES.find((pg) => pg.id === result.page) : undefined;
  const { gate } = summary;
  const visit = visitAhead(p.learner);
  // Nothing more today gets anywhere: the check is resting, or only another visit is owed.
  const resting = waitsForRest(p.learner) || visit?.open === false;
  const done = p.learner.phaseDone;
  const onward = !gate && !resting && !done;
  const replay = summary.isle !== p.learner.level || done;
  // While the check rests, this screen says what Homerow says: stop, and come back to it.
  const waiting = check && !check.open ? check : null;
  const failedCheck =
    summary.mode === 'level' && summary.level === PHASE.levels.length && !summary.newlyKept.length;
  const next = waiting
    ? (waitingWords(p.learner) ??
      (failedCheck ? said.next : 'Nothing to practise first. Go straight to the check next visit.'))
    : said.next;

  const putAway = () => {
    if (!card) return;
    audio.value?.ui('choose');
    noteSeen(card.id);
    said.card = null;
    setCard(null);
  };
  const showMore = () => {
    audio.value?.ui('choose');
    if (said.tip && !p.game.tips.includes(said.tip.id)) noteSeen(said.tip.id);
    setMore(true);
  };

  return (
    <main class="results">
      <div class="results-body scroll">
        <article class="panel results-panel">
          <header class="results-head">
            <p class="eyebrow">
              {isle?.name ?? 'Crossing'} · isle {summary.isle}
              {replayed(summary) ? ' · practice' : ''}
            </p>
            <h1>{title}</h1>
            {under && <p class="results-left">{under}</p>}
          </header>

          <p class="results-next">{next}</p>
          {waiting && <p class="results-note">{checkWords(waiting)}</p>}
          {visit && <p class="results-note">{visitWords(visit)}</p>}

          {onward ? (
            <button
              type="button"
              class="btn btn-primary results-go"
              data-nav
              data-nav-first
              onClick={() => setOut(p.learner, offeredIsle(p.learner))}
            >
              Next crossing
            </button>
          ) : (
            <button
              type="button"
              class="btn btn-primary results-go"
              data-nav
              data-nav-first
              data-nav-back
              onClick={() => go({ name: 'homerow' })}
            >
              {gate ? 'Choose an isle' : resting ? 'Finish for today' : 'Home'}
            </button>
          )}

          <ul class="tally">
            {enough && (
              <li>
                <span class="muted">Right first time</span>
                <strong>{clean}%</strong>
                <span class="muted small">of letters without help</span>
              </li>
            )}
            <li>
              <span class="muted">Weave</span>
              <strong>{number(weave)}</strong>
            </li>
            {open.market && (
              <li>
                <span class="muted">Dust, to spend at the Market</span>
                <strong>
                  <Dust amount={dust} label={false} />
                </strong>
              </li>
            )}
          </ul>

          {tied.length > 0 && (
            <section class="results-knots" aria-label="Knots">
              {retied && <p class="results-retied">{retied}</p>}
              <ul class={knots.length > 3 ? 'knots knots-two' : 'knots'}>
                {knots.map((k) => (
                  <Knot key={k.id} knot={k} />
                ))}
              </ul>
              {asksSolid(knots) && <p class="muted small">{SOLID_RULE}</p>}
            </section>
          )}

          {starsHere && <StarLine summary={summary} ahead={gateAhead(p)} />}

          {page && (
            <section class="results-page" aria-label="A page turned up">
              <p>
                <strong>A page turned up: {page.title}.</strong>
              </p>
              <button type="button" class="btn btn-small" data-nav onClick={() => setReading(true)}>
                Read on
              </button>
            </section>
          )}

          <nav class="results-actions" aria-label="More and where next">
            <button type="button" class="btn btn-small" data-nav onClick={showMore}>
              More
            </button>
            {onward && (
              <button
                type="button"
                class="btn btn-small"
                data-nav
                data-nav-back
                onClick={() => go({ name: 'homerow' })}
              >
                Home
              </button>
            )}
            {/* Going back over an isle is for stars, so it waits for them. */}
            {replay && open.stars && !resting && (
              <button
                type="button"
                class="btn btn-small"
                data-nav
                onClick={() => start(summary.isle)}
              >
                Replay {isle?.name}
              </button>
            )}
            {open.market && (
              <button
                type="button"
                class="btn btn-small"
                data-nav
                onClick={() => go({ name: 'market' })}
              >
                Market
              </button>
            )}
            {open.book && (
              <button
                type="button"
                class="btn btn-small"
                data-nav
                onClick={() => go({ name: 'book' })}
              >
                Pattern Book
              </button>
            )}
          </nav>
        </article>
      </div>
      <MoreBelow />
      <KeyHint />

      {more && !card && (
        <More p={p} result={result} tip={said.tip} onClose={() => setMore(false)} />
      )}
      {warning}
      {page && reading && !card && (
        <Dialog title={page.title}>
          <p>{page.text}</p>
          <p class="muted small">It is kept in the Almanac, your rule book.</p>
          <button
            type="button"
            class="btn"
            data-nav
            data-nav-first
            data-nav-back
            onClick={() => setReading(false)}
          >
            Close
          </button>
        </Dialog>
      )}
      {card && (
        <Dialog title={card.title} class="results-card">
          <p>{card.text}</p>
          <button
            type="button"
            class="btn btn-primary"
            data-nav
            data-nav-first
            data-nav-back
            onClick={putAway}
          >
            Got it
          </button>
        </Dialog>
      )}
    </main>
  );
}

export function Results() {
  const p = profile.value;
  const result = lastResult.value;
  useQuietScene();
  if (p && result) return <Report p={p} result={result} />;
  return <Nothing />;
}

function Nothing() {
  useScreenFocus();
  return (
    <main class="screen centred">
      <div class="panel stack narrow">
        <p>There is no crossing to show yet.</p>
        <button
          type="button"
          class="btn btn-primary"
          data-nav
          onClick={() => go({ name: 'homerow' })}
        >
          Home
        </button>
      </div>
    </main>
  );
}
