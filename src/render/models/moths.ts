/** The swarm, instanced: three slots (body, two wings) per moth in one batched node. */
import {
  BatchedMesh3D,
  type Geometry3D,
  Matrix4,
  Quaternion,
  RenderPassBit,
  Vector3,
} from '@pixi/3d';
import type { Moth, MothKind } from '../../game/types.ts';
import { type Frame, mothSpot, type Spot, worldPerPx } from '../layout.ts';
import { clamp, damp, easeOut, rng } from '../math.ts';
import { meshBuilder, type V3 } from '../mesh-builder.ts';
import { DYE, mix } from '../palette.ts';
import type { World } from '../world.ts';

const POOL = 96;
/** One press brings the swarm this much closer (the game's own step). */
const BEAT = 1 / 90;

interface Flyer {
  id: number;
  kind: MothKind;
  hp: number;
  x: number;
  y: number;
  /** Where the game says it is, and where it is drawn. */
  z: number;
  drawn: number;
  phase: number;
  age: number;
  /** Seconds until it bursts, once caught. */
  doom: number;
  dust: number;
  /** Seconds since it gave up, or -1. */
  leaving: number;
  /** Seconds since it burst, or -1. */
  popping: number;
  flinch: number;
  spot: Spot;
}

export interface Moths {
  node: BatchedMesh3D;
  spawn(wave: readonly Moth[]): void;
  /** One press: everything comes a beat closer. */
  beat(): void;
  /** The moths the game will hit next: nearest first. */
  nearest(n: number): { id: number; spot: Spot }[];
  hit(id: number): void;
  fell(id: number, dust: number, delay: number): void;
  leave(ids: readonly number[] | 'all'): void;
  /** Catches every moth left, left to right across a screen `width` px wide, over `seconds`. */
  sweep(width: number, seconds: number): void;
  spotOf(id: number): Spot | null;
  update(dt: number, clock: number, f: Frame): void;
  clear(): void;
}

function wing(kind: MothKind): ReturnType<typeof meshBuilder> {
  const b = meshBuilder();
  const shapes: Record<MothKind, { fore: V3[]; hind: V3[]; a: number; b: number; spot: number }> = {
    nibbler: {
      fore: [
        [0.3, 0.42, 0],
        [0.82, 0.52, 0],
        [1, 0.3, 0],
        [0.74, 0.02, 0],
        [0.3, -0.04, 0],
      ],
      hind: [
        [0.5, -0.1, 0],
        [0.62, -0.36, 0],
        [0.34, -0.52, 0],
        [0.1, -0.36, 0],
      ],
      a: DYE.mothTaupe,
      b: 0x7a6a5e,
      spot: DYE.walnut,
    },
    duster: {
      fore: [
        [0.22, 0.56, 0],
        [0.7, 0.72, 0],
        [1.08, 0.58, 0],
        [1.02, 0.14, 0],
        [0.56, -0.02, 0],
      ],
      hind: [
        [0.66, -0.14, 0],
        [0.82, -0.5, 0],
        [0.56, -0.56, 0],
        [0.42, -0.78, 0],
        [0.12, -0.46, 0],
      ],
      a: DYE.mothPale,
      b: DYE.mothTaupe,
      spot: DYE.plum,
    },
    cocoon: { fore: [], hind: [], a: DYE.mothTaupe, b: DYE.mothTaupe, spot: DYE.walnut },
    lantern: {
      fore: [
        [0.28, 0.5, 0],
        [0.76, 0.66, 0],
        [1.02, 0.42, 0],
        [0.82, 0.05, 0],
        [0.36, -0.04, 0],
      ],
      hind: [
        [0.56, -0.12, 0],
        [0.64, -0.46, 0],
        [0.36, -0.6, 0],
        [0.1, -0.4, 0],
      ],
      a: 0xcfa35a,
      b: 0x8f5a46,
      spot: 0xffe3a0,
    },
  };
  const s = shapes[kind];
  if (s.fore.length === 0) return b;
  const root: V3 = [0.02, 0.02, 0];
  for (const [outline, color] of [
    [s.fore, s.a],
    [s.hind, s.b],
  ] as const) {
    for (let i = 0; i < outline.length - 1; i++) {
      const p = outline[i] as V3;
      const q = outline[i + 1] as V3;
      // Banded from the root out, like dyed felt.
      const mid = (v: V3): V3 => [v[0] * 0.64, v[1] * 0.64, 0];
      b.tri(root, mid(p), mid(q), mix(color, DYE.walnut, 0.28));
      b.quad(mid(p), p, q, mid(q), i % 2 ? color : mix(color, DYE.linen, 0.16));
      for (const z of [0.012, -0.012]) {
        b.tri(
          [p[0] * 0.93, p[1] * 0.93, z],
          [q[0] * 0.93, q[1] * 0.93, z],
          [p[0] * 0.8, p[1] * 0.8, z],
          s.spot,
        );
      }
    }
  }
  for (const z of [0.02, -0.02]) {
    b.tri([0.56, 0.3, z], [0.68, 0.2, z], [0.56, 0.1, z], s.spot);
    b.tri([0.56, 0.3, z], [0.56, 0.1, z], [0.44, 0.2, z], s.spot);
    b.tri([0.56, 0.24, z * 1.5], [0.61, 0.2, z * 1.5], [0.53, 0.18, z * 1.5], DYE.linen);
  }
  return b;
}

