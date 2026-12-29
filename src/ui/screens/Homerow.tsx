/** The hub and the map: ten isles in a row, the one you're headed for, and the way out. */
import { useEffect, useState } from 'preact/hooks';
import { clock } from '../../app/clock.ts';
import type { Profile, RunLog } from '../../app/profile.ts';
import { audio, go, profile, stage, updateProfile } from '../../app/store.ts';
import { pickTip } from '../../content/advisor.ts';
import { homeIsles, ISLES, type Isle, isleFor } from '../../content/isles.ts';
import { shows } from '../../content/shows.ts';
import { startRun } from '../../core/index.ts';
import type { LearnerRecord, Requirement, StarGate } from '../../core/types.ts';
import { CHART } from '../../render/chart.ts';
import { phaseProgress } from '../book/analysis.ts';
import { type Finding, findings } from '../book/findings.ts';
import { PHASE } from '../book/phase.ts';
import { waitingWords } from '../book/story.ts';
import { atCheck, checkAhead, checkWords, visitAhead, visitWords } from '../components/check.ts';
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
import { Portrait } from '../components/Portrait.tsx';
import { gateFor, isShut, offeredIsle, waitsForRest } from '../components/play.ts';
import { Stars } from '../components/Stars.tsx';
import { useCheckGuard } from '../components/useCheckGuard.tsx';
import { useHomeScene } from '../components/useScene.ts';
import { useScreenFocus } from '../components/useScreenFocus.ts';
import '../styles/screens.css';

type State = 'home' | 'current' | 'adrift';

const STATE_WORD: Record<State, string> = {
  home: 'Home',
  current: 'You are here',
  adrift: 'Adrift',
};

const stateOf = (record: LearnerRecord, level: number): State =>
  homeIsles(record).includes(level) ? 'home' : level === record.level ? 'current' : 'adrift';

const starsOn = (record: LearnerRecord, level: number): number => record.stars[level] ?? 0;

/** The next star gate still ahead. One already reached and open is not ahead any more. */
function nextGate(record: LearnerRecord): StarGate | null {
  let have = 0;
  for (const [at, { needsStars: need }] of PHASE.levels.entries()) {
    const level = at + 1;
    const open = level <= record.level && have >= need;
    if (need > 0 && !open && !record.passed.includes(level)) return { level, need, have };
    have += starsOn(record, level);
  }
  return null;
}

/** An isle not reached yet. One travelled on from is adrift, but can be practised. */
const unreached = (record: LearnerRecord, level: number): boolean =>
  stateOf(record, level) === 'adrift' && level > record.level;

/** What is left of this isle's knots and what has just been done, each with how far it has got. */
function knotsHere(p: Profile, isle: number): Requirement[] {
  const run = startRun(PHASE, { record: p.learner, now: clock.now(), seed: 1 });
  const knots = run.requirements();
  return openKnots(knots, oldKnots(p.runs, isle, knots));
}

function progressWords(record: LearnerRecord) {
  const at = phaseProgress(record);
  return { ...at, part: Math.floor((100 * at.practice) / at.practiceNeed) };
}

function knotWords(knot: Requirement): string {
  // Practice still owed says which keys, not how far.
  const more = knot.met ? '' : knot.kind === 'total' ? knotShort(knot) : knotCount(knot);
  return more ? `${knot.label}: ${more}` : knot.label;
}

/** An isle still ahead says one thing: what opens it. */
function LockedCard({ isle, stars }: { isle: Isle; stars: boolean }) {
  const before = isleFor(isle.level - 1);
  const needs = PHASE.levels[isle.level - 1]?.needsStars ?? 0;
  return (
    <section class="panel isle-card isle-locked" aria-live="polite">
      <p class="eyebrow">
        Isle {isle.level} of {ISLES.length} · Not open yet
      </p>
      <h2>{isle.name}</h2>
      <p>
        It opens when you mend {before?.name}, isle {isle.level - 1}.
      </p>
      {stars && needs > 0 && <p>It also needs {needs} stars.</p>}
    </section>
  );
}

