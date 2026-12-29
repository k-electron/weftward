/** The hub and the map: ten isles in a row, the one you're headed for, and the way out. */
import { useEffect, useState } from 'preact/hooks';
import { clock } from '../../app/clock.ts';
import type { Profile } from '../../app/profile.ts';
import { audio, go, profile, stage, updateProfile } from '../../app/store.ts';
import { pickTip } from '../../content/advisor.ts';
import { homeIsles, ISLES, type Isle, isleFor } from '../../content/isles.ts';
import { startRun } from '../../core/index.ts';
import type { LearnerRecord, StarGate } from '../../core/types.ts';
import { phaseProgress } from '../book/analysis.ts';
import { type Finding, findings } from '../book/findings.ts';
import { PHASE } from '../book/phase.ts';
import { atCheck, checkAhead, checkWords } from '../components/check.ts';
import { Dust } from '../components/Dust.tsx';
import { KeyHint } from '../components/KeyHint.tsx';
import { knotShort } from '../components/knotwords.ts';
import { Meter } from '../components/Meter.tsx';
import { Portrait } from '../components/Portrait.tsx';
import { gateFor, offeredIsle, waitsForRest } from '../components/play.ts';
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

/** The next star gate that is still ahead, whether or not it is shut yet. */
function nextGate(record: LearnerRecord): StarGate | null {
  const at = PHASE.levels.findIndex((l, i) => l.needsStars > 0 && !record.passed.includes(i + 1));
  if (at < 0) return null;
  let have = 0;
  for (let level = 1; level <= at; level++) have += starsOn(record, level);
  return { level: at + 1, need: PHASE.levels[at]?.needsStars ?? 0, have };
}

/** What the guardian still holds on to, by name. Practice still owed says which keys. */
function knotsLeft(p: Profile): string[] {
  const run = startRun(PHASE, { record: p.learner, now: clock.now(), seed: 1 });
  return run
    .requirements()
    .filter((r) => !r.met)
    .map((r) => (r.kind === 'total' ? `${r.label}: ${knotShort(r)}` : r.label));
}

function progressWords(record: LearnerRecord) {
  const at = phaseProgress(record);
  return { ...at, part: Math.floor((100 * at.practice) / at.practiceNeed) };
}

