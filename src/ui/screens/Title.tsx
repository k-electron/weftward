import { useEffect } from 'preact/hooks';
import { clock } from '../../app/clock.ts';
import { audio, go, profile, stage } from '../../app/store.ts';
import { checkAhead, whenWords } from '../components/check.ts';
import { KeyHint } from '../components/KeyHint.tsx';
import { focusFirst } from '../nav.ts';

export function Title() {
  const canvas = stage.value;
  const sound = audio.value;
  useEffect(() => canvas?.setScene({ name: 'title' }), [canvas]);
  useEffect(() => sound?.music('title'), [sound]);
  useEffect(() => focusFirst(), []);

  const p = profile.value;
  if (!p) return null;
  const check = checkAhead(p.learner);
  return (
    <main class="screen title-screen">
      <h1 class="title">Weftward</h1>
      <p class="title-line">Type the torn sky back together.</p>
      {check && !check.open && (
        <p class="title-line">
          {check.isle}’s check opens at {whenWords(check.opensAt, clock.now())}. Your practice is
          saved, so you can close the game.
        </p>
      )}
      <nav class="stack title-menu" aria-label="Main">
        <button
          type="button"
          class="btn btn-primary"
          data-nav
          data-nav-first
          onClick={() => go({ name: p.onboarded ? 'homerow' : 'onboarding' })}
        >
          {p.onboarded ? 'Continue' : 'Begin'}
        </button>
        {/* A newcomer has nothing to look up yet. */}
        {p.onboarded && (
          <button type="button" class="btn" data-nav onClick={() => go({ name: 'almanac' })}>
            Almanac: rule book
          </button>
        )}
        <button type="button" class="btn" data-nav onClick={() => go({ name: 'settings' })}>
          Settings
        </button>
      </nav>
      {!p.onboarded && (
        // Opens Settings, not a file picker: a Space pressed by accident costs one Esc.
        <button
          type="button"
          class="quiet-link"
          data-nav
          onClick={() => go({ name: 'settings', saved: true })}
        >
          I have a saved game
        </button>
      )}
      <KeyHint back={false} />
    </main>
  );
}