function IsleCard({ p, isle }: { p: Profile; isle: Isle }) {
  const record = p.learner;
  const open = shows(PHASE, record);
  if (unreached(record, isle.level)) return <LockedCard isle={isle} stars={open.stars} />;
  const state = stateOf(record, isle.level);
  const current = state === 'current';
  const knots = current ? knotsHere(p, isle.level) : [];
  const left = knots.filter((k) => !k.met);
  /** The last isle once its check is passed: what it asked on arrival is no longer the task. */
  const owing = isle.level === ISLES.length && record.checkPassed && !record.phaseDone;
  return (
    <section class="panel isle-card" aria-live="polite">
      <p class="eyebrow">
        Isle {isle.level} of {ISLES.length} · {STATE_WORD[state]}
      </p>
      <h2>{isle.name}</h2>
      <p>
        {owing
          ? `Its check is passed.${visitAhead(record) ? '' : ' Now every key gets its practice.'}`
          : isle.skill}
      </p>
      <div class="guardian">
        <Portrait level={isle.level} rank={isle.guardian.rank} met left={state === 'home'} />
        <p>
          <strong>{isle.guardian.name}</strong>
          <span class="muted">{state === 'home' ? 'has gone home' : isle.guardian.title}</span>
        </p>
        {open.stars && <Stars count={starsOn(record, isle.level)} />}
      </div>
      {current && left.length === 0 && !owing && (
        <p class="knots-left">No knot is left to untie. Finish a crossing to mend this isle.</p>
      )}
      {left.length > 0 && (
        <div class="knots-left">
          <h3>
            {left.length} {left.length === 1 ? 'knot' : 'knots'} to untie
          </h3>
          <ul>
            {left.slice(0, 3).map((k) => (
              <li key={k.id}>{knotWords(k)}</li>
            ))}
            {left.length > 3 && <li class="muted">and {left.length - 3} more</li>}
            {knots
              .filter((k) => k.met)
              .map((k) => (
                <li key={k.id} class="done">
                  ✓ {k.label}
                </li>
              ))}
          </ul>
          {asksSolid(left) && <p class="muted small">{SOLID_RULE}</p>}
        </div>
      )}
    </section>
  );
}

/** Where the road ends for now: that it is finished, and what is still worth doing. */
function PhaseDone({ useful }: { useful: Finding | undefined }) {
  return (
    <section class="panel phase-done" aria-labelledby="phase-done-title">
      <h2 id="phase-done-title">Phase 1 is done</h2>
      <p>Nothing else is needed. The other rows are not in Weftward yet.</p>
      <p>
        {useful ? (
          <>
            To keep your hand in, the Pattern Book suggests: <strong>{useful.title}</strong>, at{' '}
            {isleFor(useful.level)?.name}.
          </>
        ) : (
          'To keep your hand in, practise on any isle you like.'
        )}
      </p>
    </section>
  );
}

/** What has been typed this visit and today, which for most people are the same thing. */
function todayWords(runs: readonly RunLog[], sitting: number, now: number): string | null {
  const day = new Date(now).toDateString();
  const today = runs.filter((r) => r.sitting === sitting || new Date(r.at).toDateString() === day);
  if (!today.length) return null;
  const right = today
    .flatMap((r) => Object.values(r.keys))
    .reduce((sum, [clean]) => sum + clean, 0);
  const crossings = `${today.length} ${today.length === 1 ? 'crossing' : 'crossings'}`;
  return `Today: ${crossings} and ${right.toLocaleString('en-GB')} letters right first time.`;
}

/** What is next waits for a rest, so the thing to do is stop: a goodbye, and when to come back. */
function Goodbye({ p, when }: { p: Profile; when: string }) {
  const today = todayWords(p.runs, p.learner.sitting, clock.now());
  // Once the check is passed no key has anything left to show it.
  const keys = p.learner.checkPassed ? null : waitingWords(p.learner);
  const lit = phaseProgress(p.learner).kept;
  return (
    <section class="panel goodbye" aria-labelledby="goodbye-title">
      <h2 id="goodbye-title">Good work today</h2>
      {today && <p>{today}</p>}
      {lit > 0 && (
        <p>{lit} of 9 town lanterns are lit, one for each key that held up after a rest.</p>
      )}
      {keys && <p>{keys}</p>}
      <p class="goodbye-when">{when}</p>
    </section>
  );
}

