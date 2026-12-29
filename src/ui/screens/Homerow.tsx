/** The hub and the map: ten isles in a row, the one you're headed for, and the way out. */
import { useEffect, useState } from 'preact/hooks';
import { clock } from '../../app/clock.ts';
import type { Profile, RunLog } from '../../app/profile.ts';
import { audio, go, lastResult, profile, stage, updateProfile } from '../../app/store.ts';
import { pickTip } from '../../content/advisor.ts';
import { homeIsles, ISLES, type Isle, isleFor } from '../../content/isles.ts';
import { bookShown, shows, starsTold } from '../../content/shows.ts';
import { starsBelow } from '../../core/engine/stars.ts';
import { startRun } from '../../core/index.ts';
import type { LearnerRecord, Requirement } from '../../core/types.ts';
import { CHART } from '../../render/chart.ts';
import { type Finding, findings } from '../book/findings.ts';
import { PHASE } from '../book/phase.ts';
import { waitingWords } from '../book/story.ts';
import { atCheck, checkAhead, checkWords, visitAhead, visitWords } from '../components/check.ts';
import { DustLine } from '../components/DustLine.tsx';
import { KeyHint } from '../components/KeyHint.tsx';
import { KEY_STRETCH, KeyRow, Legend } from '../components/KeyRow.tsx';
import { askedKeys, spools } from '../components/keyrow.ts';
import { asks } from '../components/knotwords.ts';
import { newlyAffordable } from '../components/nextBuy.ts';
import { Portrait } from '../components/Portrait.tsx';
import {
  gateAhead,
  gateFor,
  gateShows,
  isShut,
  offeredIsle,
  waitsForRest,
} from '../components/play.ts';
import { Stars } from '../components/Stars.tsx';
import { Tonight } from '../components/Tonight.tsx';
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

/** An isle not reached yet. One travelled on from is adrift, but can be practised. */
const unreached = (record: LearnerRecord, level: number): boolean =>
  stateOf(record, level) === 'adrift' && level > record.level;

/** What this isle's test asks as it stands now, met or not. */
function askedHere(record: LearnerRecord): Requirement[] {
  return startRun(PHASE, { record, now: clock.now(), seed: 1 }).requirements();
}

/** The nine keys, the same picture as everywhere else, and what goes under it. */
function Keys({
  record,
  requirements,
  legend = false,
}: {
  record: LearnerRecord;
  requirements: readonly Requirement[];
  legend?: boolean;
}) {
  const stretch = shows(PHASE, record).total && !record.phaseDone;
  const nine = spools(record.keys, { level: record.level, asked: askedKeys(requirements) });
  return (
    <>
      <KeyRow size="card" spools={nine} totals={stretch} />
      {legend && <Legend spools={nine} />}
      {stretch && <p class="keyrow-stretch">{KEY_STRETCH}</p>}
    </>
  );
}

/** An isle still ahead says one thing: what opens it. */
function LockedCard({
  record,
  isle,
  stars,
}: {
  record: LearnerRecord;
  isle: Isle;
  stars: boolean;
}) {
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
      {stars && needs > starsBelow(record, isle.level) && <p>It also needs {needs} stars.</p>}
    </section>
  );
}

function IsleCard({ p, isle }: { p: Profile; isle: Isle }) {
  const record = p.learner;
  const stars = starsTold(PHASE, record, p.game);
  if (unreached(record, isle.level))
    return <LockedCard record={record} isle={isle} stars={stars} />;
  const state = stateOf(record, isle.level);
  const current = state === 'current';
  const requirements = current ? askedHere(record) : [];
  const list = asks(requirements);
  /** The last isle once its check is passed: what it asked on arrival is no longer the task. */
  const owing = isle.level === ISLES.length && record.checkPassed && !record.phaseDone;
  const ahead = gateAhead(record);
  const gate = ahead && stars && gateShows(record, ahead) ? ahead : null;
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
        {/* Empty stars on an isle still to be won only read as a mark against. */}
        {stars && (state === 'home' || starsOn(record, isle.level) > 0) && (
          <Stars count={starsOn(record, isle.level)} />
        )}
      </div>
      {!record.phaseDone && <Keys record={record} requirements={requirements} legend />}
      {list.length > 0 && (
        <ul class="asks">
          {list.map((a) => (
            <li key={a.ids.join()} class={a.met ? 'met' : ''}>
              {a.text}
            </li>
          ))}
        </ul>
      )}
      {gate && (
        <p class="route-gate">
          <Stars count={1} of={1} /> Isle {gate.level} opens at {gate.need} stars. You have{' '}
          {gate.have}.{gateFor(record) && ' Pick any mended isle to win more.'}
        </p>
      )}
    </section>
  );
}

