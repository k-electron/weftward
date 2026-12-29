/** What a crossing brought home. No pass or fail: what changed, and the one thing to do next. */

import { useEffect, useState } from 'preact/hooks';
import { clock } from '../../app/clock.ts';
import type { Profile } from '../../app/profile.ts';
import { type CrossingResult, go, lastResult, profile, updateProfile } from '../../app/store.ts';
import { pickTip } from '../../content/advisor.ts';
import { isleFor } from '../../content/isles.ts';
import { PAGES } from '../../content/pages.ts';
import { type TutorialStep, type TutorialTrigger, tutorialSteps } from '../../content/tutorial.ts';
import { runShare } from '../../core/scorer/measures.ts';
import type { Requirement, RunSummary } from '../../core/types.ts';
import { keyName, roughKey } from '../book/analysis.ts';
import { findings } from '../book/findings.ts';
import { PHASE } from '../book/phase.ts';
import { Dust } from '../components/Dust.tsx';
import { KeyHint } from '../components/KeyHint.tsx';
import { Meter } from '../components/Meter.tsx';
import { MoreBelow } from '../components/MoreBelow.tsx';
import { offeredIsle, setOut, waitsForRest } from '../components/play.ts';
import { Stars } from '../components/Stars.tsx';
import { useCountUp } from '../components/useCountUp.ts';
import { useQuietScene } from '../components/useScene.ts';
import { useScreenFocus } from '../components/useScreenFocus.ts';
import { headline, looseWords, missingWords, nextStarWords, subline } from '../components/words.ts';
import '../styles/screens.css';

/** The first tutorial card that is due after this crossing, if any. */
function dueCard(p: Profile, summary: RunSummary): TutorialStep | null {
  const due: [boolean, TutorialTrigger][] = [
    [summary.mode === 'level', 'first-results'],
    [summary.stars.after > 0, 'first-stars'],
    [summary.gate !== null, 'first-gate'],
    [p.game.crossings >= 2, 'after-crossing2'],
    [summary.carried.length > 0, 'first-loose-end'],
  ];
  for (const [now, trigger] of due) {
    const step = now ? tutorialSteps(trigger, p.game.tips)[0] : undefined;
    if (step) return step;
  }
  return null;
}

/**
 * Bobbin says one thing: a wobbly key after a pass, else the gate if it is shut, else the most
 * useful finding, else a tip.
 */
function advice(p: Profile, summary: RunSummary): { id: string | null; text: string } | null {
  const rough = summary.outcome === 'passed' ? roughKey(p.learner) : null;
  if (rough) {
    const name = rough.key === ' ' ? 'Space' : keyName(rough.key);
    const text = `${name} is still a bit wobbly: right first time ${rough.right} of its last ${rough.of}. It is a good one to practise next.`;
    return { id: null, text };
  }
  const finding = summary.gate ? undefined : findings(p.learner, p.runs, 1)[0];
  if (finding) return { id: null, text: `${finding.title}. ${finding.why}` };
  return pickTip({
    trigger: 'results',
    record: p.learner,
    game: p.game,
    summary,
    now: clock.now(),
    seed: p.game.crossings,
  });
}

function changeWords(summary: RunSummary): string[] {
  const kept = new Set(summary.newlyKept);
  const sentences = [
    ...summary.newlyKept.map((k) => `${keyName(k)} is now Kept. It held up in a later sitting.`),
    ...summary.changes
      .filter((c) => !(c.to === 'solid' && kept.has(c.key)))
      .map((c) => {
        if (c.to === 'solid') return `${keyName(c.key)} is now solid.`;
        if (c.from === 'solid')
          return `${keyName(c.key)} has come loose. It goes into your next lines.`;
        return c.to === 'settling'
          ? `${keyName(c.key)} is settling.`
          : `${keyName(c.key)} is new again.`;
      }),
  ];
  // "space" is lower case in the middle of a sentence, not at the start of one.
  return sentences.map((s) => s.charAt(0).toUpperCase() + s.slice(1));
}

function Knot({ knot }: { knot: Requirement }) {
  const waiting = knot.notEnough ? 'not enough to tell yet' : missingWords(knot);
  const counted = Number.isInteger(knot.have) && Number.isInteger(knot.need) && knot.need > 1;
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
          'Untied'
        ) : counted ? (
          <>
            <Meter have={knot.have} need={knot.need} />
            {Math.min(knot.have, knot.need)}/{knot.need}
          </>
        ) : (
          'Still tied'
        )}
      </span>
    </li>
  );
}

interface Said {
  card: TutorialStep | null;
  tip: ReturnType<typeof advice>;
  /** Whether it has been noted down as said. */
  noted: boolean;
}

/** What was said about a crossing, so coming back from the Pattern Book finds the same page. */
const saidAbout = new WeakMap<CrossingResult, Said>();

function sayAbout(p: Profile, result: CrossingResult): Said {
  const said = saidAbout.get(result) ?? {
    card: dueCard(p, result.summary),
    tip: advice(p, result.summary),
    noted: false,
  };
  saidAbout.set(result, said);
  return said;
}