function IsleCard({ p, isle }: { p: Profile; isle: Isle }) {
  const record = p.learner;
  const state = stateOf(record, isle.level);
  const current = state === 'current';
  const knots = current ? knotsLeft(p) : [];
  /** The last isle once its check is passed: what it asked on arrival is no longer the task. */
  const owing = isle.level === ISLES.length && record.checkPassed && !record.phaseDone;
  return (
    <section class="panel isle-card" aria-live="polite">
      <p class="eyebrow">
        Isle {isle.level} of {ISLES.length} · {STATE_WORD[state]}
      </p>
      <h2>{isle.name}</h2>
      <p>{owing ? 'Its check is passed. Now every key gets its practice.' : isle.skill}</p>
      <div class="guardian">
        <Portrait level={isle.level} rank={isle.guardian.rank} met left={state === 'home'} />
        <p>
          <strong>{isle.guardian.name}</strong>
          <span class="muted">{state === 'home' ? 'has gone home' : isle.guardian.title}</span>
        </p>
        <Stars count={starsOn(record, isle.level)} />
      </div>
      {current && knots.length > 0 && (
        <div class="knots-left">
          <h3>
            {knots.length} {knots.length === 1 ? 'knot' : 'knots'} to untie
          </h3>
          <ul>
            {knots.slice(0, 3).map((k) => (
              <li key={k}>{k}</li>
            ))}
            {knots.length > 3 && <li class="muted">and {knots.length - 3} more</li>}
          </ul>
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

export function Homerow() {
  const p = profile.value;
  const [useful] = useState(() =>
    p?.learner.phaseDone ? findings(p.learner, p.runs, 1)[0] : undefined,
  );
  const [chosen, setChosen] = useState(() => useful?.level ?? (p ? offeredIsle(p.learner) : 1));
  const [said, setSaid] = useState('');
  const [seen, setSeen] = useState<number | null>(null);
  // Round the check the notices do the talking: Bobbin's "no help today" may not be true.
  const [tip] = useState(() =>
    p && !atCheck(p.learner) && !p.learner.checkPassed
      ? pickTip({
          trigger: 'before',
          record: p.learner,
          game: p.game,
          now: clock.now(),
          seed: p.game.crossings + p.game.tips.length,
        })
      : null,
  );
  const { start, warning } = useCheckGuard(p?.learner);
  useHomeScene();
  useScreenFocus();

  useEffect(() => {
    if (tip)
      updateProfile((now) => ({ ...now, game: { ...now.game, tips: [...now.game.tips, tip.id] } }));
  }, [tip]);
  // The canvas rings the isle being looked at, else the one you're set to sail for.
  const ringed = seen ?? chosen;
  useEffect(() => {
    stage.value?.focusIsle(ringed);
    return () => stage.value?.focusIsle(null);
  }, [ringed, stage.value]);

  if (!p) return null;
  const record = p.learner;
  const isle = isleFor(chosen) ?? (ISLES[0] as Isle);
  const gate = gateFor(record);
  const resting = waitsForRest(record);
  const check = checkAhead(record);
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
    // An isle travelled on from is still adrift, but it has been reached and can be practised.
    const unreached = stateOf(record, level) === 'adrift' && level > record.level;
    if (unreached || (level === record.level && (gate || resting))) {
      audio.value?.ui('deny');
      setSaid(
        unreached
          ? `${target.name} is still adrift. Mend the isles before it first.`
          : `${target.name} is not open just yet.`,
      );
      return;
    }
    audio.value?.ui('choose');
    setSaid('');
    setChosen(level);
    document.querySelector<HTMLElement>('.go')?.focus();
  };

  const looked = isleFor(seen ?? chosen) ?? isle;

  return (
    <main class="homerow">
      <div class="hr-side">
        <header class="hr-head">
          <h1>Homerow</h1>
          <Dust amount={p.game.dust} />
        </header>

        <IsleCard p={p} isle={isle} />

        {check && <p class="notice-line">{checkWords(check)}</p>}
        {record.phaseDone && <PhaseDone useful={useful} />}
        {record.checkPassed && !record.phaseDone && (
          <p class="notice-line">
            You passed the check. A little more practice on each key finishes the phase.
          </p>
        )}

        <button
          type="button"
          class="btn btn-primary go"
          data-nav
          data-nav-first
          onClick={() => start(chosen)}
        >
          {goLabel}
        </button>

        <section class={`panel route ${gate ? 'route-gated' : ''}`} aria-label="The ten isles">
          <p class="route-stars">
            <Stars count={1} of={1} />
            {ahead
              ? `Isle ${ahead.level} opens at ${ahead.need} stars. You have ${ahead.have}.`
              : `${total} of ${ISLES.length * 3} stars won.`}
          </p>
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
                    aria-label={`Isle ${i.level}, ${i.name}. ${STATE_WORD[state]}. ${stars} of 3 stars.`}
                    onClick={() => pick(i.level)}
                    onFocus={() => setSeen(i.level)}
                    onBlur={() => setSeen(null)}
                    onPointerEnter={() => setSeen(i.level)}
                    onPointerLeave={() => setSeen(null)}
                  >
                    <span class="isle-node">
                      <span>{i.level}</span>
                    </span>
                    <Stars count={stars} />
                  </button>
                </li>
              );
            })}
          </ol>
          <p class="route-said" role="status">
            {said || `${looked.name}: ${STATE_WORD[stateOf(record, looked.level)].toLowerCase()}`}
          </p>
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
        </section>

        <nav class="hr-menu" aria-label="Homerow">
          <button type="button" class="btn" data-nav onClick={() => go({ name: 'market' })}>
            Market
          </button>
          <button type="button" class="btn" data-nav onClick={() => go({ name: 'book' })}>
            Pattern Book
          </button>
          <button type="button" class="btn" data-nav onClick={() => go({ name: 'almanac' })}>
            Almanac
          </button>
          <button type="button" class="btn" data-nav onClick={() => go({ name: 'settings' })}>
            Settings
          </button>
        </nav>

        {tip && (
          <p class="bobbin-line">
            <strong>Bobbin:</strong> {tip.text}
          </p>
        )}
      </div>
      <KeyHint back={false} />
      {warning}
    </main>
  );
}