/** Where the road ends for now: that it is finished, and what is still worth doing. */
function PhaseDone({ record, useful }: { record: LearnerRecord; useful: Finding | undefined }) {
  return (
    <section class="panel phase-done" aria-labelledby="phase-done-title">
      <h2 id="phase-done-title">Phase 1 is done</h2>
      <p>Nothing else is needed. The other rows are not in Weftward yet.</p>
      <Keys record={record} requirements={[]} />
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
  return `Today: ${crossings}, with ${right.toLocaleString('en-GB')} letters and spaces right first time.`;
}

/** What is next waits for a rest, so the thing to do is stop: a goodbye, and when to come back. */
function Goodbye({ p, when }: { p: Profile; when: string }) {
  const today = todayWords(p.runs, p.learner.sitting, clock.now());
  // Once the check is passed no key has anything left to show it.
  const keys = p.learner.checkPassed ? null : waitingWords(p.learner);
  return (
    <section class="panel goodbye" aria-labelledby="goodbye-title">
      <h2 id="goodbye-title">Good work today</h2>
      {today && <p>{today}</p>}
      <Keys record={p.learner} requirements={[]} />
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
  // A thing newly within reach of the dust is said on this one visit.
  const [buy] = useState(() =>
    p && shows(PHASE, p.learner).market ? newlyAffordable(p.game, p.learner, 'home') : null,
  );
  useEffect(() => {
    if (buy)
      updateProfile((now) => ({
        ...now,
        game: { ...now.game, tips: [...now.game.tips, ...buy.ids] },
      }));
  }, [buy]);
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
  const stars = starsTold(PHASE, record, p.game);
  const gate = gateFor(record);
  const resting = waitsForRest(record);
  /** What is next still wants a rest: stopping is the main choice, practice the other. */
  const waiting = opensAt !== null;
  const nextWords = check ? checkWords(check) : visit ? visitWords(visit) : null;
  const flat = !stage.value || stage.value.backend === 'none';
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

  return (
    <main class="homerow">
      <div class="hr-side">
        <header class="hr-head">
          <h1>
            Homerow <small>your home isle</small>
          </h1>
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
        {record.phaseDone && <PhaseDone record={record} useful={useful} />}
        {record.checkPassed && !record.phaseDone && !visit && (
          <p class="notice-line">
            You passed the check. A little more practice on each key finishes the phase.
          </p>
        )}

        {!waiting && <Tonight p={p} />}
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

        {/* The isles themselves, on the map. They sit here so F and J reach them after the way on. */}
        <nav class={`map-isles ${flat ? 'map-flat' : ''}`} aria-label="The ten isles">
          {ISLES.map((i, at) => {
            const [x, y] = CHART[at] ?? [0, 0];
            const state = stateOf(record, i.level);
            const word = unreached(record, i.level) ? 'Not open yet' : STATE_WORD[state];
            return (
              <button
                key={i.level}
                type="button"
                class={`isle-${state} ${at >= ISLES.length - 2 ? 'at-edge' : ''}`}
                data-nav
                data-isle={i.level}
                aria-pressed={chosen === i.level}
                aria-label={`Isle ${i.level}, ${i.name}. ${word}.${
                  stars ? ` ${starsOn(record, i.level)} of 3 stars.` : ''
                }`}
                style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
                onClick={() => pick(i.level)}
                onFocus={() => setSeen(i.level)}
                onBlur={() => setSeen(null)}
                onPointerEnter={() => setSeen(i.level)}
                onPointerLeave={() => setSeen(null)}
              >
                {flat && <span class="map-node">{i.level}</span>}
                <span class="map-name">
                  {i.name} <small>{word}</small>
                </span>
              </button>
            );
          })}
        </nav>
        <p class="route-said" role="status">
          {said}
        </p>

        {open.market && (
          <DustLine earned={lastResult.value?.dust ?? null} game={p.game} buy={buy?.name ?? null} />
        )}

        <nav class="hr-menu" aria-label="Homerow">
          {open.market && (
            <button type="button" class="btn" data-nav onClick={() => go({ name: 'market' })}>
              Market
            </button>
          )}
          {bookShown(PHASE, p.game) && (
            <button type="button" class="btn" data-nav onClick={() => go({ name: 'book' })}>
              Pattern Book
            </button>
          )}
          <button type="button" class="btn" data-nav onClick={() => go({ name: 'almanac' })}>
            Rule book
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
      <KeyHint back={false} />
      {warning}
    </main>
  );
}
