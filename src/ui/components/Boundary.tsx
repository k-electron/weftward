/** If a screen can't be drawn, say so and offer a way on, never a blank page. */
import { Component, type ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { session } from '../../app/crossing.ts';
import type { Profile } from '../../app/profile.ts';
import { exportSave, goodCopy, restore } from '../../app/storage.ts';
import { go, profile } from '../../app/store.ts';
import { focusFirst, setNavEnabled } from '../nav.ts';

function Broken({ onLeave }: { onLeave: () => void }) {
  const [copy, setCopy] = useState<Profile | null>(null);
  const [said, setSaid] = useState('');
  useEffect(() => {
    // The screen that broke may have been holding the menu keys.
    setNavEnabled(true);
    focusFirst();
    goodCopy()
      .then(setCopy)
      .catch(() => {});
  }, []);
  const crossings = (p: Profile) =>
    `${p.game.crossings} ${p.game.crossings === 1 ? 'crossing' : 'crossings'}`;
  const mine = profile.value;

  return (
    <main class="screen centred" data-nav-scope>
      <div class="panel stack narrow">
        <h1 class="heading">Something went wrong</h1>
        <p>This screen could not be shown. You can carry on from here.</p>
        <button type="button" class="btn btn-primary" data-nav data-nav-first onClick={onLeave}>
          Go to Homerow
        </button>
        <button type="button" class="btn" data-nav onClick={exportSave}>
          Export my save
        </button>
        {copy && mine && (
          <>
            <button
              type="button"
              class="btn"
              data-nav
              onClick={async () => {
                const failed = await restore(copy);
                if (failed) setSaid(failed);
                else onLeave();
              }}
            >
              Use the last good copy
            </button>
            <p class="muted small">
              That copy has {crossings(copy)}. Yours now has {crossings(mine)}.
            </p>
          </>
        )}
        <p class="problem" role="alert">
          {said}
        </p>
      </div>
    </main>
  );
}

export class Boundary extends Component<{ children: ComponentChildren }, { broken: boolean }> {
  override state = { broken: false };

  static override getDerivedStateFromError() {
    return { broken: true };
  }

  override componentDidCatch(error: unknown) {
    console.error(error);
    // A crossing left running would still be taking the keys.
    session.peek()?.destroy();
  }

  override render() {
    if (!this.state.broken) return this.props.children;
    return (
      <Broken
        onLeave={() => {
          go({ name: 'homerow' });
          this.setState({ broken: false });
        }}
      />
    );
  }
}
