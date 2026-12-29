/** Chooses the screen. Anything that must sit over every screen lives here too. */
import { useState } from 'preact/hooks';
import { layoutNotice } from '../app/boot.ts';
import { storageNotice, tabState, takeOver } from '../app/storage.ts';
import { profile, screen } from '../app/store.ts';
import { Boundary } from './components/Boundary.tsx';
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
        <Play {...(at.practiceLevel === undefined ? {} : { practiceLevel: at.practiceLevel })} />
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
      return <SettingsScreen />;
  }
}

function Notices() {
  const saving = storageNotice.value;
  const layout = layoutNotice.value;
  if (!saving && !layout) return null;
  return (
    <div class="notices" role="status">
      {saving && (
        <div class="panel notice">
          <p>{saving}</p>
          <button type="button" class="btn" data-nav onClick={() => (storageNotice.value = null)}>
            OK
          </button>
        </div>
      )}
      {layout && (
        <div class="panel notice">
          <p>
            Your keyboard may not be set out as QWERTY. Weftward goes by where a key sits, so put
            your fingers in the usual places and follow the screen.
          </p>
          <button type="button" class="btn" data-nav onClick={() => (layoutNotice.value = false)}>
            OK
          </button>
        </div>
      )}
    </div>
  );
}

function OtherTab() {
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
    </>
  );
}
