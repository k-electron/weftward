/** Rarity by shape and word, so colour is never the only signal. */
import type { Rarity } from '../../game/types.ts';

const SHAPE: Record<Rarity, string> = {
  common: 'M12 5a7 7 0 1 0 .01 0z',
  fine: 'M12 3l9 9l-9 9l-9-9z',
  rare: 'M12 2l10 18H2z',
  storied: 'M12 1.5l3 7l7.5.6l-5.7 5l1.8 7.4L12 17.5l-6.6 4l1.8-7.4l-5.7-5l7.5-.6z',
};

export function RarityMark({ rarity }: { rarity: Rarity }) {
  return (
    <span class={`rarity ${rarity}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={SHAPE[rarity]} />
      </svg>
      {rarity}
    </span>
  );
}