function Report({ p, result }: { p: Profile; result: CrossingResult }) {
  const { summary } = result;
  const isle = isleFor(summary.level);
  const [said] = useState(() => sayAbout(p, result));
  const { card, tip } = said;
  const [reading, setReading] = useState(false);
  const still = p.settings.reduceMotion;
  const dust = useCountUp(result.dust, still);
  const weave = useCountUp(result.weave, still);
  const best = useCountUp(result.bestLine, still);
  const clean = useCountUp(Math.round(summary.clean * 100), still);
  // With help showing for most letters, a share right first time would mislead.
  const { enough } = runShare(summary.lines, PHASE.stars.judged);

  useEffect(() => {
    if (said.noted) return;
    said.noted = true;
    const ids = [card?.id, tip?.id].filter((id): id is string => Boolean(id));
    if (ids.length)
      updateProfile((now) => ({ ...now, game: { ...now.game, tips: [...now.game.tips, ...ids] } }));
  }, [said, card, tip]);

  const page = PAGES.find((pg) => pg.id === result.page);
  const changes = changeWords(summary);
  const stars = summary.stars.after;
  const { gate } = summary;
  const resting = waitsForRest(p.learner);
  const done = p.learner.phaseDone;
  const onward = !gate && !resting && !done;
  const replay = summary.level !== p.learner.level || done;

  return (
    <main class="results">
      <header class="results-head">
        <p class="eyebrow">
          {isle?.name ?? 'Crossing'} · isle {summary.level}
          {summary.mode === 'practice' ? ' · practice' : ''}
        </p>
        <h1>{headline(summary, isle?.guardian.name ?? 'The guardian')}</h1>
        <p class="results-sub">{subline(summary)}</p>
      </header>

      <div class="results-body scroll">
        {card && (
          <aside class="panel card">
            <h2 class="heading">{card.title}</h2>
            <p>{card.text}</p>
          </aside>
        )}

        <ul class="tally">
          <li>
            <span class="muted">Right first time</span>
            {enough ? (
              <strong>{clean}%</strong>
            ) : (
              <span class="small">Not enough typed without help to tell</span>
            )}
          </li>
          <li>
            <span class="muted">Weave</span>
            <strong>{weave.toLocaleString('en-GB')}</strong>
          </li>
          <li>
            <span class="muted">Best line</span>
            <strong>{best.toLocaleString('en-GB')}</strong>
            {result.newRecord && <em>New best</em>}
          </li>
          <li>
            <span class="muted">Dust</span>
            <strong>
              <Dust amount={dust} label={false} />
            </strong>
            <span class="muted small">
              {result.felled} {result.felled === 1 ? 'moth' : 'moths'} caught
            </span>
          </li>
        </ul>

        <div class="results-grid">
          <section class="panel">
            <h2 class="heading">Knots</h2>
            <ul class="knots">
              {summary.requirements.map((k) => (
                <Knot key={k.id} knot={k} />
              ))}
            </ul>
          </section>

          <section class="panel stars-panel">
            <h2 class="heading">Stars here</h2>
            <p class="big-stars">
              <Stars count={stars} text />
            </p>
            {stars > summary.stars.before && (
              <p class="won-star">
                You won {stars - summary.stars.before === 1 ? 'a star' : 'new stars'}.
              </p>
            )}
            <p class="muted">{nextStarWords(stars, PHASE.stars)}</p>
            {gate && (
              <p class="gate">
                Isle {gate.level} opens at {gate.need} stars. You have {gate.have}. Replay any isle
                to win more.
              </p>
            )}
          </section>

          {(changes.length > 0 || summary.carried.length > 0 || summary.tiedOff.length > 0) && (
            <section class="panel">
              <h2 class="heading">What changed</h2>
              <ul class="plain">
                {changes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
                {summary.tiedOff.map((e) => (
                  <li key={`tied-${e.kind}-${e.id}`}>Tied off: {looseWords(e)}.</li>
                ))}
                {summary.carried.map((e) => (
                  <li key={`carried-${e.kind}-${e.id}`}>
                    Comes with you: {looseWords(e)}, by isle {e.dueLevel}.
                  </li>
                ))}
              </ul>
            </section>
          )}

          {tip && (
            <section class="panel bobbin">
              <h2 class="heading">Bobbin says</h2>
              <p>{tip.text}</p>
            </section>
          )}

          {page && (
            <section class="panel found-page">
              <h2 class="heading">A page turned up</h2>
              <p class="page-title">{page.title}</p>
              {reading && <p class="page-text">{page.text}</p>}
              <button
                type="button"
                class="btn btn-small"
                data-nav
                aria-expanded={reading}
                onClick={() => setReading(!reading)}
              >
                {reading ? 'Fold it away' : 'Read it'}
              </button>
              <p class="muted small">Kept in the Almanac.</p>
            </section>
          )}
        </div>
      </div>
      <MoreBelow />

      <nav class="results-actions" aria-label="Where next">
        {onward && (
          <button
            type="button"
            class="btn btn-primary"
            data-nav
            data-nav-first
            onClick={() => setOut(p.learner, offeredIsle(p.learner))}
          >
            Next crossing
          </button>
        )}
        <button
          type="button"
          class={onward ? 'btn' : 'btn btn-primary'}
          data-nav
          data-nav-back
          {...(onward ? {} : { 'data-nav-first': true })}
          onClick={() => go({ name: 'homerow' })}
        >
          {gate ? 'Choose an isle' : 'Homerow'}
        </button>
        {replay && (
          <button
            type="button"
            class="btn"
            data-nav
            onClick={() => setOut(p.learner, summary.level)}
          >
            Replay {isle?.name}
          </button>
        )}
        <button type="button" class="btn" data-nav onClick={() => go({ name: 'market' })}>
          Market
        </button>
        <button type="button" class="btn" data-nav onClick={() => go({ name: 'book' })}>
          Pattern Book
        </button>
      </nav>
      {resting && (
        <p class="results-note">
          {isleFor(p.learner.level)?.name} only comes out after a rest. Come back later today or
          tomorrow.
        </p>
      )}
      <KeyHint />
    </main>
  );
}

export function Results() {
  const p = profile.value;
  const result = lastResult.value;
  useQuietScene();
  useScreenFocus(undefined, true);
  if (p && result) return <Report p={p} result={result} />;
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
          Homerow
        </button>
      </div>
    </main>
  );
}
