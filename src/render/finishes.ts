/** The dyes the shuttle is wearing. */
import { FINISHES } from '../game/shop.ts';
import type { GameSave } from '../game/types.ts';
import { DYE } from './palette.ts';

export interface Worn {
  sail: number[];
  hull: number[];
  thread: number[];
}

export function wornColors(worn: GameSave['worn']): Worn {
  const colors = (id: string, fallback: number[]): number[] => {
    const found = FINISHES.find((f) => f.id === id)?.colors;
    return found?.length ? [...found] : fallback;
  };
  return {
    sail: colors(worn.sail, [DYE.linen, 0xd8ccb0]),
    hull: colors(worn.hull, [DYE.oakDark, DYE.oak]),
    thread: colors(worn.thread, [DYE.linen]),
  };
}
