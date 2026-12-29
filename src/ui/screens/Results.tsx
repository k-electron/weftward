/**
 * What was learned on a crossing, in order: the news, the nine keys filling, one line of what got
 * better, one piece of advice and the way on. Anything else that happened gets one line, and the
 * rest, the score among it, is behind "More". Nothing pops up over the result.
 */

import { useEffect, useState } from 'preact/hooks';
import { clock } from '../../app/clock.ts';
import type { Profile } from '../../app/profile.ts';
import { shareLastTime } from '../../app/runlog.ts';
import { audio, type CrossingResult, go, lastResult, profile } from '../../app/store.ts';
import { pickTip } from '../../content/advisor.ts';
import { isleFor } from '../../content/isles.ts';
import { PAGES } from '../../content/pages.ts';
import { bookOpen, shows, starsTold } from '../../content/shows.ts';
import { type TutorialStep, type TutorialTrigger, tutorialSteps } from '../../content/tutorial.ts';
import type { RunSummary, StarGate } from '../../core/types.ts';
import { PHASE } from '../book/phase.ts';
import { crossingWords, waitingWords } from '../book/story.ts';
import { checkAhead, checkWords, visitAhead, visitWords } from '../components/check.ts';
import { Dialog } from '../components/Dialog.tsx';
import { KeyHint } from '../components/KeyHint.tsx';
import { KEY_STRETCH, KeyRow, Legend } from '../components/KeyRow.tsx';
import { askedKeys, spools } from '../components/keyrow.ts';
import { asks } from '../components/knotwords.ts';
import { MoreBelow } from '../components/MoreBelow.tsx';
import { type Buy, newlyAffordable } from '../components/nextBuy.ts';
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
  /** A new idea on this screen, explained in place. */
  lesson: TutorialStep | null;
  tip: { id: string; text: string } | null;
  /** The news for the headline. */
  news: string;
  /** The one line of what got better. */
  better: string;
  next: string;
  /** A thing dust can now buy for the first time. */
  buy: Buy | null;
  /** What had been explained on arriving, so the legend stays the same. */
  told: readonly string[];
  /** The keys have filled once: coming back finds them full. */
  seen: boolean;
}

/** What was said about a crossing, so coming back to it finds the same page. */
const saidAbout = new WeakMap<CrossingResult, Said>();

function sayAbout(p: Profile, result: CrossingResult): Said {
  const { summary } = result;
  // A guardian beaten in practice is a pass, to the words about what comes next too. The end of
  // the phase is more than a pass, and stays what it is.
  const told: RunSummary =
    result.guardianLeft && summary.outcome !== 'phase done'
      ? { ...summary, outcome: 'passed' }
      : summary;
  const made = (): Said => {
    const words = crossingWords(p.learner, result.before, summary, told, p.runs);
    const { praised } = words;
    return {
      lesson: dueCard(p, summary, result.taught),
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
      news: words.news,
      better: words.better,
      next: words.next,
      buy: shows(PHASE, p.learner).market ? newlyAffordable(p.game, p.learner, 'results') : null,
      told: p.game.tips,
      seen: false,
    };
  };
  const said = saidAbout.get(result) ?? made();
  saidAbout.set(result, said);
  return said;
}

interface NewsProps {
  summary: RunSummary;
  /** Stars may be spoken of. */
  stars: boolean;
  gate: StarGate | null;
  page: boolean;
  buy: Buy | null;
  /** Dust has been explained. */
  dust: boolean;
}

