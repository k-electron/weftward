/** Three charms to choose from, without the hands leaving home. */
import { useLayoutEffect, useState } from 'preact/hooks';
import type { HeldCharm, Note, Offer, Would } from '../../app/view.ts';
import type { CharmId } from '../../game/types.ts';
import { focusFirst, guardNav } from '../nav.ts';
import { Pills } from './Hud.tsx';
import { RarityMark } from './Rarity.tsx';

export interface DraftProps {
  cards: readonly Offer[];
  /** The charms held this visit. */
  held: readonly HeldCharm[];
  rerolls: number;
  /** The tutorial card about charms, the first time. */
  tip: Note | null;
  /** Leave off the rarity and the story line, while they are one thing too many. */
  plain?: boolean;
  onTake: (id: CharmId, drop?: CharmId) => void;
  onSkip: () => void;
  onReroll: () => void;
  onPause: () => void;
}

/**
 * What the card would have made of the line just woven. A sum that stands still would make a charm
 * look useless, so it isn't shown: `pays` says when the charm does pay instead.
 */
function Proof({
  would,
  swapped = false,
  pays,
}: {
  would: Would | null;
  swapped?: boolean;
  pays?: string;
}) {
  if (!would || would.from === would.to) {
    return pays ? <span class="card-proof">{pays}</span> : null;
  }
  const { from, to } = would;
  return (
    <span class={to > from ? 'card-proof up' : 'card-proof'}>
      {swapped ? 'Last line, best swap:' : 'Your last line:'}{' '}
      <b>
        {from.toLocaleString('en-GB')} → {to.toLocaleString('en-GB')}
      </b>
    </span>
  );
}

export function Draft(props: DraftProps) {
  const { cards, held, rerolls, tip, plain, onTake, onSkip, onReroll, onPause } = props;
  /** With five held: the card picked, while the player says what makes way for it. */
  const [chosen, setChosen] = useState<Offer | null>(null);
  const full = cards.some((c) => c.swaps.length > 0);
  // Before the next key can arrive: a highlight set a frame late would swallow the first move.
  useLayoutEffect(() => {
    guardNav(600);
    focusFirst();
  }, [cards, chosen]);

  let about = 'Yours until you rest. Next visit starts a new set.';
  if (full) about = 'Five is all you can hold. Swap one in, or keep your five.';
  if (tip) about = tip.text;

  return (
    <div
      class="overlay"
      data-nav-scope
      role="dialog"
      aria-modal="true"
      aria-labelledby="draft-title"
    >
      <div class="draft">
        <h2 id="draft-title">{chosen ? `Which makes way?` : 'Pick a charm'}</h2>
        <p class="muted">
          {chosen ? `${chosen.charm.name} comes in. ${chosen.charm.text}` : about}
        </p>
        {chosen ? (
          <div class="draft-swaps">
            {chosen.swaps.map(({ id, would }) => {
              const out = held.find((c) => c.id === id);
              return (
                <button
                  key={id}
                  type="button"
                  class="panel swap-card"
                  data-nav
                  onClick={() => onTake(chosen.charm.id, id)}
                >
                  <strong>{out?.name}</strong>
                  <span>{out?.text}</span>
                  <Proof would={would} />
                </button>
              );
            })}
          </div>
        ) : (
          <div class="draft-cards">
            {cards.map((offer) => {
              const c = offer.charm;
              return (
                <button
                  key={c.id}
                  type="button"
                  class={`panel charm-card ${c.rarity}`}
                  data-nav
                  onClick={() => (full ? setChosen(offer) : onTake(c.id))}
                >
                  {!plain && <RarityMark rarity={c.rarity} />}
                  <strong>{c.name}</strong>
                  <span class="card-rule">{c.text}</span>
                  {!plain && <em class="muted">{c.flavor}</em>}
                  <Proof would={offer.would} swapped={full} pays={c.pays} />
                  {c.adds === 'tension' && (
                    <span class="card-grows">Tension adds up all crossing.</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {!chosen && held.length > 0 && (
          <div class="draft-held">
            <span class="muted">You have</span>
            <Pills charms={held} />
          </div>
        )}
        {chosen && (
          <button type="button" class="btn" data-nav onClick={() => setChosen(null)}>
            Back to the three
          </button>
        )}
        {!chosen && full && (
          <button type="button" class="btn" data-nav onClick={onSkip}>
            Keep my five
          </button>
        )}
        {!chosen && rerolls > 0 && (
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
