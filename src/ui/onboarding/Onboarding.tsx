/** First launch: hands on home, the promise about fingers, then straight to typing. */
import { useEffect, useState } from 'preact/hooks';
import { audio, go, stage, updateProfile } from '../../app/store.ts';
import { TUTORIAL } from '../../content/tutorial.ts';
import type { HelpCue, Key } from '../../core/types.ts';
import { KeyHint } from '../components/KeyHint.tsx';
import { focusFirst, guardNav, setNavEnabled } from '../nav.ts';
import { Hands } from '../play/Hands.tsx';

const STEPS = Object.fromEntries(TUTORIAL.map((s) => [s.id, s]));
const TRY: Record<string, Key> = { KeyF: 'f', KeyJ: 'j', Space: ' ' };

function Step({ id, small = false }: { id: string; small?: boolean }) {
  const step = STEPS[id];
  if (!step) return null;
  return (
    <section class="onboard-step">
      {small ? <h2 class="heading">{step.title}</h2> : <h1 class="onboard-title">{step.title}</h1>}
      <p>{step.text}</p>
    </section>
  );
}

function Welcome({ next }: { next: () => void }) {
  useEffect(() => focusFirst(), []);

  return (
    <>
      <Step id="tut-welcome" />
      <div class="row">
        <button type="button" class="btn btn-primary" data-nav data-nav-first onClick={next}>
          Next
        </button>
      </div>
      <KeyHint back={false} />
    </>
  );
}

function HomeKeys({ next, previous }: { next: () => void; previous: () => void }) {
  const [tried, setTried] = useState<readonly Key[]>([]);
  const all = tried.length === 3;

  useEffect(() => {
    // These presses are for trying the keys, so the menu stays out of the way until all three.
    setNavEnabled(false);
    (document.activeElement as HTMLElement | null)?.blur();
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      // Enter isn't one of the three, so whoever presses it means to go on.
      if (e.code === 'Enter' && !e.repeat && !document.activeElement?.matches('button')) {
        e.preventDefault();
        next();
      }
      const key = TRY[e.code];
      if (!key) return;
      e.preventDefault();
      if (!e.repeat) setTried((t) => (t.includes(key) ? t : [...t, key]));
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      setNavEnabled(true);
    };
  }, []);

  useEffect(() => {
    if (!all) return;
    guardNav(700);
    setNavEnabled(true);
    focusFirst();
  }, [all]);

  const cues: HelpCue[] = (['f', 'j', ' '] as const)
    .filter((k) => !tried.includes(k))
    .map((key) => ({ key, show: 'finger and key' }));

  return (
    <>
      <Step id="tut-hands" />
      <p class="muted">{STEPS['tut-sit']?.text}</p>
      <div class="onboard-hands">
        <Hands cues={cues} keys done={tried} />
      </div>
      <p class="try" role="status">
        {all ? 'That is home. Well found.' : 'Try them in your own time: F, J and space.'}
      </p>
      <div class="row">
        <button type="button" class="btn btn-primary" data-nav data-nav-first onClick={next}>
          Next
        </button>
        <button type="button" class="btn" data-nav data-nav-back onClick={previous}>
          Back
        </button>
      </div>
    </>
  );
}

function Fingers({ next, previous }: { next: () => void; previous: () => void }) {
  useEffect(() => {
    guardNav(600);
    focusFirst();
  }, []);
  return (
    <>
      <Step id="tut-fingers" />
      <Step id="tut-eyes" small />
      <Step id="tut-waits" small />
      <div class="row">
        <button type="button" class="btn btn-primary" data-nav data-nav-first onClick={next}>
          Start typing
        </button>
        <button type="button" class="btn" data-nav data-nav-back onClick={previous}>
          Back
        </button>
      </div>
    </>
  );
}

export function Onboarding() {
  const [page, setPage] = useState(0);
  const canvas = stage.value;
  useEffect(() => canvas?.setScene({ name: 'quiet' }), [canvas]);
  useEffect(() => audio.value?.music('quiet'), []);

  const begin = () => {
    const ids = TUTORIAL.filter((s) => s.trigger === 'onboarding').map((s) => s.id);
    updateProfile((p) => ({
      ...p,
      onboarded: true,
      game: { ...p.game, tips: [...new Set([...p.game.tips, ...ids])] },
    }));
    go({ name: 'crossing' });
  };

  return (
    <main class="screen onboard">
      <div class="panel onboard-card stack">
        {page === 0 && <Welcome next={() => setPage(1)} />}
        {page === 1 && <HomeKeys next={() => setPage(2)} previous={() => setPage(0)} />}
        {page === 2 && <Fingers next={begin} previous={() => setPage(1)} />}
        <p class="onboard-dots" role="img" aria-label={`Step ${page + 1} of 3`}>
          {[0, 1, 2].map((i) => (
            <i key={i} class={i <= page ? 'sewn' : ''} />
          ))}
        </p>
      </div>
    </main>
  );
}
