/** What the rest of the app may ask of the canvas. Implemented by `createStage` in ./stage.ts. */
import type { Settings } from '../app/profile.ts';
import type { Requirement } from '../core/types.ts';
import type { GameEvent, GameSave } from '../game/types.ts';

export type StageScene =
  | { name: 'title' }
  /** The home isle in 3D, with what has been built, and the mended sky so far. */
  | {
      name: 'homerow';
      town: string[];
      passed: number[];
      stars: Record<number, number>;
      level: number;
      worn: GameSave['worn'];
    }
  /** A crossing to one isle. `mended` 0..1 is how much sky was already woven when it started. */
  | {
      name: 'crossing';
      level: number;
      mended: number;
      worn: GameSave['worn'];
      seed: number;
      /** The guardian's ties, one for each thing the level asks for. */
      knots: readonly Pick<Requirement, 'id' | 'met'>[];
    }
  /** Dim, almost still cloth behind reading screens. */
  | { name: 'quiet' };

export interface StageApi {
  readonly backend: 'webgpu' | 'webgl' | 'none';
  setScene(scene: StageScene): void;
  handle(events: readonly GameEvent[]): void;
  /** Screen position (CSS px) of the letter at `index` in the current line, so needles leave the words. */
  setAnchors(at: (index: number) => { x: number; y: number } | null): void;
  configure(settings: Settings): void;
  /** Isle highlighted on the map, 1..10, or null. */
  focusIsle(level: number | null): void;
  destroy(): void;
}
