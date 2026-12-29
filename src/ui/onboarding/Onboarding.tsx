/** First launch: a name, hands on home, the promise about fingers, then straight to typing. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { importSave } from '../../app/storage.ts';
import { audio, go, profile, stage, updateProfile } from '../../app/store.ts';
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

function Welcome({ next }: { next: (name: string) => void }) {
  const name = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState('');
  const carryOn = () => next(name.current?.value.trim() ?? '');

  // Next first, so F, J and Space get past this page without ever landing in the name box.
  useEffect(() => focusFirst(), []);

  return (
    <>
      <Step id="tut-welcome" />
      <label class="name-field">
        <span>
          What should we call you? <span class="muted">(you can leave this empty)</span>
        </span>
        <input
          ref={name}
          class="field"
          data-nav
          placeholder="Press Enter when done"
          maxLength={40}
          autocomplete="off"
          spellcheck={false}
          defaultValue={profile.value?.name ?? ''}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            button.current?.focus();
          }}
        />
      </label>
      <div class="row">
        <button
          ref={button}
          type="button"
          class="btn btn-primary"
          data-nav
          data-nav-first
          onClick={carryOn}
        >
          Next
        </button>
        <button type="button" class="btn" data-nav onClick={() => file.current?.click()}>
          I have a saved game
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const picked = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (!picked) return;
            const failed = await importSave(picked);
            setProblem(failed ?? '');
            if (!failed && profile.value?.onboarded) go({ name: 'homerow' });
          }}
        />
      </div>
      <p class="problem" role="alert">
        {problem}
      </p>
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
      const key = TRY[e.code];
      if (!key || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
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
          Cast off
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
        {page === 0 && (
          <Welcome
            next={(name) => {
              updateProfile((p) => ({ ...p, name }));
              setPage(1);
            }}
          />
        )}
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
