/** The guardian's tie: a cord to the isle with one glowing knot per thing still to show. */
import { Container, Sprite } from 'pixi.js';
import type { Requirement } from '../../core/types.ts';
import { clamp, damp, easeOut, ramp } from '../math.ts';
import type { Textures } from '../textures.ts';
import type { Dust } from './dust.ts';
import type { Point2 } from './needles.ts';
import { yarn } from './rope.ts';

const SPARE = 12;
/** Seconds between one knot and the next snapping, and when the cord parts, once released. */
const SNAP_GAP = 0.13;
export const CUT_AT = 0.7;

export interface Tether {
  node: Container;
  /** Starts again with one knot for each requirement; the ones already met are left undone. */
  tie(requirements: readonly Pick<Requirement, 'id' | 'met'>[]): void;
  /** Loosens the knot for a requirement; ties it again if it is no longer met. */
  knot(id: string, met: boolean): void;
  /**
   * Snaps every knot one after another and then cuts the cord. Only this cuts it: with every knot
   * loose it just hangs slack.
   */
  release(): void;
  /** The cord runs from the guardian to its stake, pulled out towards `bow`. */
  update(
    dt: number,
    time: number,
    from: Point2,
    to: Point2,
    bow: Point2,
    u: number,
    dust: Dust,
    still: boolean,
  ): void;
}

interface Knot {
  sprite: Sprite;
  id: string | null;
  /** -1 tied, else seconds since it started to come undone (negative start = waiting). */
  undone: number | null;
  /** Was already hanging loose when the cord was released. */
  slack: boolean;
}

export function createTether(textures: Textures): Tether {
  const node = new Container();
  const cord = yarn(textures.thread, 3.4, 0xc9a45a, 24);
  const loose = yarn(textures.thread, 3, 0xc9a45a, 14);
  node.addChild(cord.node, loose.node);
  const knots: Knot[] = Array.from({ length: SPARE }, () => {
    const sprite = new Sprite(textures.knot);
    sprite.anchor.set(0.5);
    node.addChild(sprite);
    return { sprite, id: null, undone: null, slack: false };
  });
  let count = 0;
  let parted = 0;
  /** Seconds since release, or -1 while the cord still holds. */
  let released = -1;
  /** 0 the cord is taut .. 1 every knot is loose. */
  let droop = 0;

  /** A knot that has come loose but cannot fall away while the guardian holds the cord. */
  function hang(k: Knot, i: number, time: number, u: number, still: boolean, shown: number) {
    const swing = still ? 0 : Math.sin(time * 1.6 + i * 2.3);
    k.sprite.position.x += swing * 2.5 * u;
    k.sprite.position.y += 11 * u;
    k.sprite.rotation = i * 1.3 + swing * 0.35;
    k.sprite.scale.set((u * 0.8 + 0.15) * 0.62);
    k.sprite.tint = 0xa89a80;
    k.sprite.alpha = 0.55 * shown;
    k.sprite.visible = i < count && shown > 0;
  }

  const tied = () => knots.slice(0, count).filter((k) => k.undone === null);

  return {
    node,

    tie(requirements) {
      count = Math.min(SPARE, requirements.length);
      parted = 0;
      released = -1;
      droop = 0;
      for (const [i, k] of knots.entries()) {
        const requirement = requirements[i];
        k.id = requirement?.id ?? null;
        // Long enough ago that it has finished flying apart.
        k.undone = requirement?.met ? 1 : null;
        k.slack = false;
        k.sprite.visible = i < count;
      }
    },

    knot(id, met) {
      const known = knots.slice(0, count).find((k) => k.id === id);
      if (!met) {
        if (known) known.undone = null;
        return;
      }
      let target = known ?? tied().find((k) => k.id === null);
      if (!target && count < SPARE) target = knots[count++];
      if (!target || target.undone !== null) return;
      target.id = id;
      target.undone = 0;
    },

    release() {
      released = 0;
      const gap = Math.min(SNAP_GAP, (CUT_AT - 0.1) / Math.max(1, count - 1));
      for (const [i, k] of knots.slice(0, count).entries()) {
        k.slack = k.undone !== null;
        k.undone = -gap * i;
      }
    },

    update(dt, time, from, to, bow, u, dust, still) {
      if (released >= 0) released += dt;
      const cut = released >= CUT_AT;
      if (cut && parted === 0 && !still) {
        dust.puff(
          (from.x + 2 * bow.x + to.x) / 4,
          (from.y + 2 * bow.y + to.y) / 4,
          18,
          0xfbe8b0,
          false,
          1.4,
        );
      }
      parted = cut ? parted + dt : 0;
      const allLoose = count > 0 && tied().length === 0;
      droop = still ? Number(allLoose) : damp(droop, Number(allLoose), 3, dt);
      const sway = still ? 0 : Math.sin(time * 0.8) * (4 + droop * 5) * u;
      const cx = bow.x + sway - droop * 6 * u;
      const cy = bow.y + sway * 0.6 + droop * 26 * u;
      // Once every knot is gone the cord parts in the middle and hangs from both ends.
      const gap = still ? 0 : clamp(parted / 0.5);
      cord.lay(from.x, from.y, cx, cy + gap * 60 * u, to.x, to.y, 0, gap > 0 ? 0.5 - gap * 0.3 : 1);
      loose.node.visible = gap > 0;
      if (gap > 0) loose.lay(from.x, from.y, cx, cy + gap * 80 * u, to.x, to.y, 0.5 + gap * 0.3, 1);
      cord.node.alpha = loose.node.alpha = 1 - clamp((parted - (still ? 0 : 0.35)) / 0.7);

      for (let i = 0; i < count; i++) {
        const k = knots[i] as Knot;
        const s = k.sprite;
        const t = (i + 1) / (count + 1);
        const v = 1 - t;
        s.position.set(
          v * v * from.x + 2 * v * t * cx + t * t * to.x,
          v * v * from.y + 2 * v * t * cy + t * t * to.y,
        );
        s.visible = true;
        s.alpha = 1;
        s.tint = 0xffffff;
        s.rotation = i * 1.3;
        s.scale.set(u * 0.8 + 0.15 + (still ? 0 : Math.sin(time * 2 + i * 2) * 0.03));
        if (k.undone === null) continue;
        const before = k.undone;
        k.undone += dt;
        if (k.undone < 0) {
          if (k.slack) hang(k, i, time, u, still, 1);
          continue;
        }
        if (before <= 0) dust.puff(s.x, s.y, 12, 0xf2d586, false);
        if (released < 0 && k.undone >= 0.6) {
          hang(k, i, time, u, still, ramp(k.undone, 0.6, 1));
          continue;
        }
        const p = easeOut(k.undone / 0.6);
        const fly = still ? 0 : p;
        s.scale.set((u * 0.8 + 0.15) * (1 + fly * 1.6));
        s.rotation += fly * 2.6;
        s.y += fly * fly * 50 * u;
        s.alpha = 1 - p;
        s.visible = p < 1;
      }
    },
  };
}
