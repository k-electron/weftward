/** Three charms to choose from, without the hands leaving home. */
import { useLayoutEffect } from 'preact/hooks';
import type { HeldCharm, Note } from '../../app/view.ts';
import type { Charm, CharmId } from '../../game/types.ts';
import { focusFirst, guardNav } from '../nav.ts';
import { Pills } from './Hud.tsx';
import { RarityMark } from './Rarity.tsx';

export interface DraftProps {
  cards: readonly Charm[];
  /** The charms already taken this crossing. */
  held: readonly HeldCharm[];
  rerolls: number;
  /** The tutorial card about charms, the first time. */
  tip: Note | null;
  /** Leave off the rarity and the story line, while they are one thing too many. */
  plain?: boolean;
  onTake: (id: CharmId) => void;
  onReroll: () => void;
  onPause: () => void;
}

export function Draft(props: DraftProps) {
  const { cards, held, rerolls, tip, plain, onTake, onReroll, onPause } = props;
  // Before the next key can arrive: a highlight set a frame late would swallow the first move.
  useLayoutEffect(() => {
    guardNav(600);
    focusFirst();
  }, [cards]);

  return (
    <div
      class="overlay"
      data-nav-scope
      role="dialog"
      aria-modal="true"
      aria-labelledby="draft-title"
    >
      <div class="draft">
        <h2 id="draft-title">Pick a charm</h2>
        <p class="muted">
          {tip ? tip.text : 'It lasts for this crossing. It never changes what you type.'}
        </p>
        <div class="draft-cards">
          {cards.map((c) => (
            <button
              key={c.id}
              type="button"
              class={`panel charm-card ${c.rarity}`}
              data-nav
              onClick={() => onTake(c.id)}
            >
              {!plain && <RarityMark rarity={c.rarity} />}
              <strong>{c.name}</strong>
              <span class="card-rule">{c.text}</span>
              {!plain && <em class="muted">{c.flavor}</em>}
            </button>
          ))}
        </div>
        {held.length > 0 && (
          <div class="draft-held">
            <span class="muted">You have</span>
            <Pills charms={held} />
          </div>
        )}
        {rerolls > 0 && (
          <button type="button" class="btn" data-nav onClick={onReroll}>
            Deal again
          </button>
        )}
        <p class="draft-keys muted">
          <kbd>F</kbd> <kbd>J</kbd> move &ensp; <kbd>Space</kbd> choose &ensp;
          <button type="button" class="link" data-nav-back onClick={onPause}>
            <kbd>Esc</kbd> pause
          </button>
        </p>
      </div>
    </div>
  );
}