/** What else happened, if anything did, in one line. */
function Happened({ summary, stars, gate, page, buy, dust }: NewsProps) {
  const won = stars ? summary.stars.after - summary.stars.before : 0;
  // A shut gate is always said. One ahead only when a star was just won towards it.
  const shut = summary.gate ?? (won > 0 ? gate : null);
  if (won <= 0 && !shut && !page && !buy) return null;
  return (
    <p class="results-happened">
      {won > 0 && (
        <span class="results-stars">
          <Stars count={summary.stars.after} /> {won === 1 ? 'A star' : `${won} stars`} won.
        </span>
      )}{' '}
      {shut && `Isle ${shut.level} opens at ${shut.need} stars. You have ${shut.have}.`}{' '}
      {page && 'New story page in More.'}{' '}
      {buy &&
        (dust
          ? `Dust enough for ${buy.name}.`
          : `Moths leave dust: enough for ${buy.name}, at the Market.`)}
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
  const isle = isleFor(summary.isle);
  const open = shows(PHASE, p.learner);
  const stars = starsTold(PHASE, p.learner, p.game);
  const page = open.story ? PAGES.find((pg) => pg.id === result.page) : undefined;
  const check = checkAhead(p.learner);
  const waiting = check && !check.open ? waitingWords(p.learner) : null;
  const changes = [
    ...changeWords(summary, p.learner),
    ...(retiedWords(result.retied) ? [retiedWords(result.retied)] : []),
    ...(waiting ? [waiting] : []),
  ];
  return (
    <Dialog title="More about this crossing" class="more">
      <div class="more-body scroll">
        {result.guardianLeft && isle && (
          <section>
            <h3>{isle.name}</h3>
            <p>{isle.mended}</p>
          </section>
        )}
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
          <h3>Score and moths</h3>
          <ul class="plain">
            <li>This crossing wove {number(result.weave)}. Weave is your score.</li>
            <li>
              Letters right first time with no help caught {result.felled}{' '}
              {result.felled === 1 ? 'moth' : 'moths'}.
              {open.market && ` They left ${number(result.dust)} dust, to spend at the Market.`}
            </li>
            {stars && summary.isle === summary.level && (
              <li>
                <Stars count={summary.stars.after} />{' '}
                {nextStarWords(summary.stars.after, PHASE.stars)}
              </li>
            )}
          </ul>
        </section>
        {page && (
          <section>
            <h3>{page.title}</h3>
            <p>{page.text}</p>
            <p class="muted small">It is kept in the rule book.</p>
          </section>
        )}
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
  const [first] = useState(() => !said.seen);
  const { lesson } = said;
  // Nothing of the stars until their card, which may be on this very page.
  const stars = starsTold(PHASE, p.learner, p.game) || lesson?.trigger === 'first-stars';
  // Stars go by `level`, so where that is not the isle shown they are left unsaid.
  const starsHere = stars && summary.isle === summary.level;
  const [more, setMore] = useState(false);
  useScreenFocus();
  useEffect(() => {
    said.seen = true;
    const ids = [...(lesson ? [lesson.id] : []), ...(said.buy?.ids ?? [])];
    for (const id of ids) if (!profile.value?.game.tips.includes(id)) noteSeen(id);
  }, [said]);

  const guardian = isle?.guardian.name ?? 'The guardian';
  const title = headline(
    summary,
    {
      here: isle?.name ?? 'the isle',
      next: isleFor(summary.nextLevel)?.name ?? 'the next isle',
    },
    result.guardianLeft,
    said.news,
  );
  const under = subline(summary, guardian, result.guardianLeft);
  // What this run alone can measure is set against the last crossing here.
  const last = p.runs
    .slice(0, -1)
    .findLast((run) => run.level === summary.level && run.mode === 'level');
  const list = asks(summary.requirements, {
    requirements: result.asked,
    last: last && { clean: shareLastTime(last), wpm: last.wpm },
  });
  const stretch = open.total && !p.learner.phaseDone;
  const at = { level: summary.level, asked: askedKeys(summary.requirements) };
  const ahead = gateAhead(p.learner);
  const check = checkAhead(p.learner);
  const page = open.story ? PAGES.find((pg) => pg.id === result.page) : undefined;
  const { gate } = summary;
  const visit = visitAhead(p.learner);
  // Nothing more today gets anywhere: the check is resting, or only another visit is owed.
  const resting = waitsForRest(p.learner) || visit?.open === false;
  const done = p.learner.phaseDone;
  const onward = !gate && !resting && !done;
  const nine = spools(p.learner.keys, at);
  // One piece of advice. While something waits for a rest, that is the thing to know.
  const waiting = check && !check.open ? check : null;
  const advice = waiting ? checkWords(waiting) : visit ? visitWords(visit) : said.next;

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
            <KeyRow
              size="large"
              spools={nine}
              {...(first ? { from: spools(result.before, at) } : {})}
              totals={stretch}
            />
            <Legend spools={nine} told={said.told} />
            {stretch && <p class="keyrow-stretch">{KEY_STRETCH}</p>}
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

          {said.better && <p class="results-better">{said.better}</p>}
          <p class="results-next">{advice}</p>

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

          <Happened
            summary={summary}
            stars={starsHere}
            gate={ahead && gateShows(p.learner, ahead) ? ahead : null}
            page={!!page}
            buy={said.buy}
            dust={said.told.includes('tut-dust')}
          />
          {lesson && (
            <aside class="results-new" aria-label={lesson.title}>
              <strong>{lesson.title}.</strong> {lesson.text}
            </aside>
          )}

          <nav class="results-actions" aria-label="More and where next">
            <button
              type="button"
              class="btn btn-small"
              data-nav
              onClick={() => {
                audio.value?.ui('choose');
                if (said.tip && !p.game.tips.includes(said.tip.id)) noteSeen(said.tip.id);
                setMore(true);
              }}
            >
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
          </nav>
        </article>
      </div>
      <MoreBelow />
      <KeyHint />

      {more && <More p={p} result={result} tip={said.tip} onClose={() => setMore(false)} />}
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
