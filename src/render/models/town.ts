/**
 * Homerow: eight little houses in a row, the long common, and whatever has been built. Units are the
 * isle's own (its top has radius 1), y up, +z towards the player.
 */
import { rng } from '../math.ts';
import { type MeshBuilder, meshBuilder, type V3 } from '../mesh-builder.ts';
import { DYE, mix } from '../palette.ts';

export interface Town {
  solid: MeshBuilder;
  /** Lit windows and lamps: drawn unlit so they glow. */
  glow: MeshBuilder;
  /** Where the windows and lamps are. */
  lamps: V3[];
}

const WARM = 0xffcf73;

function ground(x: number, z: number): number {
  return 0.075 * Math.max(0, 1 - x * x - (z / 0.62) ** 2);
}

function pane(t: Town, size: V3, color: number, place: { at: V3 }): void {
  t.glow.box(size, color, place);
  t.lamps.push(place.at);
}

function gable(t: Town, at: V3, w: number, h: number, d: number, wall: number, roof: number): void {
  const [x, y, z] = at;
  const b = t.solid;
  b.box([w, h, d], wall, { at: [x, y + h / 2, z] });
  const eave = y + h;
  const top = eave + w * 0.62;
  const o = w * 0.64;
  const e = d * 0.62;
  const mid: V3 = [x, eave, z];
  b.quad([x - o, eave, z + e], [x, top, z + e], [x, top, z - e], [x - o, eave, z - e], roof, mid);
  b.quad(
    [x + o, eave, z + e],
    [x, top, z + e],
    [x, top, z - e],
    [x + o, eave, z - e],
    mix(roof, DYE.walnut, 0.22),
    mid,
  );
  for (const s of [e, -e]) {
    b.tri(
      [x - w / 2, eave, z + s * 0.82],
      [x + w / 2, eave, z + s * 0.82],
      [x, top - 0.012, z + s * 0.82],
      wall,
      mid,
    );
  }
  // Ridge stitches.
  for (let k = -2; k <= 2; k++) {
    b.box([0.02, 0.007, 0.012], DYE.linen, {
      at: [x, top + 0.002, z + (k / 2.5) * e],
      turn: [0, 0.6, 0],
    });
  }
}

function door(t: Town, x: number, y: number, z: number, lit: boolean): void {
  t.solid.box([0.028, 0.048, 0.008], DYE.walnut, { at: [x, y + 0.024, z] });
  if (lit) pane(t, [0.02, 0.022, 0.008], WARM, { at: [x, y + 0.072, z] });
}

const TALL = [0.075, 0.1, 0.15, 0.115, 0.115, 0.15, 0.1, 0.075];
const ROOF_XS = [-0.6, -0.45, -0.3, -0.14, 0.14, 0.3, 0.45, 0.6];
const width = (i: number): number => (i === 0 || i === 7 ? 0.085 : 0.105);
/** The ridge of the `i`th house above its ground, as `gable` builds it. */
const houseTop = (i: number): number => (TALL[i] as number) + width(i) * 0.62;

/** The eight houses. F and J carry the bump you can feel in the dark. */
function houses(t: Town): void {
  const walls = [0xd9c9a6, 0xc7a47e, 0xbfc4c0, 0xd8b98a, 0xd8b98a, 0xbfc4c0, 0xc7a47e, 0xd9c9a6];
  const roofs = [
    0x7a4a5c,
    0x4f7d6d,
    0x3d6a8f,
    DYE.madder,
    DYE.madder,
    0x3d6a8f,
    0x4f7d6d,
    0x7a4a5c,
  ];
  for (let i = 0; i < 8; i++) {
    const x = ROOF_XS[i] as number;
    const z = 0.02;
    const y = ground(x, z);
    const w = width(i);
    const h = TALL[i] as number;
    gable(t, [x, y, z], w, h, 0.12, walls[i] as number, roofs[i] as number);
    door(t, x - 0.014, y, z + 0.062, true);
    pane(t, [0.022, 0.022, 0.008], WARM, { at: [x + 0.026, y + h * 0.66, z + 0.062] });
    if (i === 3 || i === 4) {
      t.solid.box([0.02, 0.07, 0.02], DYE.walnut, { at: [x + 0.03, y + h + 0.05, z] });
      t.solid.ball([0.022, 0.016, 0.022], DYE.weld, { at: [x + 0.03, y + h + 0.092, z] }, 6);
    }
    if (i === 1 || i === 6) {
      const ring = Array.from({ length: 13 }, (_, k): V3 => {
        const a = (k / 12) * Math.PI * 2;
        return [x - 0.012 + Math.cos(a) * 0.022, y + h * 0.82 + Math.sin(a) * 0.022, z + 0.064];
      });
      t.solid.tube(ring, 0.005, DYE.brass, 4);
    }
  }
}

