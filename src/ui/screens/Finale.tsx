/**
 * The end of Phase 1: the whole sky is woven while the player watches, then the last page of the
 * story opens over it. It plays once by itself, and again from Settings or the almanac.
 */
import { useEffect, useState } from 'preact/hooks';
import { audio, back, go, profile, stage } from '../../app/store.ts';
import { homeIsles } from '../../content/isles.ts';
import { LAST_PAGE } from '../../content/pages.ts';
import { FINALE_MS } from '../../render/api.ts';
import { phaseProgress } from '../book/analysis.ts';
import { focusFirst, guardNav, holdNav, setNavEnabled } from '../nav.ts';
import '../styles/screens.css';

/** Keys do nothing for this long, and the first one after it only says how to go on. */
const DEAF_MS = 3000;
/** A double tap shows the words and no more. */
const SEEN_MS = 500;

function Watching({ again, onOn }: { again: boolean; onOn: () => void }) {
  const [asked, setAsked] = useState(false);

  useEffect(() => {
    // There is no menu here, so the menu keys are off.
    setNavEnabled(false);
    const began = performance.now();
    let askedAt = 0;
    const ask = (now: number) => {
      if (askedAt || now - began < DEAF_MS) return;
      askedAt = now;
      setAsked(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const choice = e.code === 'Space' || e.code === 'Enter';
      if (choice || e.code === 'Escape' || e.key.length === 1) e.preventDefault();
      if (e.repeat) return;
      // Someone watching it again chose to, and may leave when they like.
      if (again && e.code === 'Escape') {
        back();
        return;
      }
      const now = performance.now();
      if (choice && askedAt && now - askedAt >= SEEN_MS) onOn();
      else ask(now);
    };
    const onPointer = () => ask(performance.now());
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      setNavEnabled(true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, []);

  // Only time spent looking counts towards the page opening.
  useEffect(() => {
    let left = FINALE_MS;
    let since = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const watch = () => {
      clearTimeout(timer);
      if (document.hidden) {
        if (since) left -= performance.now() - since;
        since = 0;
        return;
      }
      since = performance.now();
      timer = setTimeout(onOn, left);
    };
    watch();
    document.addEventListener('visibilitychange', watch);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', watch);
    };
  }, []);

  return (
    <main class="finale">
      <p class="sr-only" role="status">
        The sky over all ten isles is being woven.
      </p>
      {asked && (
        <button type="button" class="btn finale-on" onClick={onOn}>
          <span>
            <kbd>Space</kbd>: go on
          </span>
        </button>
      )}
    </main>
  );
}

function LastPage({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    // Whoever is still pressing keys has not read it yet.
    guardNav(900);
    holdNav();
    focusFirst();
  }, []);
  return (
    <main class="finale finale-reading">
      <article class="panel last-page" aria-labelledby="last-page-title">
        <p class="eyebrow">The last page</p>
        <h1 id="last-page-title" class="heading">
          {LAST_PAGE.title}
        </h1>
        <p>{LAST_PAGE.text}</p>
        <button
          type="button"
          class="btn btn-primary"
          data-nav
          data-nav-first
          data-nav-back
          onClick={onDone}
        >
          <span>
            <kbd>Space</kbd>: go on
          </span>
        </button>
      </article>
    </main>
  );
}

/** `again` is a second viewing, which goes back where it was asked for. */
export function Finale({ again = false }: { again?: boolean }) {
  const canvas = stage.value;
  // With no canvas there is nothing to watch.
  const [reading, setReading] = useState(() => !canvas || canvas.backend === 'none');

  useEffect(() => {
    const p = profile.value;
    if (!p) return;
    canvas?.setScene({
      name: 'homerow',
      town: p.game.town,
      kept: phaseProgress(p.learner).kept,
      passed: homeIsles(p.learner),
      stars: p.learner.stars,
      level: p.learner.level,
      worn: p.game.worn,
      whole: true,
      finale: true,
    });
    audio.value?.music('homerow');
    audio.value?.ui('finale');
  }, [canvas]);

  const done = () => {
    audio.value?.ui('choose');
    guardNav();
    if (again) back();
    else go({ name: 'results' });
  };

  return reading ? (
    <LastPage onDone={done} />
  ) : (
    <Watching again={again} onOn={() => setReading(true)} />
  );
}
