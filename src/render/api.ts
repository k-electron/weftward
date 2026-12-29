/** What the rest of the app may ask of the canvas. Implemented by `createStage` in ./stage.ts. */
import type { Settings } from '../app/profile.ts';
import type { Requirement } from '../core/types.ts';
import type { GameEvent, GameSave } from '../game/types.ts';

/** How long the guardian's farewell takes, from `guardianLeaves` to the finished cloth. */
export const LEAVE_MS = 3200;
/** The same with reduced motion, where it is a fade. */
export const LEAVE_MS_REDUCED = 2000;
/** How long the finale takes before it settles and holds. */
export const FINALE_MS = 8000;

export type StageScene =
  | { name: 'title' }
  /** The home isle in 3D, with what has been built, and the mended sky so far. */
  | {
      name: 'homerow';
      town: string[];
      /** Keys that have held up after a rest, 0..9: a lantern in town for each. */
      kept?: number;
      passed: number[];
      /** Null until stars mean something to the player: none are drawn. */
      stars: Record<number, number> | null;
      level: number;
      worn: GameSave['worn'];
      /** Phase 1 is done: every patch of the sky stays woven, whatever is still adrift. */
      whole?: boolean;
      /**
       * Play the finale: the ten patches light one after another (FINALE_MS), then hold, with the
       * town in the middle. The next 'homerow' scene without it eases back to the usual framing.
       */
      finale?: boolean;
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
  /**
   * On the 'homerow' scene: bring the Weftward large into the space right of the shipyard panel,
   * wearing the finish `preview` (a finish id) if given. Null puts her back at her mooring.
   */
  shipyard?(look: { preview: string | null } | null): void;
  /** A guardian's picture as a PNG data URL (transparent ground), or null without a canvas. */
  portrait?(level: number): Promise<string | null>;
  /** A building's picture, in the same form. */
  picture?(piece: string): Promise<string | null>;
  destroy(): void;
}
