/** A crossing. The words come first: everything else keeps to the edges and holds still. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { type Session, session, startSession } from '../../app/crossing.ts';
import { profile, stage } from '../../app/store.ts';
import type { CrossingView } from '../../app/view.ts';
import { isleFor } from '../../content/isles.ts';
import type { HelpCue } from '../../core/types.ts';
import { focusFirst } from '../nav.ts';
import { Almanac } from '../screens/Almanac.tsx';
import { Draft } from './Draft.tsx';
import { cueCaption, Hands } from './Hands.tsx';
import { Charms, Knots, Score, Stitches } from './Hud.tsx';
import { TypingLine } from './TypingLine.tsx';

const FIND_HOME: HelpCue[] = [
  { key: 'f', show: 'finger and key' },
  { key: 'j', show: 'finger and key' },
];

/** Help fades in and out in one spot. The last cues stay drawn while it leaves. */
function Help({ cues }: { cues: readonly HelpCue[] }) {
  const last = useRef(cues);
  if (cues.length) last.current = cues;
  return (
    <div class={cues.length ? 'help on' : 'help'}>
      <Hands cues={last.current} />
      <p class="help-caption">{cueCaption(last.current)}</p>
    </div>
  );
}

function Ready({ homed }: { homed: CrossingView['homed'] }) {
  const done = [...(homed.f ? ['f'] : []), ...(homed.j ? ['j'] : [])];
  return (
    <>
      <div class="ready">
        <h2>Rest your fingers on home</h2>
        <p>
          Feel for the little bumps, then press <kbd>F</kbd> and <kbd>J</kbd> to begin.
        </p>
      </div>
      <div class="help on">
        <Hands cues={FIND_HOME} keys done={done} />
      </div>
    </>
  );
}

function Pause({ run, onAlmanac }: { run: Session; onAlmanac: () => void }) {
  useEffect(() => focusFirst(), []);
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
          Paused
        </h2>
        <p class="muted">The sky will wait.</p>
        <button
          type="button"
          class="btn btn-primary"
          data-nav
          data-nav-first
          data-nav-back
          onClick={() => run.resume()}
        >
          Keep going
        </button>
        <button type="button" class="btn" data-nav onClick={onAlmanac}>
          Open the almanac
        </button>
        <button type="button" class="btn" data-nav onClick={() => run.leave()}>
          Leave for Homerow
        </button>
        <p class="muted small">Leaving keeps your practice, but nothing moves on.</p>
      </div>
    </div>
  );
}

export function Play({ practiceLevel }: { practiceLevel?: number }) {
  const run = session.value;
  /** The almanac is laid over the crossing, so the sky behind it stays as it was. */
  const [reading, setReading] = useState(false);
  const from = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!reading) from.current?.focus();
  }, [reading]);
  useEffect(() => {
    if (!session.value) startSession(practiceLevel);
  }, [practiceLevel]);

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

  const openAlmanac = () => {
    from.current = document.activeElement as HTMLElement | null;
    setReading(true);
  };

  const crossing = (
    <main class="play" inert={reading}>
      <div class="hud-knots">
        {isle && <p class="isle-name">{isle.name}</p>}
        <Knots
          title={isle ? `${isle.guardian.name}'s knots` : 'Knots'}
          knots={v.knots}
          loosened={v.loosened}
          practice={v.mode === 'practice'}
          gate={v.gate}
        />
      </div>
      <div class="hud-middle">
        <Stitches woven={v.woven} />
        <Charms charms={v.charms} />
      </div>
      <dl class="hud-purse">
        <dt>Weave</dt>
        <dd>{v.weave.toLocaleString('en-GB')}</dd>
        <dt>Dust</dt>
        <dd>{v.dust.toLocaleString('en-GB')}</dd>
      </dl>

      {!ready && !drafting && (
        <>
          <Score view={v} />
          <p class="message" role="status">
            {v.message}
          </p>
          <TypingLine
            text={v.text}
            parts={v.parts}
            show={v.show}
            cursor={v.cursor}
            missed={v.missed}
            wrongs={v.wrongs}
          />
          <Help cues={v.help} />
        </>
      )}
      {ready && <Ready homed={v.homed} />}

      {v.tip && !drafting && (
        <aside class="panel corner">
          <h3>{v.tip.title}</h3>
          <p>{v.tip.text}</p>
        </aside>
      )}
      {!v.tip && v.bark && v.cursor === 0 && !drafting && (
        <aside class="panel corner bark">
          <h3>Bobbin</h3>
          <p>{v.bark}</p>
        </aside>
      )}
      <p class="pause-hint">
        <kbd>Esc</kbd> pause
      </p>

      {drafting && v.cards && (
        <Draft
          cards={v.cards}
          rerolls={v.rerolls}
          tip={v.tip}
          onTake={run.take}
          onReroll={run.reroll}
          onPause={run.pause}
        />
      )}
      {v.phase === 'paused' && <Pause run={run} onAlmanac={openAlmanac} />}

      <p class="sr-only" aria-live="polite">
        {v.announce}
      </p>
    </main>
  );

  return (
    <>
      {crossing}
      {reading && (
        <div class="reading-over" data-nav-scope>
          <Almanac onClose={() => setReading(false)} />
        </div>
      )}
    </>
  );
}
