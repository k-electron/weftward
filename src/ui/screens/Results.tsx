/**
 * What a crossing brought home, in order: the news, the nine keys filling, what to work on and the
 * way on. Then Weave, dust and any story page. The rest is behind "More".
 */

import { useState } from 'preact/hooks';
import { clock } from '../../app/clock.ts';
import type { Profile } from '../../app/profile.ts';
import { audio, type CrossingResult, go, lastResult, profile } from '../../app/store.ts';
import { pickTip } from '../../content/advisor.ts';
import { isleFor } from '../../content/isles.ts';
import { PAGES } from '../../content/pages.ts';
import { bookOpen, bookShown, shows, starsTold } from '../../content/shows.ts';
import { type TutorialStep, type TutorialTrigger, tutorialSteps } from '../../content/tutorial.ts';
import { runShare } from '../../core/scorer/measures.ts';
import type { RunSummary, StarGate } from '../../core/types.ts';
import { PHASE } from '../book/phase.ts';
import { better, nextUp, waitingWords } from '../book/story.ts';
import { checkAhead, checkWords, visitAhead, visitWords } from '../components/check.ts';
import { Dialog } from '../components/Dialog.tsx';
import { DustLine } from '../components/DustLine.tsx';
import { KeyHint } from '../components/KeyHint.tsx';
import { KEY_STRETCH, KeyRow, Legend } from '../components/KeyRow.tsx';
import { askedKeys, type Rise, rises, riseWords, spools } from '../components/keyrow.ts';
import { asks } from '../components/knotwords.ts';
import { MoreBelow } from '../components/MoreBelow.tsx';
import {
  gateAhead,
  gateShows,
  noteSeen,
  offeredIsle,
  setOut,
  waitsForRest,
} from '../components/play.ts';
import { Stars } from '../components/Stars.tsx';
import { Tonight } from '../components/Tonight.tsx';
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
  subline,
} from '../components/words.ts';
import '../styles/screens.css';

const number = (n: number): string => n.toLocaleString('en-GB');

/** The first tutorial card that is due after this crossing, if any. */
function dueCard(p: Profile, summary: RunSummary, taught: boolean): TutorialStep | null {
  // One new idea a crossing. The first of all has Weave on the way and the knots here.
  const full = taught && p.game.crossings > 1;
  const due: [boolean, TutorialTrigger][] = [
    [summary.mode === 'level', 'first-results'],
    [shows(PHASE, p.learner).stars, 'first-stars'],
    [summary.gate !== null, 'first-gate'],
    [bookOpen(PHASE, p.game.crossings), 'first-book'],
    [summary.carried.length > 0, 'first-loose-end'],
  ];
  for (const [now, trigger] of due) {
    // The Pattern Book shows what is weak, and a quick learner meets something new every crossing.
    if (full && trigger !== 'first-book') continue;
    const step = now ? tutorialSteps(PHASE, trigger, p.game.tips)[0] : undefined;
    if (step) return step;
  }
  return null;
}

interface Said {
  /** Null once put away. */
  card: TutorialStep | null;
  tip: { id: string; text: string } | null;
  better: ReturnType<typeof better>;
  rises: Rise[];
  next: string;
  /** What had been explained on arriving, so the legend stays the same. */
  told: readonly string[];
}

/** What was said about a crossing, so coming back from the Pattern Book finds the same page. */
const saidAbout = new WeakMap<CrossingResult, Said>();

function sayAbout(p: Profile, result: CrossingResult): Said {
  const { summary } = result;
  // A guardian beaten in practice is a pass, to the words about what comes next too. The end of
  // the phase is more than a pass, and stays what it is.
  const told: RunSummary =
    result.guardianLeft && summary.outcome !== 'phase done'
      ? { ...summary, outcome: 'passed' }
      : summary;
  const made = () => {
    const risen = rises(result.before, p.learner.keys);
    // The crossing just ended is already the newest in the record.
    const news = better(
      summary,
      p.runs.slice(0, -1),
      risen.map((r) => r.key),
    );
    // Whatever is praised here is not faulted further down.
    const praised = [...news.keys, ...risen.map((r) => r.key)];
    return {
      card: dueCard(p, summary, result.taught),
      tip: pickTip({
        trigger: 'results',
        record: p.learner,
        game: p.game,
        summary: told,
        quiet: !shows(PHASE, p.learner).advisor,
        praised,
        now: clock.now(),
        seed: p.game.crossings,
      }),
      better: news,
      rises: risen,
      next: nextUp(p.learner, told, p.runs, praised),
      told: p.game.tips,
    };
  };
  const said = saidAbout.get(result) ?? made();
  saidAbout.set(result, said);
  return said;
}