/**
 * A line of lanterns over the roofs, one for each of the nine keys, lit once the key has held up
 * after a rest. It goes up with the first, so the town changes without anything being bought.
 */
function lanterns(t: Town, lit: number): void {
  if (lit <= 0) return;
  // The ends are posts; between them, the front of each roof.
  const roofs = ROOF_XS.map((x, i): V3 => [x, ground(x, 0.02) + houseTop(i) + 0.012, 0.1]);
  const posts = [-0.72, 0.72].map((x): V3 => [x, ground(x, 0.1) + 0.2, 0.1]);
  for (const [x, y, z] of posts) {
    t.solid.box([0.012, y - ground(x, z), 0.012], DYE.oakDark, {
      at: [x, (y + ground(x, z)) / 2, z],
    });
  }
  const line = [posts[0] as V3, ...roofs, posts[1] as V3];
  for (let i = 0; i < 9; i++) {
    const [ax, ay, az] = line[i] as V3;
    const [bx, by, bz] = line[i + 1] as V3;
    const at: V3 = [(ax + bx) / 2, (ay + by) / 2 - 0.022, (az + bz) / 2];
    const sag: V3 = [at[0], at[1] + 0.012, at[2]];
    t.solid.tube([[ax, ay, az], sag, [bx, by, bz]], 0.003, DYE.linen, 3);
    const size: V3 = [0.02, 0.026, 0.02];
    if (i < lit) {
      t.glow.ball(size, 0xffdc8a, { at }, 7);
      t.lamps.push(at);
    } else {
      t.solid.ball(size, DYE.walnut, { at }, 7);
    }
  }
}

/** The long common: the space bar, in thatch. */
function common(t: Town): void {
  const z = 0.27;
  const y = ground(0, z);
  const b = t.solid;
  b.box([0.66, 0.052, 0.11], 0xb89a74, { at: [0, y + 0.026, z] });
  const eave = y + 0.052;
  const top = eave + 0.065;
  const mid: V3 = [0, eave, z];
  const thatch = 0xa98a48;
  b.quad(
    [-0.36, eave, z + 0.08],
    [0.36, eave, z + 0.08],
    [0.3, top, z],
    [-0.3, top, z],
    thatch,
    mid,
  );
  b.quad(
    [-0.36, eave, z - 0.08],
    [0.36, eave, z - 0.08],
    [0.3, top, z],
    [-0.3, top, z],
    mix(thatch, DYE.walnut, 0.25),
    mid,
  );
  for (const s of [-1, 1]) {
    b.tri(
      [s * 0.36, eave, z + 0.08],
      [s * 0.36, eave, z - 0.08],
      [s * 0.3, top, z],
      mix(thatch, DYE.oakDark, 0.3),
      mid,
    );
  }
  b.tube(
    [
      [-0.3, top, z],
      [0.3, top, z],
    ],
    0.01,
    DYE.oakDark,
    4,
  );
  for (let k = -5; k <= 5; k++) {
    if (k % 2 === 0) door(t, k * 0.06, y, z + 0.057, false);
    else pane(t, [0.024, 0.02, 0.008], WARM, { at: [k * 0.06, y + 0.03, z + 0.057] });
  }
}

function tree(t: Town, x: number, z: number, size: number, leaf: number): void {
  const y = ground(x, z);
  t.solid.tube(
    [
      [x, y, z],
      [x + 0.006, y + size * 0.6, z],
    ],
    [0.014 * size * 12, 0.008 * size * 12],
    DYE.oakDark,
    5,
  );
  t.solid.ball([size * 0.42, size * 0.36, size * 0.42], leaf, { at: [x, y + size * 0.76, z] }, 7);
  t.solid.ball(
    [size * 0.28, size * 0.26, size * 0.28],
    mix(leaf, DYE.weld, 0.16),
    { at: [x - size * 0.22, y + size * 0.9, z + size * 0.14] },
    6,
  );
  t.solid.ball(
    [size * 0.26, size * 0.24, size * 0.26],
    mix(leaf, DYE.mossDark, 0.4),
    { at: [x + size * 0.26, y + size * 0.66, z + size * 0.1] },
    6,
  );
}

