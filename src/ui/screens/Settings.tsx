import { useRef, useState } from 'preact/hooks';
import type { Profile, Settings } from '../../app/profile.ts';
import { exportSave, importSave, resetSave, undoImport, undoTo } from '../../app/storage.ts';
import { audio, go, profile, updateProfile } from '../../app/store.ts';
import { isleFor } from '../../content/isles.ts';
import { SKILL_LEVEL } from '../book/phase.ts';
import { Dialog } from '../components/Dialog.tsx';
import { ReadingPage } from '../components/ReadingPage.tsx';
import { useQuietScene } from '../components/useScene.ts';
import { useScreenFocus } from '../components/useScreenFocus.ts';
import '../styles/screens.css';

const set = <K extends keyof Settings>(key: K, value: Settings[K]): void => {
  audio.value?.ui('choose');
  updateProfile((p) => ({ ...p, settings: { ...p.settings, [key]: value } }));
};

interface StepperProps {
  name: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  first?: boolean;
}

/** Two buttons and a number, so it works with F, J and Space. */
function Stepper({ name, value, min, max, step, onChange, first }: StepperProps) {
  const move = (by: number) =>
    onChange(Math.round(Math.min(max, Math.max(min, value + by)) * 100) / 100);
  return (
    <div class="setting">
      <span class="setting-name">{name}</span>
      <span class="stepper">
        <button
          type="button"
          class="btn btn-step"
          data-nav
          aria-label={`${name}: less`}
          onClick={() => move(-step)}
        >
          −
        </button>
        <span class="stepper-value">
          <span class="meter" aria-hidden="true">
            <span style={{ width: `${((value - min) / (max - min)) * 100}%` }} />
          </span>
          <output aria-live="polite">{Math.round(value * 100)}%</output>
        </span>
        <button
          type="button"
          class="btn btn-step"
          data-nav
          aria-label={`${name}: more`}
          {...(first ? { 'data-nav-first': true } : {})}
          onClick={() => move(step)}
        >
          +
        </button>
      </span>
    </div>
  );
}

