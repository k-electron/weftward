/** Starts everything behind the first paint: the save, the menu keys, sound and canvas. */
import { effect, signal } from '@preact/signals';
import { createAudio } from '../audio/audio.ts';
import { KEYS } from '../core/layout.ts';
import { startNav } from '../ui/nav.ts';
import { clock } from './clock.ts';
import { session } from './crossing.ts';
import type { Settings } from './profile.ts';
import { openStore, tabState } from './storage.ts';
import { audio, profile, screen, stage, updateProfile } from './store.ts';

/** Set once if the keyboard does not look like QWERTY. */
export const layoutNotice = signal(false);

function watchLayout(e: KeyboardEvent): void {
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.key.length !== 1) return;
  const at = Object.values(KEYS).find((k) => k.code === e.code && k.key !== ' ');
  if (!at || e.key.toLowerCase() === at.key) return;
  if (!profile.value || profile.value.game.tips.includes('layout')) return;
  updateProfile((p) => ({ ...p, game: { ...p.game, tips: [...p.game.tips, 'layout'] } }));
  layoutNotice.value = true;
}

function applySettings(s: Settings): void {
  const root = document.documentElement;
  root.dataset.motion = s.reduceMotion ? 'reduced' : 'full';
  root.dataset.contrast = s.highContrast ? 'high' : 'normal';
  root.style.setProperty('--text-scale', String(s.textSize));
  stage.value?.configure(s);
  audio.value?.configure(s);
}

/** Read-only state for browser tests. `offset` moves the clock, to start a new sitting. */
function installTestHook(): void {
  const view = () => session.value?.view.value;
  Object.defineProperty(window, '__weftward', {
    value: {
      get screen() {
        return screen.value.name;
      },
      get phase() {
        return view()?.phase ?? null;
      },
      get line() {
        return view()?.text ?? null;
      },
      get cursor() {
        return view()?.cursor ?? null;
      },
      get backend() {
        return stage.value?.backend ?? 'none';
      },
      get offset() {
        return clock.offset;
      },
      set offset(ms: number) {
        clock.offset = ms;
      },
    },
  });
}

/** After the next frame has reached the screen. */
const painted = () =>
  new Promise<void>((done) => requestAnimationFrame(() => setTimeout(() => done())));

export async function boot(canvas: HTMLElement): Promise<void> {
  if (import.meta.env.DEV || new URLSearchParams(location.search).has('test')) installTestHook();
  await openStore();
  startNav();
  window.addEventListener('keydown', watchLayout);

  // Saving after a line makes a new profile; only reapply when something that matters changed.
  let applied: unknown[] = [];
  effect(() => {
    const next = [profile.value?.settings, stage.value, audio.value];
    if (next.every((part, i) => part === applied[i])) return;
    applied = next;
    const [settings] = next;
    if (settings) applySettings(settings as Settings);
  });

  // The crossing lives on while the almanac is open from pause; any way back returns to it.
  effect(() => {
    const at = screen.value.name;
    if (session.peek() && at !== 'crossing' && at !== 'almanac')
      screen.value = { name: 'crossing' };
  });
  effect(() => {
    if (tabState.value === 'elsewhere') session.peek()?.destroy();
  });

  const settings = profile.peek()?.settings;
  if (!settings) return;
  try {
    const sound = createAudio(settings);
    const unlock = () => sound.unlock();
    window.addEventListener('keydown', unlock, { capture: true });
    window.addEventListener('pointerdown', unlock, { capture: true });
    audio.value = sound;
  } catch (error) {
    console.warn('Sound could not start; playing without it.', error);
  }
  // The canvas is far the biggest download, so the first screen gets to appear before it.
  await painted();
  // Fetch the typing font now, or the first line would change shape in front of the player.
  void document.fonts.load('1em "Atkinson Hyperlegible Mono"');
  try {
    const { createStage } = await import('../render/stage.ts');
    stage.value = await createStage(canvas, profile.peek()?.settings ?? settings);
  } catch (error) {
    console.warn('The canvas could not start; playing without it.', error);
  }
}