export function Homerow() {
  const p = profile.value;
  const [useful] = useState(() =>
    p?.learner.phaseDone ? findings(p.learner, p.runs, 1)[0] : undefined,
  );
  // Until an isle is picked it is the one on offer, which changes when the check opens.
  const [picked, setPicked] = useState<number | null>(useful?.level ?? null);
  const chosen = picked ?? (p ? offeredIsle(p.learner) : 1);
  /** The isle on the card: the chosen one, or one still ahead that was asked about. */
  const [asked, setShown] = useState<number | null>(null);
  const shown = asked ?? chosen;
  const [, redraw] = useState(0);
  // Said once: the crossing that was under way when the game was closed.
  const [cutShort] = useState(() => p?.midCrossing === true);
  useEffect(() => {
    if (cutShort) updateProfile((now) => ({ ...now, midCrossing: false }));
  }, [cutShort]);
  const [said, setSaid] = useState('');
  const [seen, setSeen] = useState<number | null>(null);
  // Round the check the notices do the talking: Bobbin's "no help today" may not be true.
  const [tip] = useState(() =>
    p && !atCheck(p.learner) && !p.learner.checkPassed
      ? pickTip({
          trigger: 'before',
          record: p.learner,
          game: p.game,
          quiet: !shows(PHASE, p.learner).advisor,
          now: clock.now(),
          seed: p.game.crossings + p.game.tips.length,
        })
      : null,
  );
  const { start, warning } = useCheckGuard(p?.learner);
  useHomeScene();
  useScreenFocus();

  // A page left open while the check or the next visit waits has to show it when that opens.
  const check = p ? checkAhead(p.learner) : null;
  const visit = p ? visitAhead(p.learner) : null;
  const next = check ?? visit;
  const opensAt = next && !next.open ? next.opensAt : null;
  useEffect(() => {
    if (opensAt === null) return;
    const timer = setTimeout(() => redraw((n) => n + 1), opensAt - clock.now() + 1000);
    return () => clearTimeout(timer);
  }, [opensAt]);

  useEffect(() => {
    if (tip)
      updateProfile((now) => ({ ...now, game: { ...now.game, tips: [...now.game.tips, tip.id] } }));
  }, [tip]);
  // The canvas rings the isle being looked at, else the one on the card.
  const ringed = seen ?? shown;
  useEffect(() => {
    stage.value?.focusIsle(ringed);
    return () => stage.value?.focusIsle(null);
  }, [ringed, stage.value]);

  if (!p) return null;
  const record = p.learner;
  const isle = isleFor(chosen) ?? (ISLES[0] as Isle);
  const open = shows(PHASE, record);
  const gate = gateFor(record);
  const resting = waitsForRest(record);
  /** What is next still wants a rest: stopping is the main choice, practice the other. */
  const waiting = opensAt !== null;
  const nextWords = check ? checkWords(check) : visit ? visitWords(visit) : null;
  const ahead = nextGate(record);
  const progress = progressWords(record);
  const total = ISLES.reduce((n, i) => n + starsOn(record, i.level), 0);
  const playsOn =
    chosen === record.level && !gate && !resting && !record.checkPassed && !record.phaseDone;
  const goLabel = playsOn
    ? `Set out to ${isle.name}`
    : gate
      ? `Win stars at ${isle.name}`
      : `Practise at ${isle.name}`;

  const pick = (level: number) => {
    const target = isleFor(level);
    if (!target) return;
    setShown(level);
    const shut = isShut(record, level);
    if (unreached(record, level) || shut) {
      audio.value?.ui('deny');
      setSaid(shut ? `${target.name} is not open just yet.` : '');
      return;
    }
    audio.value?.ui('choose');
    setSaid('');
    setPicked(level);
    // A frame later, when the button says where it goes.
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(waiting ? '.go-on' : '.go')?.focus(),
    );
  };

  const looked = isleFor(seen ?? shown) ?? isle;
  const lookedWord = unreached(record, looked.level)
    ? 'not open yet'
    : STATE_WORD[stateOf(record, looked.level)].toLowerCase();

  return (
    <main class="homerow">
      <div class="hr-side">
        <header class="hr-head">
          <h1>
            Homerow <small>your home isle</small>
          </h1>
          {open.market && <Dust amount={p.game.dust} />}
        </header>

        {cutShort && (
          <p class="notice-line">
            Your last crossing was cut short. Your practice {open.market && 'and dust '}
            {open.market ? 'were' : 'was'} kept
            {/* Under a goodbye nothing starts again yet: the panel below says when. */}
            {waiting ? '.' : ', but that crossing starts again.'}
          </p>
        )}

        {waiting && nextWords ? (
          <Goodbye p={p} when={nextWords} />
        ) : (
          <IsleCard p={p} isle={isleFor(shown) ?? isle} />
        )}

        {nextWords && !waiting && <p class="notice-line">{nextWords}</p>}
        {record.phaseDone && <PhaseDone useful={useful} />}
        {record.checkPassed && !record.phaseDone && !visit && (
          <p class="notice-line">
            You passed the check. A little more practice on each key finishes the phase.
          </p>
        )}

        <button
          type="button"
          class="btn btn-primary go"
          data-nav
          data-nav-first
          onClick={() => (waiting ? go({ name: 'title' }) : start(chosen))}
        >
          {waiting ? 'Goodbye for now' : goLabel}
        </button>
        {waiting && (
          <button type="button" class="btn btn-small go-on" data-nav onClick={() => start(chosen)}>
            {goLabel} ({check ? 'moves the check' : 'moves your finish later'})
          </button>
        )}

        <section class={`panel route ${gate ? 'route-gated' : ''}`} aria-label="The ten isles">
          {open.stars && (
            <p class="route-stars">
              <Stars count={1} of={1} />
              {ahead
                ? `Isle ${ahead.level} opens at ${ahead.need} stars. You have ${ahead.have}.`
                : `${total} of ${ISLES.length * 3} stars won.`}
            </p>
          )}
          {gate && <p class="route-gate">Pick any mended isle to win more. We suggest one.</p>}
          <ol class="isles">
            {ISLES.map((i) => {
              const state = stateOf(record, i.level);
              const stars = starsOn(record, i.level);
              return (
                <li key={i.level} class={`isle-${state}`}>
                  <button
                    type="button"
                    data-nav
                    aria-pressed={chosen === i.level}
                    aria-label={`Isle ${i.level}, ${i.name}. ${STATE_WORD[state]}.${
                      open.stars ? ` ${stars} of 3 stars.` : ''
                    }`}
                    onClick={() => pick(i.level)}
                    onFocus={() => setSeen(i.level)}
                    onBlur={() => setSeen(null)}
                    onPointerEnter={() => setSeen(i.level)}
                    onPointerLeave={() => setSeen(null)}
                  >
                    <span class="isle-node">
                      <span>{i.level}</span>
                    </span>
                    {open.stars && <Stars count={stars} />}
                  </button>
                </li>
              );
            })}
          </ol>
          <p class="route-said" role="status">
            {said || `${looked.name}: ${lookedWord}`}
          </p>
          {open.total && (
            <>
              <p class="route-progress">
                <span>
                  {progress.solid} of 9 keys solid
                  {progress.kept > 0 && `, ${progress.kept} kept`}
                </span>
                <span class="route-practice">
                  Practice {progress.part}%
                  <Meter have={progress.practice} need={progress.practiceNeed} />
                </span>
              </p>
              <p class="muted small">
                Practice is every key's clean presses, out of the {PHASE.total.presses} each needs
                to finish the last isle.
              </p>
            </>
          )}
        </section>

        <nav class="hr-menu" aria-label="Homerow">
          {open.market && (
            <button type="button" class="btn" data-nav onClick={() => go({ name: 'market' })}>
              Market
            </button>
          )}
          {open.book && (
            <button type="button" class="btn" data-nav onClick={() => go({ name: 'book' })}>
              Pattern Book
            </button>
          )}
          <button type="button" class="btn" data-nav onClick={() => go({ name: 'almanac' })}>
            Almanac: rule book
          </button>
          <button type="button" class="btn" data-nav onClick={() => go({ name: 'settings' })}>
            Settings
          </button>
        </nav>

        {tip && (
          <p class="bobbin-line">
            <strong>Bobbin, your brass bird:</strong> {tip.text}
          </p>
        )}
      </div>
      {/* The isles drawn on the canvas, for the mouse. The row of numbers is the keyboard's way. */}
      <div class="map-isles" aria-hidden="true">
        {ISLES.map((i, at) => {
          const [x, y] = CHART[at] ?? [0, 0];
          return (
            <button
              key={i.level}
              type="button"
              tabIndex={-1}
              title={i.name}
              data-isle={i.level}
              style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
              onClick={() => pick(i.level)}
              onPointerEnter={() => setSeen(i.level)}
              onPointerLeave={() => setSeen(null)}
            />
          );
        })}
      </div>
      <KeyHint back={false} />
      {warning}
    </main>
  );
}
