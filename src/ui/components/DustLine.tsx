/** Dust just earned and dust saved, so that neither is taken for the other, and what it buys. */
import type { LearnerRecord } from '../../core/types.ts';
import type { GameSave } from '../../game/types.ts';
import { Dust } from './Dust.tsx';
import { nextBuy } from './nextBuy.ts';

const number = (n: number): string => n.toLocaleString('en-GB');

interface DustLineProps {
  /** From the crossing just ended, or the last one. */
  earned: number | null;
  game: GameSave;
  learner: LearnerRecord;
}

export function DustLine({ earned, game, learner }: DustLineProps) {
  const buy = nextBuy(game, learner);
  return (
    <p class="dust-line">
      <strong>
        {earned !== null && `+${number(earned)}, `}
        <Dust amount={game.dust} label={false} /> saved
      </strong>
      {buy && <span> {buy}</span>}
    </p>
  );
}