function Toggle({
  name,
  note,
  on,
  onChange,
}: {
  name: string;
  note?: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div class="setting">
      <span class="setting-name">
        {name}
        {note && <span class="setting-note">{note}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={name}
        class="switch"
        data-nav
        onClick={() => onChange(!on)}
      >
        <span class="switch-track" aria-hidden="true">
          <span />
        </span>
        {on ? 'On' : 'Off'}
      </button>
    </div>
  );
}

const QUALITY = [
  ['auto', 'Auto'],
  ['low', 'Low'],
  ['high', 'High'],
] as const;

const CREDITS: readonly [string, string, string][] = [
  ['Preact and Preact Signals', 'MIT', 'https://preactjs.com'],
  ['PixiJS and @pixi/3d', 'MIT', 'https://pixijs.com'],
  ['idb', 'ISC', 'https://github.com/jakearchibald/idb'],
  ['yaml', 'ISC', 'https://eemeli.org/yaml'],
  [
    'Atkinson Hyperlegible Next and Mono',
    'SIL Open Font License 1.1',
    'https://brailleinstitute.org',
  ],
  ['Grenze Gotisch', 'SIL Open Font License 1.1', 'https://github.com/Omnibus-Type/Grenze-Gotisch'],
];

/** Enough about the save from before an import to know it by. */
function describe({ learner, game }: Profile): string {
  const isle = isleFor(learner.level)?.name ?? `isle ${learner.level}`;
  const crossings = `${game.crossings} ${game.crossings === 1 ? 'crossing' : 'crossings'}`;
  const date = new Date(learner.lastPressAt).toLocaleDateString('en-GB', { dateStyle: 'long' });
  const when = learner.lastPressAt ? `, last played ${date}` : '';
  return `your save from before importing (${isle}, ${crossings}${when})`;
}

export function SettingsScreen({ saved = false }: { saved?: boolean }) {
  const [erasing, setErasing] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [said, setSaid] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const importing = useRef<HTMLButtonElement>(null);
  const before = undoTo.value;
  useQuietScene();
  useScreenFocus();

  const p = profile.value;
  if (!p) return null;
  const s = p.settings;

  const volume = (name: string, key: 'master' | 'music' | 'sfx') => (
    <Stepper
      name={name}
      value={s[key]}
      min={0}
      max={1}
      step={0.1}
      first={key === 'master' && !saved}
      onChange={(v) => set(key, v)}
    />
  );

  return (
    <ReadingPage
      title="Settings"
      tools={
        p.onboarded && (
          <button type="button" class="btn" data-nav onClick={() => go({ name: 'title' })}>
            Title screen
          </button>
        )
      }
    >
      <div class="settings">
        <section class="panel">
          <h2 class="heading">Sound</h2>
          {volume('All sound', 'master')}
          {volume('Music', 'music')}
          {volume('Effects', 'sfx')}
          {/* Nothing about a beat before the learner gets to the isle that has one. */}
          {p.learner.level >= SKILL_LEVEL.beat && (
            <Toggle
              name={`Soft beat at isle ${SKILL_LEVEL.beat}`}
              note="A quiet tick on that isle"
              on={s.softBeat !== false}
              onChange={(v) => set('softBeat', v)}
            />
          )}
          <h2 class="heading">Movement</h2>
          <Stepper
            name="Screen shake"
            value={s.shake}
            min={0}
            max={1}
            step={0.2}
            onChange={(v) => set('shake', v)}
          />
          <Toggle
            name="Reduce motion"
            note="Calmer picture, fewer moving things"
            on={s.reduceMotion}
            onChange={(v) => set('reduceMotion', v)}
          />
          <Toggle
            name="Reduce flashing"
            note="No bright bursts"
            on={s.reduceFlash}
            onChange={(v) => set('reduceFlash', v)}
          />
        </section>

        <section class="panel">
          <h2 class="heading">Seeing</h2>
          <Stepper
            name="Typing text size"
            value={s.textSize}
            min={0.85}
            max={1.4}
            step={0.05}
            onChange={(v) => set('textSize', v)}
          />
          <p class="sample" style={{ '--sample': s.textSize }}>
            <span class="sr-only">Your typing line will look like this: </span>
            <span class="sample-done">asks a</span> <span class="sample-now">l</span>ad; fall
          </p>
          <Toggle
            name="High contrast"
            on={s.highContrast}
            onChange={(v) => set('highContrast', v)}
          />
          <div class="setting">
            <span class="setting-name">
              Picture quality
              <span class="setting-note">Pick Low if the game stutters</span>
            </span>
            <fieldset class="choices">
              <legend class="sr-only">Picture quality</legend>
              {QUALITY.map(([id, label]) => (
                <button
                  type="button"
                  key={id}
                  class="choice"
                  aria-pressed={s.quality === id}
                  data-nav
                  onClick={() => set('quality', id)}
                >
                  {s.quality === id && <span aria-hidden="true">✓ </span>}
                  {label}
                </button>
              ))}
            </fieldset>
          </div>
        </section>

        <section class="panel">
          <h2 class="heading">Your save</h2>
          <p class="muted">
            Your progress is kept in this browser. Keep a copy if it matters to you.
          </p>
          <div class="row">
            <button
              type="button"
              class="btn"
              data-nav
              onClick={() => {
                exportSave();
                setSaid('Your save is in your downloads.');
              }}
            >
              Export my save
            </button>
            <button
              ref={importing}
              type="button"
              class="btn"
              data-nav
              {...(saved ? { 'data-nav-first': true } : {})}
              onClick={() => file.current?.click()}
            >
              Import a save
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
                setSaid((await importSave(picked)) ?? 'Imported your save.');
              }}
            />
            {before && (
              <button type="button" class="btn" data-nav onClick={() => setUndoing(true)}>
                Undo import
              </button>
            )}
            <button type="button" class="btn btn-danger" data-nav onClick={() => setErasing(true)}>
              Erase everything
            </button>
          </div>
          {before && <p class="muted">Undo import goes back to {describe(before)}.</p>}
          <p class="said" role="status">
            {said}
          </p>
        </section>

        {p.learner.phaseDone && (
          <section class="panel">
            <h2 class="heading">The finished sky</h2>
            <p class="muted">The end of Phase 1, and the last page of the story.</p>
            <button
              type="button"
              class="btn"
              data-nav
              onClick={() => go({ name: 'finale', again: true })}
            >
              Watch the sky mend again
            </button>
          </section>
        )}

        <section class="panel">
          <h2 class="heading">Made with</h2>
          <p class="muted">Weftward is open source under the MIT licence. Thank you to:</p>
          <ul class="credits">
            {CREDITS.map(([name, licence, url]) => (
              <li key={name}>
                <a href={url} target="_blank" rel="noreferrer">
                  {name}
                </a>
                <span class="muted">{licence}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {undoing && (
        <Dialog title="Undo the import?">
          <p>
            You go back to {before ? describe(before) : 'the save you had before'}. Anything you
            have done since the import will be gone.
          </p>
          <div class="row">
            <button
              type="button"
              class="btn btn-primary"
              data-nav
              data-nav-first
              data-nav-back
              onClick={() => setUndoing(false)}
            >
              Stay as I am
            </button>
            <button
              type="button"
              class="btn"
              data-nav
              onClick={async () => {
                const failed = await undoImport();
                setSaid(failed ?? 'Your old save is back.');
                setUndoing(false);
                // The Undo button has gone, so the keyboard would be nowhere.
                if (!failed) setTimeout(() => importing.current?.focus());
              }}
            >
              Undo import
            </button>
          </div>
        </Dialog>
      )}
      {erasing && (
        <Dialog title="Erase all your progress?">
          <p>
            Your isles, stars, dust and Pattern Book will be gone. This can't be undone. Export your
            save first if you might want them back.
          </p>
          <div class="row">
            <button
              type="button"
              class="btn btn-primary"
              data-nav
              data-nav-first
              data-nav-back
              onClick={() => setErasing(false)}
            >
              Keep my progress
            </button>
            <button
              type="button"
              class="btn btn-danger"
              data-nav
              onClick={() => {
                const refused = resetSave();
                if (!refused) return go({ name: 'title' });
                setSaid(refused);
                setErasing(false);
              }}
            >
              Erase everything
            </button>
          </div>
        </Dialog>
      )}
    </ReadingPage>
  );
}