function body(kind: MothKind): ReturnType<typeof meshBuilder> {
  const b = meshBuilder();
  if (kind === 'cocoon') {
    b.ball([0.34, 0.6, 0.34], 0x9a8a74, {}, 9);
    for (let i = -2; i <= 2; i++) {
      const r = 0.34 * Math.sqrt(1 - (i * 0.2) ** 2) + 0.012;
      const ring = Array.from({ length: 11 }, (_, k): V3 => {
        const a = (k / 10) * Math.PI * 2;
        return [Math.cos(a) * r, i * 0.2 + Math.sin(a) * 0.07 * (i % 2 ? 1 : -1), Math.sin(a) * r];
      });
      b.tube(ring, 0.03, i % 2 ? DYE.linen : 0x6f604f, 4);
    }
    b.tube(
      [
        [0, 0.58, 0],
        [0.05, 0.95, 0],
      ],
      0.02,
      DYE.linen,
      3,
    );
    return b;
  }
  const fur = kind === 'lantern' ? 0x8f5a46 : kind === 'duster' ? 0xa89878 : 0x6f604f;
  b.ball([0.11, 0.17, 0.11], mix(fur, DYE.linen, 0.25), { at: [0, 0.1, 0.02] }, 7);
  const abdomen = kind === 'lantern' ? 0xffd477 : fur;
  b.ball([0.1, 0.26, 0.1], abdomen, { at: [0, -0.22, 0] }, 7);
  b.ball([0.085, 0.08, 0.085], fur, { at: [0, 0.3, 0.03] }, 6);
  for (const side of [1, -1]) {
    b.ball([0.035, 0.035, 0.035], DYE.walnut, { at: [side * 0.06, 0.32, 0.1] }, 5);
    b.tube(
      [
        [side * 0.03, 0.36, 0],
        [side * 0.14, 0.56, 0],
        [side * 0.3, 0.62, 0],
      ],
      0.016,
      mix(fur, DYE.linen, 0.3),
      3,
    );
  }
  return b;
}

