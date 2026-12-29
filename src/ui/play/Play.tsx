/** A crossing. The words come first: everything else keeps to the edges and holds still. */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { type Session, session, startSession } from '../../app/crossing.ts';
import { profile, stage } from '../../app/store.ts';
import type { CrossingView, Note } from '../../app/view.ts';
import type { Intro } from '../../content/intro.ts';
import { isleFor } from '../../content/isles.ts';
import { shows } from '../../content/shows.ts';
import type { HelpCue, Key } from '../../core/types.ts';
import { PHASE } from '../book/phase.ts';
import { pairNames } from '../components/knotwords.ts';
import { notices } from '../components/notices.ts';
import { Almanac } from '../screens/Almanac.tsx';
import { Draft } from './Draft.tsx';
import { Hands } from './Hands.tsx';
import { Pills, Score, Thread } from './Hud.tsx';
import { cueCaption, type HelpView, helpView } from './helpView.ts';
import { FirstKeys, Knots } from './Knots.tsx';
import { ReckoningView } from './Reckoning.tsx';
import { TypingLine } from './TypingLine.tsx';
import { Voice } from './Voice.tsx';
import { WordStitch } from './WordStitch.tsx';

const FIND_HOME: HelpCue[] = [
  { key: 'f', show: 'finger and key' },
  { key: 'j', show: 'finger and key' },
];

/** Help fades in and out in one spot. The last cues stay drawn while it leaves. */
function Help({ cues, wanted }: { cues: readonly HelpCue[]; wanted: Key }) {
  const view = helpView(cues, wanted);
  const last = useRef<HelpView>(view);
  if (view.lit.length) last.current = view;
  return (
    <div class={view.lit.length ? 'help on' : 'help'}>
      <Hands cues={last.current.lit} not={last.current.not} />
      <p class="help-caption">{cueCaption(last.current)}</p>
    </div>
  );
}

function Ready({ homed, intro }: { homed: CrossingView['homed']; intro: Intro | null }) {
  const done = [...(homed.f ? ['f'] : []), ...(homed.j ? ['j'] : [])];
  // New keys light up in place of F and J, which are only there to begin with.
  const cues: HelpCue[] = intro?.keys.length
    ? intro.keys.map((key) => ({ key, show: 'finger and key' }))
    : FIND_HOME;
  return (
    <>
      <div class="ready">
        <h2>{intro?.title ?? 'Rest your fingers on home'}</h2>
        {intro?.lines.map((line) => (
          <p key={line} class="intro-line">
            {line}
          </p>
        ))}
        <p>
          Feel for the little bumps, then press <kbd>F</kbd> and <kbd>J</kbd> to begin.
        </p>
      </div>
      <div class="help on">
        <Hands cues={cues} keys done={done} />
      </div>
    </>
  );
}

/** One tutorial card, just below where the line is, with nothing else going on. */
function Lesson({ tip, onDone }: { tip: Note; onDone: () => void }) {
  return (
    <aside class="panel lesson" aria-live="polite">
      <h3>{tip.title}</h3>
      <p>{tip.text}</p>
      <button type="button" class="btn btn-small" onClick={onDone}>
        <kbd>Space</kbd> Carry on
      </button>
    </aside>
  );
}

function Pause({ run, onAlmanac }: { run: Session; onAlmanac: () => void }) {
  /** Leaving takes a second press. */
  const [sure, setSure] = useState(false);
  // "Keep going" is picked from the start, so Space does what the legend says. Someone still typing
  // the line is held off by the quiet gate, and at worst goes back to it.
  const first = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => first.current?.focus(), []);
  const up = notices();
  return (
    <div
      class="overlay"
      data-nav-scope
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div class="panel pause stack">
        <h2 id="pause-title" class="heading">
          Paused. Typing is off.
        </h2>
        <p class="muted pause-wait">The sky will wait.</p>
        <button
          ref={first}
          type="button"
          class="btn"
          data-nav
          data-nav-first
          data-nav-back
          onClick={() => run.resume()}
        >
          Keep going
        </button>
        <button type="button" class="btn" data-nav onClick={onAlmanac}>
          Open the rule book
        </button>
        {up.length > 0 && (
          <button
            type="button"
            class="btn"
            data-nav
            onClick={(e) => {
              // This button goes with them.
              e.currentTarget.parentElement?.querySelector<HTMLElement>('[data-nav-back]')?.focus();
              for (const n of up) n.close();
            }}
          >
            {up.length > 1 ? 'Close the messages' : 'Close the message'}
          </button>
        )}
        {up.some((n) => n.id === 'picture') && (
          <button type="button" class="btn" data-nav onClick={() => location.reload()}>
            Reload, and start this crossing again
          </button>
        )}
        <button
          type="button"
          class={sure ? 'btn is-armed' : 'btn'}
          data-nav
          onClick={() => (sure ? run.leave() : setSure(true))}
          onBlur={() => setSure(false)}
        >
          {sure ? 'Press again to leave' : 'Leave for home'}
        </button>
        <p class="muted small">Leaving keeps your practice, but nothing moves on.</p>
        <p class="muted small pause-keys">
          <kbd>F</kbd> <kbd>J</kbd> move &ensp; <kbd>Space</kbd> choose &ensp; <kbd>Esc</kbd> keep
          going
        </p>
      </div>
    </div>
  );
}

