import { useEffect } from 'preact/hooks';
import { audio, profile, stage } from '../../app/store.ts';
import { homeIsles } from '../../content/isles.ts';
import { starsTold } from '../../content/shows.ts';
import { keptCount } from '../book/analysis.ts';
import { PHASE } from '../book/phase.ts';

/** The home isle behind Homerow and the market, redrawn when the town or the shuttle changes. */
export function useHomeScene(): void {
  const s = stage.value;
  const p = profile.value;
  useEffect(() => {
    audio.value?.music('homerow');
  }, []);
  useEffect(() => {
    if (!s || !p) return;
    s.setScene({
      name: 'homerow',
      town: p.game.town,
      kept: keptCount(p.learner),
      passed: homeIsles(p.learner),
      stars: starsTold(PHASE, p.learner, p.game) ? p.learner.stars : null,
      level: p.learner.level,
      worn: p.game.worn,
      whole: p.learner.phaseDone,
    });
  }, [s, p?.game.town, p?.game.worn, p?.game.tips, p?.learner]);
}

/** Still cloth behind the screens that are mostly reading. */
export function useQuietScene(wanted = true): void {
  const s = stage.value;
  useEffect(() => {
    if (!wanted) return;
    s?.setScene({ name: 'quiet' });
    audio.value?.music('quiet');
  }, [s]);
}
