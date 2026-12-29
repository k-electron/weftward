/** A floating isle: a mossy top, rock tapering below it, and the loose threads it came away with. */
import { rng } from '../math.ts';
import { type MeshBuilder, meshBuilder, type V3 } from '../mesh-builder.ts';
import { DYE, mix } from '../palette.ts';

/** `home` is the big town isle, `far` the small ones hanging in Homerow's sky. */
export type Detail = 'home' | 'main' | 'far';

export interface Rock {
  /** Where the middle of the top sits, and how far the top reaches across and front to back. */
  at?: V3;
  rx?: number;
  rz?: number;
  /** How far the rock hangs below its top, as a share of the usual. */
  depth?: number;
  /** Radius and height of each ring from the tip upwards, the last one the rim. */
  layers?: [number, number][];
  stones?: number[];
  turf?: number;
}

/** The second green (or other) speckled through the turf. */
const gleam = (turf: number) => (turf === DYE.moss ? DYE.verdigris : DYE.linen);

const LAYERS: [number, number][] = [
  [0.02, -1.25],
  [0.2, -0.98],
  [0.36, -0.7],
  [0.55, -0.55],
  [0.78, -0.3],
  [0.93, -0.16],
  [1.04, -0.05],
  [1, 0],
];

const STONES = [DYE.stoneDark, 0x55495a, DYE.stone, 0x6e5a58, DYE.oakDark, DYE.walnut];

/** One lump of rock with turf on top, added to `b`. */
export function addRock(b: MeshBuilder, rand: () => number, detail: Detail, rock: Rock = {}): void {
  const {
    at = [0, 0, 0],
    rx = 1,
    rz = 0.62,
    depth = 1,
    layers = LAYERS,
    stones = STONES,
    turf = DYE.moss,
  } = rock;
  const lump = meshBuilder();
  const sides = detail === 'far' ? 10 : 24;
  const jitter = Array.from({ length: sides }, () => 0.86 + rand() * 0.28);
  const rim = layers.length - 2;
  lump.lathe(
    layers,
    sides,
    (ring, side) => {
      if (ring >= rim) return mix(turf, DYE.mossDark, rand() * 0.4);
      const base = stones[Math.min(ring, stones.length - 1)] as number;
      return mix(base, side % 2 ? DYE.walnut : DYE.stone, rand() * 0.22);
    },
    {},
    (ring, side) => (jitter[side] as number) * (ring >= rim ? 1 : 0.85 + rand() * 0.3),
  );
  // Turf, domed a little so the top catches light.
  lump.lathe(
    [
      [1, 0],
      [0.7, 0.055],
      [0.35, 0.085],
      [0.001, 0.09],
    ],
    sides,
    () => mix(mix(turf, gleam(turf), rand() * 0.4), DYE.mossDark, rand() * 0.4),
    {},
    (ring, side) => (ring === 0 ? (jitter[side] as number) : 0.93 + rand() * 0.14),
  );
  b.add(lump, [rx, depth, rz], [at[0], at[1], at[2]]);
}

/** Tufts of grass on an elliptical top, and frayed threads trailing from underneath. */
export function addTrimmings(
  b: MeshBuilder,
  rand: () => number,
  detail: Detail,
  rock: Rock = {},
  dyes: readonly number[] = [DYE.linen, DYE.woad, DYE.weld, DYE.linen, DYE.madder],
): void {
  const { at = [0, 0, 0], rx = 1, rz = 0.62, depth = 1, turf = DYE.moss } = rock;
  const tufts = detail === 'far' ? 4 : 40;
  for (let i = 0; i < tufts; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.45 + Math.sqrt(rand()) * 0.5;
    const p: V3 = [at[0] + Math.cos(a) * r * rx, at[1] + 0.04, at[2] + Math.sin(a) * r * rz];
    const h = 0.04 + rand() * 0.05;
    const green = mix(turf, DYE.weld, rand() * 0.3);
    for (const lean of [-0.6, 0, 0.6]) {
      b.tri(
        [p[0] - 0.008, p[1], p[2]],
        [p[0] + 0.008, p[1], p[2]],
        [p[0] + lean * h, p[1] + h, p[2]],
        green,
      );
    }
  }
  const strands = detail === 'far' ? 3 : 12;
  // The home isle is drawn three times the size, so its threads are spun finer.
  const gauge = detail === 'home' ? 0.4 : 1;
  for (let i = 0; i < strands; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.2 + rand() * 0.6;
    const x = at[0] + Math.cos(a) * r * rx;
    const z = at[2] + Math.sin(a) * r * rz;
    const top = at[1] + (-1.0 + r * 0.95) * depth;
    const length = 0.25 + rand() * 0.55;
    const sway = (rand() - 0.5) * 0.25;
    b.tube(
      [
        [x, top, z],
        [x + sway * 0.4, top - length * 0.5, z],
        [x + sway, top - length, z],
      ],
      [0.012 * gauge, 0.008 * gauge, 0.002 * gauge],
      dyes[i % dyes.length] as number,
      3,
    );
  }
}

/** A plain isle: top radius 1 at y = 0, flattened front to back. */
export function buildIsle(seed: number, detail: Detail = 'main'): MeshBuilder {
  const rand = rng(seed);
  const b = meshBuilder();
  addRock(b, rand, detail);
  addTrimmings(b, rand, detail);
  return b;
}