export function Play({ practiceLevel, focus }: { practiceLevel?: number; focus?: readonly Key[] }) {
  const run = session.value;
  /** The almanac is laid over the crossing, so the sky behind it stays as it was. */
  const [reading, setReading] = useState(false);
  const from = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!reading) from.current?.focus();
  }, [reading]);
  useEffect(() => {
    if (!session.value) startSession(practiceLevel, focus);
  }, [practiceLevel, focus]);

  const canvas = stage.value;
  useEffect(() => {
    const worn = profile.value?.game.worn;
    if (!run || !canvas || !worn) return;
    const { level, knots } = run.view.value;
    canvas.setScene({ name: 'crossing', level, mended: run.mended, worn, seed: run.seed, knots });
  }, [run, canvas]);

  if (!run) return null;
  const v = run.view.value;
  const isle = isleFor(v.level);
  const ready = v.phase === 'ready';
  const drafting = v.phase === 'draft';
  const known = v.explained;
  // Dust is shown once there is a market to spend it at.
  const open = profile.value ? shows(PHASE, profile.value.learner) : null;
  const market = open?.market ?? false;
  // Before the first line, a card has the screen to itself.
  // Once the crossing is being added up, the line and its sum have had their say.
  const lineUp =
    !v.reckoning && !ready && !drafting && !(v.phase === 'card' && v.woven === 0 && v.cursor === 0);

  const openAlmanac = () => {
    from.current = document.activeElement as HTMLElement | null;
    setReading(true);
  };

  const crossing = (
    <main class="play" inert={reading}>
      <div class="hud-knots">
        {isle && <p class="isle-name">{isle.name}</p>}
        {/* The reckoning's panel would cut across the list in a small window. */}
        {!v.reckoning && (
          <>
            {v.drilling.length > 0 && (
              <p class="drilling">Sorting out: {v.drilling.map(pairNames).join(', ')}</p>
            )}
            {known.knots ? (
              <Knots view={v} title={isle ? `${isle.guardian.name}'s knots` : 'Knots'} />
            ) : (
              <FirstKeys view={v} isle={isle?.name ?? 'This'} />
            )}
          </>
        )}
      </div>
      {/* Out of the way of the guardian as it goes, and gone once the reckoning is up. */}
      {!v.reckoning && (
        <div class={v.leaving ? 'hud-middle parting' : 'hud-middle'}>
          <Thread view={v} />
          {/* At the pick they are listed under the cards instead. */}
          {v.charms.length > 0 && v.phase !== 'draft' && <Pills charms={v.charms} pull={v.pull} />}
        </div>
      )}
      {known.pull && market && (
        <dl class="hud-purse">
          <dt>Dust</dt>
          {/* This crossing's, not what is in the bank, so it is said as an addition. */}
          <dd class="purse-dust">+{v.dust.toLocaleString('en-GB')}</dd>
        </dl>
      )}

      {lineUp && (
        <>
          {known.pull && <Score view={v} />}
          <p class="message" role="status">
            {v.message}
          </p>
          {/* Cleared for the guardian's farewell. */}
          {!v.leaving && (
            <TypingLine
              text={v.text}
              parts={v.parts}
              show={v.show}
              cursor={v.cursor}
              missed={v.missed}
              wrongs={v.wrongs}
            />
          )}
          <WordStitch stitch={v.stitch} />
          <Help cues={v.help} wanted={v.text[v.cursor] ?? ''} />
          {/* It stands where help would, so it makes way for a rescue. */}
          {v.cold && !v.tip && v.help.length === 0 && (
            <p class="cold-note">
              First lines: no help, to see what stayed.
              {v.rescue && ' If you get stuck, help comes.'}
            </p>
          )}
        </>
      )}
      {ready && <Ready homed={v.homed} intro={v.intro} />}
      {v.reckoning && <ReckoningView reckoning={v.reckoning} />}

      {v.tip && !drafting && <Lesson tip={v.tip} onDone={run.carryOn} />}
      {!v.tip && v.bark && v.cursor === 0 && !drafting && (
        <aside class="panel corner bark">
          <h3>Bobbin, your brass bird</h3>
          <p>{v.bark}</p>
        </aside>
      )}
      {v.phase !== 'ending' && (
        // Out of the keyboard's way, which has Esc: a click must not leave focus to catch a space.
        <button
          type="button"
          class="pause-hint"
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={run.pause}
        >
          <kbd>Esc</kbd> pause
        </button>
      )}

      {drafting && v.cards && (
        <Draft
          cards={v.cards}
          held={v.charms}
          rerolls={v.rerolls}
          tip={v.tip}
          plain={!open?.flavour}
          onTake={run.take}
          onSkip={run.skip}
          onReroll={run.reroll}
          onPause={run.pause}
        />
      )}
      {v.phase === 'paused' && <Pause run={run} onAlmanac={openAlmanac} />}

      <Voice view={v} lineUp={lineUp} />
      <p class="sr-only" aria-live="polite">
        {v.announce}
      </p>
    </main>
  );

  return (
    <>
      {crossing}
      {reading && (
        <div
          class="reading-over"
          data-nav-scope
          role="dialog"
          aria-modal="true"
          aria-label="Rule book"
        >
          <Almanac onClose={() => setReading(false)} />
        </div>
      )}
    </>
  );
}