const PIECES: Record<string, (t: Town) => void> = {
  lamp(t) {
    // Tall and bright: it has to be seen to have been worth buying.
    const [x, z] = [0.04, 0.45];
    const y = ground(x, z);
    t.solid.tube(
      [
        [x, y, z],
        [x, y + 0.26, z],
      ],
      [0.018, 0.012],
      DYE.walnut,
    );
    t.solid.lathe(
      [
        [0.058, 0],
        [0.001, 0.044],
      ],
      6,
      DYE.walnut,
      { at: [x, y + 0.322, z] },
    );
    t.glow.ball([0.038, 0.045, 0.038], 0xffdc8a, { at: [x, y + 0.285, z] }, 9);
    // Twice, so its halo is twice as strong as a window's.
    t.lamps.push([x, y + 0.285, z], [x, y + 0.285, z]);
  },
  well(t) {
    const [x, z] = [-0.77, 0.07];
    const y = ground(x, z);
    t.solid.lathe(
      [
        [0.075, 0],
        [0.072, 0.06],
        [0.055, 0.062],
        [0.05, 0.02],
      ],
      9,
      (ring, side) => (ring === 0 && side % 2 ? DYE.stoneDark : DYE.stone),
      { at: [x, y, z] },
    );
    for (const s of [-1, 1])
      t.solid.box([0.012, 0.15, 0.012], DYE.oakDark, { at: [x + s * 0.062, y + 0.085, z] });
    t.solid.lathe(
      [
        [0.1, 0],
        [0.001, 0.06],
      ],
      4,
      0x55596a,
      { at: [x, y + 0.15, z], turn: [0, Math.PI / 4, 0] },
    );
    t.solid.ball([0.014, 0.018, 0.014], DYE.brass, { at: [x + 0.02, y + 0.09, z] }, 6);
  },
  'dye-vats'(t) {
    const dyes = [DYE.woad, DYE.weld, DYE.madder];
    for (let i = 0; i < 3; i++) {
      const x = 0.68 + i * 0.09 - (i === 1 ? 0.01 : 0);
      const z = 0.17 + (i === 1 ? 0.075 : 0);
      const y = ground(x, z);
      t.solid.lathe(
        [
          [0.034, 0],
          [0.047, 0.035],
          [0.042, 0.075],
        ],
        9,
        DYE.oak,
        { at: [x, y, z] },
      );
      t.solid.lathe(
        [
          [0.042, 0],
          [0.001, 0.004],
        ],
        9,
        dyes[i] as number,
        { at: [x, y + 0.072, z] },
      );
      t.solid.tube(
        [
          [x, y + 0.06, z],
          [x + 0.03, y + 0.14, z - 0.01],
        ],
        0.006,
        DYE.oakDark,
        4,
      );
    }
    // Skeins drying on a line.
    t.solid.tube(
      [
        [0.66, 0.16, 0.08],
        [0.92, 0.15, 0.08],
      ],
      0.003,
      DYE.linen,
      3,
    );
    for (const s of [0.67, 0.91])
      t.solid.box([0.008, 0.15, 0.008], DYE.oakDark, { at: [s, 0.09, 0.08] });
    for (let i = 0; i < 3; i++) {
      t.solid.box([0.028, 0.055, 0.006], dyes[i] as number, {
        at: [0.72 + i * 0.07, 0.126, 0.08],
        turn: [0, 0, 0.08 * (i - 1)],
      });
    }
  },
  'spinning-house'(t) {
    const [x, z] = [-0.68, -0.2];
    const y = ground(x, z);
    t.solid.lathe(
      [
        [0.085, 0],
        [0.085, 0.11],
      ],
      10,
      0xd9c9a6,
      { at: [x, y, z] },
    );
    t.solid.lathe(
      [
        [0.125, 0],
        [0.05, 0.08],
        [0.001, 0.16],
      ],
      10,
      (ring, side) => mix(0xa98a48, DYE.walnut, (side % 2) * 0.18 + ring * 0.1),
      { at: [x, y + 0.1, z] },
    );
    door(t, x, y, z + 0.086, true);
    const wheel = Array.from({ length: 15 }, (_, k): V3 => {
      const a = (k / 14) * Math.PI * 2;
      return [x + 0.13 + Math.cos(a) * 0.05, y + 0.065 + Math.sin(a) * 0.05, z + 0.08];
    });
    t.solid.tube(wheel, 0.007, DYE.oakDark, 4);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI;
      t.solid.tube(
        [
          [x + 0.13 - Math.cos(a) * 0.048, y + 0.065 - Math.sin(a) * 0.048, z + 0.08],
          [x + 0.13 + Math.cos(a) * 0.048, y + 0.065 + Math.sin(a) * 0.048, z + 0.08],
        ],
        0.004,
        DYE.oak,
        3,
      );
    }
  },
  mulberries(t) {
    for (const [i, x] of [-0.56, -0.43, -0.3, 0.33, 0.47, 0.57].entries()) {
      tree(t, x, 0.42 - Math.abs(x) * 0.12, 0.095 + (i % 3) * 0.008, 0x5d7c4a);
    }
  },
  'sieve-shed'(t) {
    const [x, z] = [0.63, -0.23];
    const y = ground(x, z);
    for (const [dx, dz, h] of [
      [-0.07, -0.045, 0.13],
      [0.07, -0.045, 0.13],
      [-0.07, 0.045, 0.095],
      [0.07, 0.045, 0.095],
    ] as const) {
      t.solid.box([0.012, h, 0.012], DYE.oakDark, { at: [x + dx, y + h / 2, z + dz] });
    }
    t.solid.box([0.19, 0.014, 0.135], 0x6b4f6a, { at: [x, y + 0.122, z], turn: [0.36, 0, 0] });
    t.solid.lathe(
      [
        [0.045, 0],
        [0.05, 0.022],
        [0.042, 0.022],
        [0.04, 0.008],
      ],
      10,
      DYE.oakLight,
      { at: [x, y + 0.03, z + 0.02], turn: [0.5, 0, 0] },
    );
    t.solid.ball([0.03, 0.02, 0.03], DYE.dust, { at: [x + 0.01, y + 0.012, z - 0.01] }, 6);
  },
  bell(t) {
    const [x, z] = [-0.8, 0.25];
    const y = ground(x, z);
    for (const s of [-1, 1])
      t.solid.box([0.018, 0.19, 0.018], DYE.oakDark, { at: [x + s * 0.06, y + 0.095, z] });
    t.solid.box([0.16, 0.022, 0.026], DYE.oak, { at: [x, y + 0.19, z] });
    t.solid.lathe(
      [
        [0.05, 0],
        [0.036, 0.02],
        [0.028, 0.065],
        [0.001, 0.08],
      ],
      9,
      DYE.brass,
      { at: [x, y + 0.09, z] },
    );
    t.solid.ball([0.012, 0.012, 0.012], DYE.walnut, { at: [x, y + 0.085, z] }, 5);
  },
  'bow-window'(t) {
    const [x, z] = [0.36, -0.29];
    const y = ground(x, z);
    gable(t, [x, y, z], 0.17, 0.14, 0.13, 0xc9b08a, 0x39597a);
    t.solid.lathe(
      [
        [0.05, 0],
        [0.056, 0.012],
        [0.056, 0.085],
        [0.045, 0.1],
      ],
      8,
      DYE.oak,
      { at: [x, y + 0.03, z + 0.055] },
    );
    pane(t, [0.062, 0.056, 0.01], WARM, { at: [x, y + 0.085, z + 0.112] });
    t.solid.box([0.006, 0.06, 0.006], DYE.walnut, { at: [x, y + 0.085, z + 0.119] });
    t.solid.box([0.066, 0.006, 0.006], DYE.walnut, { at: [x, y + 0.085, z + 0.119] });
  },
  'loom-school'(t) {
    const [x, z] = [-0.38, -0.29];
    const y = ground(x, z);
    gable(t, [x, y, z], 0.2, 0.11, 0.12, 0xd9c9a6, 0x8f4a3a);
    for (let k = -1; k <= 1; k++)
      pane(t, [0.032, 0.038, 0.008], WARM, { at: [x + k * 0.058, y + 0.065, z + 0.064] });
    t.solid.box([0.02, 0.07, 0.02], DYE.oakDark, { at: [x, y + 0.27, z] });
    t.solid.ball([0.022, 0.022, 0.022], DYE.brass, { at: [x, y + 0.315, z] }, 6);
  },
  'selvage-light'(t) {
    const [x, z] = [0.86, -0.07];
    const y = ground(x, z);
    t.solid.lathe(
      [
        [0.07, 0],
        [0.06, 0.08],
        [0.052, 0.16],
        [0.044, 0.24],
        [0.038, 0.3],
        [0.06, 0.31],
        [0.06, 0.325],
      ],
      9,
      (ring) => (ring % 2 ? DYE.madder : DYE.linen),
      { at: [x, y, z] },
    );
    t.glow.lathe(
      [
        [0.032, 0],
        [0.032, 0.06],
      ],
      8,
      0xffe39a,
      { at: [x, y + 0.325, z] },
    );
    t.lamps.push([x, y + 0.355, z]);
    t.solid.lathe(
      [
        [0.056, 0],
        [0.001, 0.055],
      ],
      9,
      DYE.walnut,
      { at: [x, y + 0.385, z] },
    );
  },
  'great-loom'(t) {
    const z = -0.37;
    const y = ground(0, z);
    const b = t.solid;
    b.box([0.04, 0.44, 0.045], DYE.oakDark, { at: [-0.2, y + 0.22, z] });
    b.box([0.04, 0.35, 0.045], DYE.oakDark, { at: [0.2, y + 0.175, z], turn: [0, 0, -0.04] });
    b.box([0.5, 0.036, 0.055], DYE.oak, { at: [-0.01, y + 0.4, z], turn: [0, 0, -0.09] });
    b.box([0.46, 0.03, 0.05], DYE.oak, { at: [0, y + 0.13, z] });
    for (let i = 0; i < 9; i++) {
      const x = -0.16 + i * 0.038;
      b.tube(
        [
          [x, y + 0.13, z],
          [x + 0.004, y + 0.4 - x * 0.09, z],
        ],
        0.0035,
        i % 3 ? DYE.linen : DYE.weld,
        3,
      );
    }
    for (const s of [-0.2, 0.2])
      b.ball([0.026, 0.026, 0.026], DYE.brass, { at: [s, y + (s < 0 ? 0.45 : 0.36), z] }, 6);
  },
};