export function createMoths(
  world: World,
  onBurst: (spot: Spot, dust: number) => void,
  /** Where a moth of the game's is on screen. */
  spotFor: typeof mothSpot = mothSpot,
): Moths {
  const kinds: MothKind[] = ['nibbler', 'duster', 'cocoon', 'lantern'];
  const shapes = new Map<MothKind, { body: Geometry3D; wing: Geometry3D }>();
  const blank = world.geometry(
    (() => {
      const b = meshBuilder();
      b.tri([0, 0, 0], [0.001, 0, 0], [0, 0.001, 0], DYE.walnut);
      return b;
    })(),
  );
  for (const kind of kinds) {
    const w = wing(kind);
    shapes.set(kind, {
      body: world.geometry(body(kind)),
      wing: kind === 'cocoon' ? blank : world.geometry(w),
    });
  }
  const node = new BatchedMesh3D({ size: POOL * 3 });
  const flat = world.material('glow');
  const hidden = new Matrix4().makeScale(0, 0, 0);
  const first = shapes.get('nibbler') as { body: Geometry3D; wing: Geometry3D };
  for (let i = 0; i < POOL * 3; i++) {
    node.setGeometryAt(i, i % 3 === 0 ? first.body : first.wing);
    node.setMaterialAt(i, flat);
    node.setMatrixAt(i, hidden);
    node.setPassesAt(i, RenderPassBit.OPAQUE);
    node.setVisibleAt(i, false);
  }

  const slots: (Flyer | null)[] = new Array(POOL).fill(null);
  const rand = rng(99);
  const m = new Matrix4();
  const at = new Vector3();
  const size = new Vector3();
  const roll = new Quaternion();
  const flap = new Quaternion();
  const turned = new Quaternion();
  const zAxis = { x: 0, y: 0, z: 1 };
  const yAxis = { x: 0, y: 1, z: 0 };

  const find = (id: number) => slots.find((s) => s?.id === id) ?? null;

  function release(i: number) {
    slots[i] = null;
    for (let k = 0; k < 3; k++) node.setVisibleAt(i * 3 + k, false);
  }

  return {
    node,

    spawn(wave) {
      for (const moth of wave) {
        const i = slots.indexOf(null);
        if (i < 0) return;
        const flyer: Flyer = {
          id: moth.id,
          kind: moth.kind,
          hp: moth.hp,
          x: moth.x,
          y: moth.y,
          z: moth.z,
          drawn: moth.z,
          phase: rand() * 6.28,
          age: -rand() * 0.6,
          doom: -1,
          dust: 0,
          popping: -1,
          leaving: -1,
          flinch: 0,
          spot: { x: 0, y: 0, size: 0, depth: 10 },
        };
        slots[i] = flyer;
        const shape = shapes.get(moth.kind) as { body: Geometry3D; wing: Geometry3D };
        node.setGeometryAt(i * 3, shape.body);
        node.setGeometryAt(i * 3 + 1, shape.wing);
        node.setGeometryAt(i * 3 + 2, shape.wing);
      }
    },

    beat() {
      for (const f of slots) if (f && f.doom < 0) f.z = Math.max(0, f.z - BEAT);
    },

    nearest(n) {
      return slots
        .filter((f): f is Flyer => f !== null && f.hp > 0 && f.leaving < 0)
        .sort((a, b) => a.z - b.z || a.id - b.id)
        .slice(0, n);
    },

    hit(id) {
      const f = find(id);
      if (!f) return;
      f.hp -= 1;
      f.flinch = 1;
    },

    fell(id, dust, delay) {
      const f = find(id);
      if (!f) return;
      f.hp = 0;
      f.dust = dust;
      f.doom = delay;
    },

    leave(ids) {
      for (const f of slots) {
        if (f && f.leaving < 0 && (ids === 'all' || ids.includes(f.id))) f.leaving = 0;
      }
    },

    sweep(width, seconds) {
      for (const f of slots) {
        if (!f || f.leaving >= 0) continue;
        f.hp = 0;
        f.doom = seconds * (0.15 + 0.85 * clamp(f.spot.x / width));
      }
    },

    spotOf: (id) => find(id)?.spot ?? null,

    update(dt, clock, frame) {
      for (let i = 0; i < POOL; i++) {
        const f = slots[i];
        if (!f) continue;
        f.age += dt;
        f.drawn = damp(f.drawn, f.z, 7, dt);
        f.flinch = Math.max(0, f.flinch - dt * 5);
        const born = easeOut(clamp(f.age / 0.5));
        const spot = spotFor(f.x, f.y, f.drawn, frame, f.spot);
        // Each moth bobs on its own little loop, on swarm time: still when you are still.
        spot.x += Math.sin(clock * 1.3 + f.phase * 3) * 9 * frame.u;
        spot.y += Math.sin(clock * 2.1 + f.phase) * 7 * frame.u;
        let shrink = 1;
        if (f.leaving >= 0) {
          // Off up and away from the isle, in no hurry, and nothing is said.
          f.leaving += dt;
          spot.x -= f.leaving * 90 * frame.u;
          spot.y -= f.leaving * 70 * frame.u;
          shrink = 1 - clamp(f.leaving / 1.3);
          if (shrink <= 0) {
            release(i);
            continue;
          }
        }
        if (f.doom >= 0) {
          f.doom -= dt;
          if (f.doom <= 0) {
            f.doom = -1;
            f.popping = 0;
            onBurst(spot, f.dust);
          }
        }
        if (f.popping >= 0) {
          // It swells for an instant as it bursts.
          f.popping += dt;
          shrink = 1 + f.popping * 5;
          if (f.popping > 0.09) {
            release(i);
            continue;
          }
        }
        const scale =
          (spot.size / 2) *
          (f.kind === 'lantern' || f.kind === 'cocoon' ? 1.12 : f.kind === 'duster' ? 1.08 : 1);
        const k = scale * born * shrink * (1 - f.flinch * 0.25) * worldPerPx(spot.depth, frame.h);
        const pos = world.at(spot.x, spot.y, spot.depth, frame);
        at.x = pos.x;
        at.y = pos.y;
        at.z = pos.z;
        size.x = size.y = size.z = k;
        roll.setFromAxisAngle(
          zAxis,
          Math.sin(clock * 0.9 + f.phase) * 0.25 - f.x * 0.18 + f.flinch * 0.6,
        );
        m.compose(at, roll, size);
        node.setMatrixAt(i * 3, m);
        node.setVisibleAt(i * 3, born > 0);
        const beatAngle = 0.25 + Math.sin(clock * 11 + f.phase) * 0.75;
        for (let side = 0; side < 2; side++) {
          flap.setFromAxisAngle(yAxis, side === 0 ? -beatAngle : Math.PI + beatAngle);
          turned.copyFrom(roll);
          turned.multiply(flap);
          m.compose(at, turned, size);
          node.setMatrixAt(i * 3 + 1 + side, m);
          node.setVisibleAt(i * 3 + 1 + side, born > 0 && f.kind !== 'cocoon');
        }
      }
    },

    clear() {
      for (let i = 0; i < POOL; i++) if (slots[i]) release(i);
    },
  };
}
