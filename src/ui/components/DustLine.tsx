/** Dust just earned and dust saved, so that neither is taken for the other, and what it now buys. */
import type { GameSave } from '../../game/types.ts';
import { Dust } from './Dust.tsx';

interface DustLineProps {
  /** From the crossing just ended, or the last one. */
  earned: number | null;
  game: GameSave;
  /** A thing within reach for the first time. */
  buy: string | null;
}

export function DustLine({ earned, game, buy }: DustLineProps) {
  return (
    <p class="dust-line">
      {/* No sums of dust until the Market has said what it is. */}
      {game.tips.includes('tut-dust') ? (
        <strong>
          {earned !== null && `+${earned.toLocaleString('en-GB')} dust, `}
          <Dust amount={game.dust} label={earned === null} /> saved.
        </strong>
      ) : (
        <span>Moths you catch leave dust, to spend at the Market.</span>
      )}
      {buy && <span> Enough now for {buy}.</span>}
    </p>
  );
}