/** The stars: shown when one was won, or when a gate ahead is worth speaking of. */
function StarLine({ summary, ahead }: { summary: RunSummary; ahead: StarGate | null }) {
  const won = summary.stars.after - summary.stars.before;
  const gate = summary.gate ?? ahead;
  if (won <= 0 && !gate) return null;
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

interface MoreProps {
  p: Profile;
  result: CrossingResult;
  tip: Said['tip'];
  onClose: () => void;
}

function More({ p, result, tip, onClose }: MoreProps) {
  const { summary } = result;
  const open = shows(PHASE, p.learner);
  const stars = starsTold(PHASE, p.learner, p.game);
  // With help showing for most letters, a share right first time would mislead.
  const { enough } = runShare(summary.lines, PHASE.stars.judged);
  const changes = changeWords(summary);
  return (
    <Dialog title="More about this crossing" class="more">
      <div class="more-body scroll">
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
          <h3>{stars ? 'Moths, lines and stars' : 'Moths and lines'}</h3>
          <ul class="plain">
            {enough && (
              <li>
                Right first time: {Math.round(summary.clean * 100)}% of the letters and spaces typed
                without help.
              </li>
            )}
            <li>
              {result.felled} {result.felled === 1 ? 'moth' : 'moths'} caught.
              {open.market && ' They left the dust.'}
            </li>
            <li>
              Your best line wove {number(result.bestLine)}
              {result.newRecord ? ', the most you have ever woven in one line.' : '.'}
            </li>
            {stars && summary.isle === summary.level && (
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
  const [said] = useState(() => sayAbout(p, result));
  const [card, setCard] = useState(said.card);
  // Nothing of the stars until their card, which may come in over this very page.
  const stars = starsTold(PHASE, p.learner, p.game) || card?.trigger === 'first-stars';
  // Stars go by `level`, so where that is not the isle shown they are left unsaid.
  const starsHere = stars && summary.isle === summary.level;
  const [more, setMore] = useState(false);
  const [reading, setReading] = useState(false);
  const weave = useCountUp(result.weave, p.settings.reduceMotion);
  const { start, warning } = useCheckGuard(p.learner);
  // The way on takes the focus again once the card is put away.
  useScreenFocus(card === null, true);

  const guardian = isle?.guardian.name ?? 'The guardian';
  const title = headline(summary, guardian, result.guardianLeft, said.better.text);
  // Only real news goes under the headline, not what was merely practised.
  const news = said.better.improved ? said.better.text : '';
  const under = subline(summary, guardian, result.guardianLeft, news, isle?.mended);
  // What this run alone can measure is set against the last crossing here.
  const last = p.runs
    .slice(0, -1)
    .findLast((run) => run.level === summary.level && run.mode === 'level');
  const list = asks(summary.requirements, { requirements: result.asked, last });
  const { total } = shows(PHASE, p.learner);
  const stretch = total && !p.learner.phaseDone;
  const at = { level: summary.level, asked: askedKeys(summary.requirements) };
  const ahead = gateAhead(p.learner);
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
  const nine = spools(p.learner.keys, at);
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

          <section class="results-keys" aria-label="Your keys">
            <KeyRow size="large" spools={nine} from={spools(result.before, at)} totals={stretch} />
            {said.rises.length > 0 && (
              <p class="results-rises">
                {said.rises.map((r) => (
                  <span key={r.key}>{riseWords(r)} </span>
                ))}
              </p>
            )}
            <Legend spools={nine} told={said.told} />
            {stretch && <p class="keyrow-stretch">{KEY_STRETCH}</p>}
            {retied && <p class="results-retied">{retied}</p>}
            {list.length > 0 && (
              <ul class="asks">
                {list.map((a) => (
                  <li key={a.ids.join()} class={a.met ? 'met' : ''}>
                    {a.text}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p class="results-next">{next}</p>
          {waiting && <p class="results-note">{checkWords(waiting)}</p>}
          {visit && <p class="results-note">{visitWords(visit)}</p>}

          {!resting && !done && <Tonight p={p} />}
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

          <div class="tally">
            <p>
              Weave <strong>{number(weave)}</strong>
            </p>
            {open.market && <DustLine earned={result.dust} game={p.game} learner={p.learner} />}
          </div>

          {starsHere && (
            <StarLine
              summary={summary}
              ahead={ahead && gateShows(p.learner, ahead) ? ahead : null}
            />
          )}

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
            {replay && stars && !resting && (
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
            {bookShown(PHASE, p.game) && (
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
          <p class="muted small">It is kept in the rule book.</p>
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
          {card.trigger === 'first-book' ? (
            <div class="row">
              <button
                type="button"
                class="btn btn-primary"
                data-nav
                data-nav-first
                onClick={() => {
                  putAway();
                  go({ name: 'book' });
                }}
              >
                Open it
              </button>
              <button type="button" class="btn" data-nav data-nav-back onClick={putAway}>
                Not now
              </button>
            </div>
          ) : (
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
          )}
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