/** A cairn stands in for anything built that this canvas has no shape for yet. */
function cairn(t: Town, i: number): void {
  const x = -0.5 + (i % 6) * 0.2;
  const y = ground(x, -0.46);
  for (let k = 0; k < 3; k++) {
    t.solid.ball(
      [0.045 - k * 0.011, 0.024, 0.045 - k * 0.011],
      k % 2 ? DYE.stoneDark : DYE.stone,
      { at: [x, y + 0.02 + k * 0.038, -0.46] },
      6,
    );
  }
}

/** One building on its own, for the picture shown when it is bought. */
export function buildPiece(id: string): Town {
  const t: Town = { solid: meshBuilder(), glow: meshBuilder(), lamps: [] };
  const piece = PIECES[id];
  if (piece) piece(t);
  else cairn(t, 0);
  return t;
}

export function buildTown(built: readonly string[], kept = 0): Town {
  const t: Town = { solid: meshBuilder(), glow: meshBuilder(), lamps: [] };
  const rand = rng(21);
  houses(t);
  common(t);
  lanterns(t, kept);
  let unknown = 0;
  for (const id of built) {
    const piece = PIECES[id];
    if (piece) piece(t);
    else cairn(t, unknown++);
  }
  // Strip fields in front, like patches on a quilt.
  const plots: [number, number, number][] = [
    [-0.34, 0.4, DYE.weld],
    [-0.19, 0.46, 0x8c9c5a],
    [0.21, 0.46, 0x7a5a6e],
    [0.37, 0.4, DYE.weld],
  ];
  for (const [x, z, dye] of plots) {
    const y = ground(x, z) + 0.012;
    for (let row = 0; row < 4; row++) {
      t.solid.box([0.12, 0.006, 0.016], mix(dye, row % 2 ? DYE.oakDark : DYE.moss, 0.4), {
        at: [x, y, z - 0.033 + row * 0.022],
      });
    }
  }
  // Paving stones down the long green, and the jetty the Weftward ties up to.
  for (let i = 0; i < 40; i++) {
    const x = -0.66 + (i / 39) * 1.32;
    const z = 0.15 + (rand() - 0.5) * 0.025;
    t.solid.box([0.024, 0.008, 0.022], mix(DYE.stone, DYE.linen, rand() * 0.3), {
      at: [x, ground(x, z) + 0.008, z],
      turn: [0, rand() * 3, 0],
    });
  }
  for (let i = 0; i < 7; i++) {
    t.solid.box([0.038, 0.016, 0.13], i % 2 ? DYE.oak : DYE.oakLight, {
      at: [-0.93 - i * 0.043, 0.012, 0.16],
    });
  }
  t.solid.box([0.022, 0.11, 0.022], DYE.oakDark, { at: [-1.2, 0.04, 0.22] });
  return t;
}
