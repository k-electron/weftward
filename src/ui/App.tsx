/** Chooses the screen. Anything that must sit over every screen lives here too. */
import { useEffect, useState } from 'preact/hooks';
import { tabState, takeOver } from '../app/storage.ts';
import { profile, screen } from '../app/store.ts';
import { Boundary } from './components/Boundary.tsx';
import { notices } from './components/notices.ts';
import { TooSmall } from './components/TooSmall.tsx';
import { useScreenFocus } from './components/useScreenFocus.ts';
import { holdNav } from './nav.ts';
import { Onboarding } from './onboarding/Onboarding.tsx';
import { Play } from './play/Play.tsx';
import { Almanac } from './screens/Almanac.tsx';
import { Book } from './screens/Book.tsx';
import { Finale } from './screens/Finale.tsx';
import { Homerow } from './screens/Homerow.tsx';
import { Market } from './screens/Market.tsx';
import { Results } from './screens/Results.tsx';
import { SettingsScreen } from './screens/Settings.tsx';
import { Title } from './screens/Title.tsx';

function Current() {
  const at = screen.value;
  switch (at.name) {
    case 'title':
      return <Title />;
    case 'onboarding':
      return <Onboarding />;
    case 'homerow':
      return <Homerow />;
    case 'market':
      return <Market {...(at.tab ? { tab: at.tab } : {})} />;
    case 'crossing':
      return (
        <Play
          {...(at.practiceLevel === undefined ? {} : { practiceLevel: at.practiceLevel })}
          {...(at.focus === undefined ? {} : { focus: at.focus })}
        />
      );
    case 'results':
      return <Results />;
    case 'finale':
      return <Finale {...(at.again ? { again: true } : {})} />;
    case 'book':
      return <Book />;
    case 'almanac':
      return <Almanac {...(at.entry ? { entry: at.entry } : {})} />;
    case 'settings':
      return <SettingsScreen {...(at.saved ? { saved: true } : {})} />;
  }
}

function Notices() {
  const crossing = screen.value.name === 'crossing';
  return (
    // Always here, so that a screen reader hears what is put in it.
    <div class="notices" role="status">
      {notices().map((n) => (
        <div key={n.id} class="panel notice">
          <p>
            {n.text}
            {crossing && (
              <span class="muted">
                {' '}
                To close this, press <kbd>Esc</kbd> to pause.
              </span>
            )}
          </p>
          {n.id === 'picture' && (
            <button type="button" class="btn" data-nav onClick={() => location.reload()}>
              Reload
            </button>
          )}
          <button type="button" class="btn" data-nav onClick={n.close}>
            OK
          </button>
        </div>
      ))}
    </div>
  );
}

function OtherTab() {
  // It can appear in the middle of a line, so typing that carries on must not press the button.
  useEffect(() => holdNav(), []);
  useScreenFocus(undefined, true);
  return (
    <main class="screen centred">
      <div class="panel stack narrow">
        <h1 class="heading">Weftward is open in another tab</h1>
        <p>Only one tab can save at a time, so your progress stays safe.</p>
        <button
          type="button"
          class="btn btn-primary"
          data-nav
          data-nav-first
          onClick={() => void takeOver()}
        >
          Play here instead
        </button>
      </div>
    </main>
  );
}

const noKeyboard = () => matchMedia('(hover: none) and (pointer: coarse)').matches;

function NeedsKeyboard({ onContinue }: { onContinue: () => void }) {
  return (
    <main class="screen centred">
      <div class="panel stack narrow">
        <h1 class="heading">Weftward needs a real keyboard</h1>
        <p>It teaches touch typing, so it is made for a computer with a keyboard you can feel.</p>
        <button type="button" class="btn btn-primary" data-nav data-nav-first onClick={onContinue}>
          I have one plugged in
        </button>
      </div>
    </main>
  );
}

export function App() {
  const [anyway, setAnyway] = useState(() => !noKeyboard());
  if (tabState.value === 'elsewhere') return <OtherTab />;
  if (!profile.value) return <main class="screen" aria-busy="true" />;
  if (!anyway) return <NeedsKeyboard onContinue={() => setAnyway(true)} />;
  return (
    <>
      <Boundary>
        <Current />
      </Boundary>
      <Notices />
      <TooSmall />
    </>
  );
}
