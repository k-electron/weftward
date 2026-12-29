/** The guardian's tie: a cord to the isle with one glowing knot per thing still to show. */
import { Container, Sprite } from 'pixi.js';
import type { Requirement } from '../../core/types.ts';
import { clamp, easeOut } from '../math.ts';
import type { Textures } from '../textures.ts';
import type { Dust } from './dust.ts';
import type { Point2 } from './needles.ts';
import { yarn } from './rope.ts';

const SPARE = 12;

export interface Tether {
  node: Container;
  /** Starts again with one knot for each requirement; the ones already met are left undone. */
  tie(requirements: readonly Pick<Requirement, 'id' | 'met'>[]): void;
  /** Undoes the knot for a requirement; ties it again if it is no longer met. */
  knot(id: string, met: boolean): void;
  /** Undoes whatever is left, one after another. */
  release(): void;
  update(
    dt: number,
    time: number,
    from: Point2,
    to: Point2,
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
    return { sprite, id: null, undone: null };
  });
  let count = 0;
  let parted = 0;
  /** A knot has come undone while watched, so an empty cord may part. */
  let freed = false;

  const tied = () => knots.slice(0, count).filter((k) => k.undone === null);

  return {
    node,

    tie(requirements) {
      count = Math.min(SPARE, requirements.length);
      parted = 0;
      freed = false;
      for (const [i, k] of knots.entries()) {
        const requirement = requirements[i];
        k.id = requirement?.id ?? null;
        // Long enough ago that it has finished flying apart.
        k.undone = requirement?.met ? 1 : null;
        k.sprite.visible = i < count && !requirement?.met;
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
      freed = true;
    },

    release() {
      freed = true;
      for (const [i, k] of tied().entries()) k.undone = -0.22 * i;
    },

    update(dt, time, from, to, u, dust, still) {
      const slack = freed && tied().length === 0;
      parted = slack ? parted + dt : 0;
      const sag = 34 * u + (still ? 0 : Math.sin(time * 0.8) * 4 * u);
      const cx = (from.x + to.x) / 2 + sag;
      const cy = (from.y + to.y) / 2 + sag * 0.6;
      // Once every knot is gone the cord parts in the middle and hangs from both ends.
      const gap = clamp(parted / 0.9);
      cord.lay(from.x, from.y, cx, cy + gap * 60 * u, to.x, to.y, 0, gap > 0 ? 0.5 - gap * 0.3 : 1);
      loose.node.visible = gap > 0;
      if (gap > 0) loose.lay(from.x, from.y, cx, cy + gap * 80 * u, to.x, to.y, 0.5 + gap * 0.3, 1);
      cord.node.alpha = loose.node.alpha = 1 - clamp((parted - 0.7) / 1.1);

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
        s.rotation = i * 1.3;
        s.scale.set(u * 0.8 + 0.15 + (still ? 0 : Math.sin(time * 2 + i * 2) * 0.03));
        if (k.undone === null) continue;
        const before = k.undone;
        k.undone += dt;
        if (k.undone < 0) continue;
        if (before <= 0) dust.puff(s.x, s.y, 12, 0xf2d586, false);
        const p = easeOut(k.undone / 0.7);
        s.scale.set((u * 0.8 + 0.15) * (1 + p * 1.6));
        s.rotation += p * 2.6;
        s.y += p * p * 50 * u;
        s.alpha = 1 - p;
        s.visible = p < 1;
      }
    },
  };
}
