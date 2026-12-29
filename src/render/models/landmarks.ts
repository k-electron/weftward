/**
 * The ten isles, each known by one bold thing from its name and story, on its own shape of rock and
 * in its own dyes. Units are the isle's own: the top reaches about 1 across, y up, +z towards the
 * player. `mended` is how it looks once the guardian has gone.
 */
import { dyesFor } from '../dyes.ts';
import { lerp, rng } from '../math.ts';
import { type MeshBuilder, meshBuilder, type V3 } from '../mesh-builder.ts';
import { DYE, mix } from '../palette.ts';
import { addRock, addTrimmings, type Detail, type Rock } from './isle.ts';

export interface IsleModel {
  solid: MeshBuilder;
  /** Lamps, windows and the morning sun: drawn unlit so they glow. */
  glow: MeshBuilder;
}

export interface Berth {
  /** The guardian's place over the isle and its tether's foot, in isle radii, x right and y up. */
  perch: [number, number];
  stake: [number, number];
}

const BERTHS: Berth[] = [
  { perch: [0.3, 1.5], stake: [-0.85, 0.05] },
  { perch: [0.05, 1.95], stake: [-1.05, 0.05] },
  { perch: [0.3, 1.35], stake: [-0.95, 0.05] },
  { perch: [0.5, 1.45], stake: [-0.65, 0.05] },
  { perch: [0.4, 1.65], stake: [-0.85, 0.05] },
  { perch: [0.15, 1.75], stake: [-1.05, 0.05] },
  { perch: [0.2, 1.75], stake: [-1.0, 0.05] },
  { perch: [-0.5, 1.6], stake: [-0.9, 0.05] },
  { perch: [0.25, 1.65], stake: [-1.4, 0.05] },
  { perch: [0.6, 1.5], stake: [-0.9, 0.05] },
];

export function berthFor(level: number): Berth {
  return BERTHS[(level - 1) % BERTHS.length] as Berth;
}

interface Kit extends IsleModel {
  detail: Detail;
  mended: boolean;
  rand: () => number;
  main: number;
  second: number;
}

const GROUND = 0.07;
const TAU = Math.PI * 2;

/** A grassy rock, with its tufts and trailing threads in the isle's dyes. */
function rock(k: Kit, shape: Rock, trimmed = true): void {
  addRock(k.solid, k.rand, k.detail, shape);
  if (!trimmed) return;
  addTrimmings(k.solid, k.rand, k.detail, shape, [DYE.linen, k.main, k.second, k.main]);
}

/** A thin flat quad seen from both sides. */
function leaf(b: MeshBuilder, p: V3, q: V3, r: V3, s: V3, color: number): void {
  b.quad(p, q, r, s, color);
  b.quad(s, r, q, p, color);
}

function pennant(b: MeshBuilder, at: V3, length: number, color: number): void {
  const [x, y, z] = at;
  const tip: V3 = [x + length, y - 0.07, z];
  b.tri([x, y, z], [x, y - 0.17, z], tip, color);
  b.tri([x, y - 0.17, z], [x, y, z], tip, color);
}

function cottage(k: Kit, at: V3, w: number, h: number, wall: number, roof: number): void {
  const [x, y, z] = at;
  k.solid.box([w, h, w * 0.8], wall, { at: [x, y + h / 2, z] });
  k.solid.lathe(
    [
      [w * 0.8, 0],
      [0.001, w * 0.75],
    ],
    4,
    roof,
    { at: [x, y + h, z], turn: [0, Math.PI / 4, 0] },
  );
  k.glow.box([w * 0.22, h * 0.32, 0.02], 0xffcf73, {
    at: [x - w * 0.18, y + h * 0.55, z + w * 0.41],
  });
  k.solid.box([w * 0.22, h * 0.6, 0.02], DYE.walnut, {
    at: [x + w * 0.2, y + h * 0.3, z + w * 0.41],
  });
}

/** 1: a sheep pen with no sheep and half a gate, and two stone bumps on the path. */
function pinfold(k: Kit): void {
  rock(k, {
    rz: 0.74,
    depth: 0.62,
    turf: mix(DYE.moss, DYE.weld, 0.42),
    stones: [DYE.walnut, DYE.oakDark, 0x7a6546, DYE.oakDark, 0x8a7048, DYE.walnut],
  });
  const pen = meshBuilder();
  const R = 0.66;
  const posts = 16;
  const straw = mix(k.main, k.second, 0.55);
  pen.lathe(
    [
      [R - 0.05, 0],
      [0.001, 0.012],
    ],
    16,
    mix(k.main, DYE.oakLight, 0.35),
    { at: [0, GROUND + 0.02, 0] },
  );
  const at = (i: number, y: number): V3 => {
    const a = (i / posts) * TAU + Math.PI / 2;
    return [Math.cos(a) * R, y, Math.sin(a) * R];
  };
  // Posts 1..15: the gap at the front is the gateway.
  for (let i = 1; i < posts; i++) {
    pen.tube([at(i, GROUND - 0.04), at(i, 0.46)], 0.044, DYE.oakLight, 5);
    pen.ball([0.055, 0.04, 0.055], k.second, { at: at(i, 0.47) }, 6);
    if (i === posts - 1) continue;
    for (const y of [0.22, 0.38]) pen.tube([at(i, y), at(i + 1, y)], 0.028, straw, 4);
  }
  const [ax, , az] = at(posts - 1, 0);
  const [bx, , bz] = at(1, 0);
  // Mended, the gate shuts across the gap; until then half of it hangs open.
  const end: V3 = k.mended ? [bx, 0, bz] : [ax + 0.1, 0, az + 0.3];
  const gate = (t: number, y: number): V3 => [lerp(ax, end[0], t), y, lerp(az, end[2], t)];
  for (const y of [0.17, 0.4]) pen.tube([gate(0, y), gate(1, y)], 0.032, DYE.linen, 4);
  pen.tube([gate(0, 0.17), gate(1, 0.4)], 0.024, DYE.linen, 4);
  pen.tube([gate(1, 0.13), gate(1, 0.44)], 0.03, DYE.linen, 4);
  k.solid.add(pen, [1, 1, 0.66], [-0.1, 0, -0.04]);
  // The bumps you can find with your eyes shut.
  for (const x of [-0.3, 0.14]) {
    k.solid.ball([0.14, 0.08, 0.1], DYE.stone, { at: [x, GROUND + 0.02, 0.56] }, 8);
    k.solid.ball([0.05, 0.045, 0.04], DYE.linen, { at: [x, GROUND + 0.1, 0.57] }, 7);
  }
  // A shepherd's crook stands over it all.
  const x = 0.66;
  k.solid.tube(
    [
      [x, 0, -0.22],
      [x, 1.02, -0.22],
      [x + 0.07, 1.17, -0.22],
      [x + 0.2, 1.17, -0.22],
      [x + 0.26, 1.05, -0.22],
      [x + 0.21, 0.96, -0.22],
    ],
    0.045,
    DYE.oakLight,
    5,
  );
  pennant(k.solid, [x, 0.9, -0.22], -0.42, k.main);
}

/** 2: two tall masts in a bank of loose thread, each sure it is the other. */
function twoMasts(k: Kit): void {
  rock(k, {
    rx: 1.2,
    rz: 0.46,
    depth: 0.82,
    turf: mix(DYE.moss, k.main, 0.4),
    stones: [0x31466a, 0x44608a, 0x3a5276, 0x55719a, DYE.oakDark, DYE.walnut],
    layers: [
      [0.03, -0.92],
      [0.5, -0.86],
      [0.74, -0.66],
      [0.9, -0.42],
      [1.0, -0.22],
      [1.07, -0.05],
      [1, 0],
    ],
  });
  for (let i = 0; i < (k.detail === 'far' ? 12 : 30); i++) {
    const x = (k.rand() - 0.5) * 1.9;
    const z = (k.rand() - 0.5) * 0.6;
    const w = 0.14 + k.rand() * 0.22;
    k.solid.tube(
      [
        [x - w, GROUND, z],
        [x, GROUND + 0.04 + k.rand() * 0.13, z + 0.08],
        [x + w, GROUND, z - 0.04],
      ],
      0.024,
      [DYE.linen, k.main, k.second, DYE.weld][i % 4] as number,
      3,
    );
  }
  const masts = [
    { x: -0.55, h: 1.55, side: -1, cloth: k.main, stripe: k.second },
    { x: 0.55, h: 1.4, side: 1, cloth: k.second, stripe: k.main },
  ];
  for (const m of masts) {
    // Until mended, each leans away from the other.
    const lean = k.mended ? 0 : m.side * 0.09;
    const point = (y: number, z = 0): V3 => [m.x + lean * y, y, z];
    k.solid.tube([point(0), point(m.h)], [0.06, 0.035], DYE.oakLight, 6);
    const top = m.h - 0.18;
    const foot = m.h * 0.36;
    for (const y of [top, foot]) {
      k.solid.tube(
        [
          [point(y)[0] - 0.36, y, 0.06],
          [point(y)[0] + 0.36, y, 0.06],
        ],
        0.028,
        DYE.oakDark,
        4,
      );
    }
    const bands = 5;
    for (let r = 0; r < bands; r++) {
      const belly = (t: number) => 0.07 + Math.sin(t * Math.PI) * 0.14;
      const ya = lerp(foot, top, r / bands);
      const yb = lerp(foot, top, (r + 1) / bands);
      const xa = point(ya)[0];
      const xb = point(yb)[0];
      leaf(
        k.solid,
        [xa - 0.32, ya, belly(r / bands)],
        [xa + 0.32, ya, belly(r / bands)],
        [xb + 0.32, yb, belly((r + 1) / bands)],
        [xb - 0.32, yb, belly((r + 1) / bands)],
        r % 2 ? m.stripe : m.cloth,
      );
    }
    k.solid.ball([0.06, 0.06, 0.06], DYE.brass, { at: point(m.h + 0.03) }, 7);
    pennant(k.solid, point(m.h + 0.2), m.side * 0.4, m.cloth);
    k.solid.tube([point(m.h), point(m.h + 0.2)], 0.018, DYE.oakDark, 4);
  }
}

/** 3: a round pond with no land around it, reeds, ripples and in time one duck. */
function ringmere(k: Kit): void {
  const pond = meshBuilder();
  const sides = k.detail === 'far' ? 16 : 28;
  pond.lathe(
    [
      [0.03, -0.66],
      [0.45, -0.6],
      [0.76, -0.44],
      [0.96, -0.24],
      [1.06, -0.05],
      [1.02, 0.04],
    ],
    sides,
    (ring, side) =>
      mix(mix(DYE.stoneDark, k.main, 0.2 + ring * 0.08), DYE.walnut, (side % 2) * 0.14),
  );
  pond.lathe(
    [
      [1.02, 0.04],
      [0.001, 0.05],
    ],
    sides,
    (_, side) => mix(k.main, DYE.indigo, side % 2 ? 0.16 : 0.08),
  );
  // A lip of round stones keeps the water in.
  const stones = k.detail === 'far' ? 16 : 26;
  for (let i = 0; i < stones; i++) {
    const a = (i / stones) * TAU;
    const r = 0.1 + k.rand() * 0.035;
    pond.ball(
      [r * 1.2, r * 0.8, r],
      mix(DYE.stone, DYE.linen, k.rand() * 0.45),
      {
        at: [Math.cos(a) * 1.02, 0.05, Math.sin(a) * 1.02],
        turn: [0, -a, 0],
      },
      6,
    );
  }
  const rings = 24;
  for (const radius of [0.2, 0.47, 0.74]) {
    pond.tube(
      Array.from({ length: rings + 1 }, (_, i): V3 => {
        const a = (i / rings) * TAU;
        return [Math.cos(a) * radius, 0.058, Math.sin(a) * radius];
      }),
      0.02,
      k.second,
      4,
    );
  }
  k.solid.add(pond, [1.04, 1, 0.68]);
  addTrimmings(k.solid, k.rand, k.detail, { rx: 0.4, rz: 0.2, depth: 0.7, turf: DYE.moss }, [
    k.second,
    k.main,
    DYE.linen,
  ]);
  for (const [cx, cz, n] of [
    [-0.78, -0.38, 7],
    [0.7, -0.46, 4],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const x = cx + (i - n / 2) * 0.075;
      const z = cz + (k.rand() - 0.5) * 0.14;
      const h = 0.45 + k.rand() * 0.45;
      const tip: V3 = [x + (k.rand() - 0.5) * 0.18, h, z];
      k.solid.tube([[x, 0, z], tip], [0.028, 0.015], 0x8a9c4a, 4);
      if (i % 2 === 0) {
        k.solid.ball([0.045, 0.13, 0.045], DYE.oak, { at: [tip[0], tip[1], tip[2]] }, 7);
        k.solid.tube([tip, [tip[0], tip[1] + 0.22, tip[2]]], [0.012, 0.004], 0x8a9c4a, 3);
      }
    }
  }
  for (const [x, z] of [
    [-0.45, 0.3],
    [0.62, 0.05],
  ] as const) {
    k.solid.lathe(
      [
        [0.14, 0],
        [0.001, 0.012],
      ],
      9,
      0x6f9a52,
      { at: [x, 0.065, z] },
    );
  }
  k.solid.ball([0.05, 0.04, 0.05], 0xf2bfd0, { at: [-0.45, 0.1, 0.3] }, 7);
  if (!k.mended) return;
  const [x, z] = [0.22, 0.24];
  k.solid.ball([0.17, 0.11, 0.12], DYE.weld, { at: [x, 0.14, z] }, 9);
  k.solid.ball([0.085, 0.085, 0.08], DYE.weld, { at: [x + 0.14, 0.29, z] }, 8);
  k.solid.lathe(
    [
      [0.04, 0],
      [0.001, 0.09],
    ],
    5,
    0xd9712c,
    { at: [x + 0.21, 0.28, z], turn: [0, 0, -Math.PI / 2] },
  );
  k.solid.ball([0.018, 0.018, 0.018], DYE.walnut, { at: [x + 0.18, 0.32, z + 0.07] }, 5);
  k.solid.tri([x - 0.12, 0.18, z], [x - 0.27, 0.27, z], [x - 0.13, 0.11, z], DYE.weld);
  k.solid.tri([x - 0.13, 0.11, z], [x - 0.27, 0.27, z], [x - 0.12, 0.18, z], DYE.weld);
}

/** 4: the smallest isle: a thimble for a house, one tree, a very small door. */
function thimbleCay(k: Kit): void {
  rock(k, {
    rx: 0.78,
    rz: 0.55,
    depth: 1.18,
    turf: mix(DYE.moss, k.main, 0.28),
    stones: [0x5a3f55, 0x7a4f66, 0x6a4a5e, 0x8a6070, DYE.oakDark, DYE.walnut],
    layers: [
      [0.02, -1.3],
      [0.17, -1.08],
      [0.24, -0.78],
      [0.33, -0.52],
      [0.6, -0.32],
      [0.94, -0.15],
      [1.04, -0.04],
      [1, 0],
    ],
  });
  const silver = 0xd3d6de;
  const [x, z] = [-0.2, -0.04];
  const shape: [number, number][] = [
    [0.42, 0],
    [0.45, 0.05],
    [0.41, 0.11],
    [0.385, 0.42],
    [0.35, 0.68],
    [0.28, 0.84],
    [0.15, 0.93],
    [0.001, 0.95],
  ];
  k.solid.lathe(
    shape,
    14,
    (ring) => (ring < 2 ? k.main : mix(silver, DYE.stone, ring % 2 ? 0.06 : 0)),
    { at: [x, GROUND - 0.02, z] },
  );
  // Dimples, row on row.
  for (const [y, r, n] of [
    [0.52, 0.378, 16],
    [0.64, 0.36, 15],
    [0.76, 0.318, 13],
    [0.86, 0.24, 10],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + y * 9;
      k.solid.ball(
        [0.034, 0.034, 0.034],
        mix(silver, DYE.walnut, 0.42),
        {
          at: [x + Math.cos(a) * r, y + GROUND, z + Math.sin(a) * r],
        },
        5,
      );
    }
  }
  // The very small door: mended, it opens on a lit room.
  const front = z + 0.41;
  if (k.mended) {
    k.glow.box([0.13, 0.19, 0.02], 0xffcf73, { at: [x, GROUND + 0.11, front + 0.02] });
    k.solid.box([0.02, 0.2, 0.12], k.main, { at: [x - 0.08, GROUND + 0.11, front + 0.08] });
  } else {
    k.solid.box([0.15, 0.2, 0.03], DYE.walnut, { at: [x, GROUND + 0.1, front + 0.02] });
    k.solid.ball(
      [0.015, 0.015, 0.015],
      DYE.weld,
      { at: [x + 0.04, GROUND + 0.1, front + 0.045] },
      5,
    );
  }
  k.glow.ball([0.065, 0.065, 0.02], 0xffcf73, { at: [x, GROUND + 0.34, z + 0.395] }, 8);
  const tx = 0.52;
  k.solid.tube(
    [
      [tx, 0, 0],
      [tx + 0.04, 0.45, 0],
    ],
    [0.06, 0.035],
    DYE.oakDark,
    6,
  );
  for (const [dx, dy, r, c] of [
    [0.04, 0.62, 0.25, k.main],
    [-0.14, 0.52, 0.17, k.second],
    [0.2, 0.5, 0.16, mix(k.main, k.second, 0.5)],
    [0.08, 0.79, 0.15, k.second],
  ] as const) {
    k.solid.ball([r, r * 0.9, r], c, { at: [tx + dx, dy, 0] }, 8);
  }
}

/** A button standing on its edge, four holes and all, facing the player. */
function button(k: Kit, at: V3, r: number, color: number, tilt: number, spin = 0): void {
  const b = meshBuilder();
  b.lathe(
    [
      [0.001, -0.045],
      [r * 0.92, -0.05],
      [r, -0.02],
      [r, 0.02],
      [r * 0.92, 0.05],
      [r * 0.72, 0.05],
      [r * 0.66, 0.025],
      [0.001, 0.025],
    ],
    k.detail === 'far' ? 12 : 18,
    (ring) => (ring === 5 || ring === 6 ? mix(color, DYE.walnut, 0.3) : color),
    { turn: [Math.PI / 2, 0, 0] },
  );
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    b.ball(
      [r * 0.11, r * 0.11, 0.02],
      DYE.walnut,
      { at: [dx * r * 0.19, dy * r * 0.19, 0.035] },
      6,
    );
  }
  const turned = meshBuilder();
  const { positions, normals, colors } = b.raw();
  const out = turned.raw();
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const cs = Math.cos(spin);
  const sn = Math.sin(spin);
  for (const [from, to] of [
    [positions, out.positions],
    [normals, out.normals],
  ] as const) {
    for (let i = 0; i < from.length; i += 3) {
      const x = from[i] as number;
      const y = (from[i + 1] as number) * c - (from[i + 2] as number) * s;
      const z = (from[i + 1] as number) * s + (from[i + 2] as number) * c;
      to.push(x * cs + z * sn, y, z * cs - x * sn);
    }
  }
  out.colors.push(...colors);
  k.solid.add(turned, [1, 1, 1], at);
}

/** 5: a tin of buttons tipped across the sky, with a roofless chair drifting about. */
function buttontin(k: Kit): void {
  const stones = [0x515a68, 0x6b7482, 0x5d6672, 0x7a8290, DYE.oakDark, DYE.walnut];
  const turf = mix(DYE.moss, DYE.stone, 0.45);
  rock(k, { rx: 0.9, rz: 0.56, depth: 0.82, stones, turf });
  // Bits that have not landed yet.
  for (const [at, rx, depth] of [
    [[1.32, 0.1, 0], 0.24, 0.3],
    [[-1.34, -0.2, 0.1], 0.28, 0.36],
    [[1.02, -0.62, 0], 0.17, 0.2],
    [[-1.12, 0.62, -0.2], 0.15, 0.17],
  ] as const) {
    rock(k, { at: [at[0], at[1], at[2]], rx, rz: rx * 0.8, depth, stones, turf }, false);
  }
  const tin = meshBuilder();
  tin.lathe(
    [
      [0.34, 0],
      [0.37, 0.03],
      [0.35, 0.36],
      [0.39, 0.38],
      [0.39, 0.43],
    ],
    16,
    (ring) => (ring === 1 ? k.second : mix(k.main, DYE.linen, ring ? 0.3 : 0)),
  );
  tin.lathe(
    [
      [0.37, 0],
      [0.001, 0.02],
    ],
    16,
    DYE.walnut,
    { at: [0, 0.36, 0] },
  );
  for (let i = 0; i < 6; i++) {
    tin.ball(
      [0.1, 0.035, 0.1],
      [DYE.madder, DYE.weld, DYE.verdigris, DYE.linen][i % 4] as number,
      {
        at: [(k.rand() - 0.5) * 0.45, 0.4 + k.rand() * 0.05, (k.rand() - 0.5) * 0.4],
        turn: [k.rand() * 0.5, 0, k.rand() * 0.5],
      },
      8,
    );
  }
  k.solid.add(tin, [1, 1, 1], [-0.5, GROUND - 0.02, 0.06]);
  button(k, [0.3, 0.6, -0.14], 0.52, k.second, -0.08);
  button(k, [0.76, 0.22, 0.3], 0.21, DYE.madder, -0.25, -0.4);
  button(k, [0.02, 0.17, 0.42], 0.15, DYE.verdigris, -0.5);
  button(k, [-0.45, 1.12, 0], 0.22, DYE.weld, 0.2, 0.5);
  button(k, [0.98, 0.98, -0.1], 0.16, DYE.linen, -0.3, -0.5);
  // A chair: adrift, and later sensibly on top of the biggest button.
  const chair = meshBuilder();
  chair.box([0.24, 0.035, 0.22], DYE.oakLight, { at: [0, 0.2, 0] });
  chair.box([0.24, 0.24, 0.035], DYE.oakLight, { at: [0, 0.33, -0.1] });
  for (const x of [-0.1, 0.1]) {
    for (const z of [-0.09, 0.09]) chair.box([0.03, 0.2, 0.03], DYE.oakDark, { at: [x, 0.1, z] });
  }
  if (k.mended) k.solid.add(chair, [1, 1, 1], [0.3, 1.1, -0.14]);
  else k.solid.add(chair, [1, 1, 1], [-1.14, 0.7, -0.2]);
}

/** One mitten, thumb outwards on `side`, its foot at `at`. */
function mitten(k: Kit, at: V3, side: -1 | 1, color: number, trim: number): void {
  const mirror = (pts: [number, number][]) => pts.map(([x, y]): [number, number] => [-side * x, y]);
  k.solid.slab(
    mirror([
      [-0.21, 0.22],
      [0.22, 0.22],
      [0.29, 0.55],
      [0.27, 0.8],
      [0.15, 0.97],
      [-0.02, 1.03],
      [-0.18, 0.95],
      [-0.26, 0.75],
      [-0.26, 0.4],
    ]),
    [0, 0.6],
    0.2,
    color,
    { at },
  );
  k.solid.slab(
    mirror([
      [-0.2, 0.28],
      [-0.4, 0.42],
      [-0.5, 0.58],
      [-0.47, 0.69],
      [-0.36, 0.7],
      [-0.22, 0.54],
    ]),
    [side * 0.33, 0.52],
    0.16,
    color,
    { at },
  );
  const [x, y, z] = at;
  k.solid.box([0.47, 0.24, 0.24], trim, { at: [x, y + 0.12, z] });
  for (let i = -3; i <= 3; i++) {
    k.solid.box([0.025, 0.24, 0.25], mix(trim, DYE.walnut, 0.22), {
      at: [x + i * 0.065, y + 0.12, z],
    });
  }
  // A band of cross stitches.
  for (let i = -2; i <= 2; i++) {
    for (const turn of [0.75, -0.75]) {
      k.solid.box([0.09, 0.022, 0.02], DYE.linen, {
        at: [x + i * 0.095, y + 0.52, z + 0.108],
        turn: [0, 0, turn],
      });
    }
  }
}

/** 6: split down the middle, a mitten on each half, stitched together at last. */
function mittenHolm(k: Kit): void {
  const layers: [number, number][] = [
    [0.02, -1.35],
    [0.28, -1.0],
    [0.55, -0.66],
    [0.82, -0.34],
    [1.0, -0.14],
    [1.06, -0.04],
    [1, 0],
  ];
  const halves = [
    { side: -1 as const, y: -0.05, dye: k.main },
    { side: 1 as const, y: 0.14, dye: k.second },
  ];
  for (const h of halves) {
    rock(k, {
      at: [h.side * 0.68, h.y, 0],
      rx: 0.52,
      rz: 0.48,
      depth: 0.95,
      layers,
      turf: mix(DYE.moss, h.dye, 0.4),
      stones: [
        mix(DYE.stoneDark, h.dye, 0.3),
        mix(DYE.stone, h.dye, 0.35),
        mix(DYE.stoneDark, h.dye, 0.2),
      ],
    });
    mitten(k, [h.side * 0.68, h.y + 0.06, -0.02], h.side, h.dye, DYE.linen);
  }
  const stitches = k.mended ? 6 : 2;
  for (let i = 0; i < stitches; i++) {
    const z = -0.26 + (i / 5) * 0.52;
    const sag = k.mended ? 0 : 0.2 + i * 0.12;
    k.solid.tube(
      [
        [-0.28, 0.06, z],
        [0, 0.12 - sag, z + 0.08],
        [0.28, 0.23 - sag * 2, z],
      ],
      0.028,
      DYE.linen,
      4,
    );
  }
}

/** 7: every house has a twin, and two bakers wear each other's hats. */
function twinsby(k: Kit): void {
  for (const side of [-1, 1]) {
    rock(k, {
      at: [side * 0.52, 0, 0],
      rx: 0.62,
      rz: 0.52,
      depth: 1.05,
      turf: mix(DYE.moss, k.main, 0.3),
      stones: [0x4a3560, 0x60477a, 0x55406c, 0x74598a, DYE.oakDark, DYE.walnut],
    });
  }
  for (const side of [-1, 1] as const) {
    const x = side * 0.55;
    const w = 0.4;
    const h = 0.46;
    const y = GROUND;
    k.solid.box([w, h, 0.34], k.second, { at: [x, y + h / 2, 0] });
    // A roof as tall as the house, in board ends so both gables show.
    k.solid.slab(
      [
        [-0.3, 0],
        [0.3, 0],
        [0, 0.58],
      ],
      [0, 0.2],
      0.42,
      k.main,
      { at: [x, y + h, 0] },
    );
    for (const lean of [-1, 1]) {
      k.solid.tube(
        [
          [x + lean * 0.31, y + h, 0.22],
          [x, y + h + 0.6, 0.22],
        ],
        0.024,
        DYE.linen,
        4,
      );
    }
    k.solid.box([0.09, 0.3, 0.09], mix(k.main, DYE.walnut, 0.4), {
      at: [x + side * 0.17, y + h + 0.36, -0.04],
    });
    k.glow.ball([0.06, 0.06, 0.02], 0xffcf73, { at: [x, y + h + 0.18, 0.225] }, 8);
    k.glow.box([0.09, 0.11, 0.02], 0xffcf73, { at: [x + side * 0.09, y + 0.3, 0.18] });
    k.solid.box([0.1, 0.19, 0.02], DYE.walnut, { at: [x - side * 0.08, y + 0.095, 0.18] });
  }
  // The washing line between them, a hat at each end of the muddle.
  const line = (t: number): V3 => [lerp(-0.38, 0.38, t), 1.05 - Math.sin(t * Math.PI) * 0.2, -0.04];
  k.solid.tube(
    Array.from({ length: 9 }, (_, i) => line(i / 8)),
    0.012,
    DYE.linen,
    3,
  );
  for (const [t, band] of [
    [0.34, DYE.madder],
    [0.66, DYE.verdigris],
  ] as const) {
    const [x, y, z] = line(k.mended ? 1 - t : t);
    k.solid.box([0.14, 0.07, 0.11], band, { at: [x, y - 0.14, z] });
    k.solid.ball([0.11, 0.08, 0.09], DYE.linen, { at: [x, y - 0.07, z] }, 8);
  }
}

/** 8: a headland with its lamp pointing at the floor, and later out to sea. */
function lanternHead(k: Kit): void {
  const stones = [0x27324f, 0x39466b, 0x2f3a5c, 0x46547a, DYE.oakDark, DYE.walnut];
  const turf = mix(DYE.moss, DYE.stoneDark, 0.3);
  rock(k, { rx: 1.02, rz: 0.6, depth: 0.95, stones, turf });
  // The head itself: a crag standing up out of the turf.
  rock(
    k,
    {
      at: [0.46, 0.4, -0.08],
      rx: 0.5,
      rz: 0.36,
      depth: 0.4,
      turf,
      stones,
      layers: [
        [0.8, -1.2],
        [0.94, -0.8],
        [0.9, -0.4],
        [1.08, -0.08],
        [1, 0],
      ],
    },
    false,
  );
  const [x, z] = [0.46, -0.08];
  const base = 0.42;
  const tower: [number, number][] = Array.from({ length: 7 }, (_, i) => [
    0.2 - i * 0.015,
    i * 0.12,
  ]);
  k.solid.lathe(tower, 10, (ring) => (ring % 2 ? k.main : DYE.linen), { at: [x, base, z] });
  k.solid.lathe(
    [
      [0.19, 0],
      [0.19, 0.045],
      [0.001, 0.05],
    ],
    10,
    k.second,
    { at: [x, base + 0.72, z] },
  );
  k.glow.lathe(
    [
      [0.11, 0],
      [0.11, 0.17],
    ],
    8,
    0xffd987,
    { at: [x, base + 0.77, z] },
  );
  k.solid.lathe(
    [
      [0.17, 0],
      [0.001, 0.17],
    ],
    10,
    k.main,
    { at: [x, base + 0.94, z] },
  );
  k.solid.ball([0.035, 0.035, 0.035], DYE.brass, { at: [x, base + 1.12, z] }, 6);
  const lamp = base + 0.85;
  if (k.mended) {
    for (const side of [-1, 1]) {
      for (const [rise, length] of [
        [0.2, 0.55],
        [0, 0.75],
        [-0.2, 0.55],
      ] as const) {
        k.glow.tube(
          [
            [x + side * 0.16, lamp + rise * 0.25, z],
            [x + side * (0.16 + length), lamp + rise * 1.1, z],
          ],
          [0.022, 0.006],
          0xffe3a6,
          4,
        );
      }
    }
  } else {
    // A spill of light on the floor, where the keeper was only checking something.
    const pool: V3 = [-0.12, GROUND + 0.05, 0.4];
    // Dashes, like the rays it throws once mended, but all of them aimed at its own feet.
    for (const [dx, dz] of [
      [-0.2, 0],
      [0.06, 0.12],
      [0.24, -0.04],
    ] as const) {
      const at = (t: number): V3 => [
        lerp(x - 0.12, pool[0] + dx, t),
        lerp(lamp, pool[1], t),
        lerp(z + 0.12, pool[2] + dz, t),
      ];
      for (const [t, i] of [0.14, 0.42, 0.7].entries()) {
        k.glow.tube([at(i), at(i + 0.17)], [0.014 + t * 0.006, 0.018 + t * 0.006], 0xffe3a6, 4);
      }
    }
    k.glow.lathe(
      [
        [0.28, 0],
        [0.001, 0.008],
      ],
      16,
      0xd6a24e,
      { at: pool },
    );
  }
  cottage(k, [-0.56, GROUND, -0.06], 0.3, 0.24, k.second, k.main);
}

/** 9: long and thin, like a scarf someone gave up on: neat near end, wandering far end. */
function longwarp(k: Kit): void {
  const stones = [0x4a5230, 0x66703c, 0x585f36, 0x767a4a, DYE.oakDark, DYE.walnut];
  const turf = mix(DYE.moss, k.main, 0.55);
  rock(k, { rx: 1.55, rz: 0.36, depth: 0.6, stones, turf });
  rock(k, { at: [1.94, -0.16, 0], rx: 0.3, rz: 0.2, depth: 0.32, stones, turf }, false);
  // Two great knitting needles, crossed where the work began.
  for (const side of [-1, 1]) {
    const top: V3 = [-1.12 + side * 0.34, 1.2, -0.04 + side * 0.04];
    k.solid.tube([[-1.12 - side * 0.3, 0, -0.04], top], 0.042, DYE.oakLight, 6);
    k.solid.ball([0.085, 0.085, 0.085], k.main, { at: top }, 8);
  }
  k.solid.tube(
    [
      [0.3, 0, -0.06],
      [0.3, 0.6, -0.06],
    ],
    0.035,
    DYE.oakDark,
    5,
  );
  const steps = 30;
  const done = k.mended ? steps : 23;
  const at = (i: number, high: number): V3 => {
    const t = i / steps;
    const stray = k.mended ? t * 0.3 : t;
    return [
      -1.12 + t * 3.1,
      0.62 + high * (0.17 - t * 0.03) + Math.sin(t * 8) * 0.13 * stray + t ** 3 * 0.34,
      Math.sin(t * 6.5) * 0.2 * stray,
    ];
  };
  const wool = [k.main, k.main, k.second, k.main, k.second, k.second];
  for (let i = 0; i < done; i++) {
    const color = i % 9 === 4 ? DYE.madder : (wool[i % wool.length] as number);
    leaf(k.solid, at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, 1), color);
  }
  // Loose ends, or a finished fringe.
  for (let j = -2; j <= 2; j++) {
    const high = j / 2.4;
    const from = at(done, high);
    const reach = k.mended ? 0.16 : 0.34 + k.rand() * 0.22;
    k.solid.tube(
      [
        from,
        [from[0] + reach * 0.6, from[1] + (k.mended ? 0 : j * 0.08), from[2]],
        [from[0] + reach, from[1] + (k.mended ? -0.02 : j * 0.04 - 0.14), from[2]],
      ],
      0.018,
      j % 2 ? k.second : k.main,
      3,
    );
  }
}

/** 10: the last isle: frost, icicles, and morning coming up behind it. */
function morrow(k: Kit): void {
  const ice = 0xd9ecf8;
  rock(
    k,
    {
      rz: 0.6,
      depth: 1,
      turf: k.mended ? mix(0xc9dbe8, DYE.moss, 0.65) : 0xc9dbe8,
      stones: [0x54668c, 0x7389ac, 0x62769c, 0x8ea2c0, 0x9db4cc, 0xb8cde0],
    },
    false,
  );
  const icicles = k.detail === 'far' ? 14 : 24;
  for (let i = 0; i < icicles; i++) {
    const a = (i / icicles) * TAU + k.rand() * 0.2;
    // The thaw: what hung there drips away to stubs.
    const length = (0.18 + k.rand() * 0.42) * (k.mended ? 0.3 : 1);
    k.solid.lathe(
      [
        [0.001, -length],
        [0.055, 0],
      ],
      5,
      mix(ice, k.second, k.rand()),
      { at: [Math.cos(a) * 0.98, -0.05, Math.sin(a) * 0.6] },
    );
  }
  // Half risen until the guardian goes, then all the way up.
  const turns = k.mended ? TAU : Math.PI;
  const half = (radius: number): [number, number][] =>
    Array.from({ length: 17 }, (_, i) => {
      const a = (i / 16) * turns;
      return [Math.cos(a) * radius, Math.sin(a) * radius];
    });
  const sun: V3 = [0, GROUND + (k.mended ? 0.55 : 0), -0.3];
  k.glow.slab(half(0.72), [0, 0.2], 0.04, k.main, { at: sun });
  k.glow.slab(half(0.52), [0, 0.15], 0.04, 0xf6bf8a, { at: [sun[0], sun[1], sun[2] + 0.03] });
  k.glow.slab(half(0.3), [0, 0.1], 0.04, 0xffe2b0, { at: [sun[0], sun[1], sun[2] + 0.06] });
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI * 0.94 + Math.PI * 0.03;
    const reach = i % 2 ? 1.04 : 1.24;
    k.glow.tube(
      [
        [Math.cos(a) * 0.83, sun[1] + Math.sin(a) * 0.83, sun[2]],
        [Math.cos(a) * reach, sun[1] + Math.sin(a) * reach, sun[2]],
      ],
      [0.035, 0.008],
      0xffd9a8,
      4,
    );
  }
  for (const [x, z, h] of [
    [-0.72, 0.18, 0.36],
    [-0.56, 0.3, 0.2],
    [0.7, 0.16, 0.3],
    [0.54, 0.32, 0.18],
  ] as const) {
    k.solid.lathe(
      [
        [0.07, 0],
        [0.09, h * 0.35],
        [0.001, h],
      ],
      5,
      k.second,
      { at: [x, GROUND - 0.02, z], turn: [0, 0, -x * 0.3] },
    );
  }
}

const BUILD = [
  pinfold,
  twoMasts,
  ringmere,
  thimbleCay,
  buttontin,
  mittenHolm,
  twinsby,
  lanternHead,
  longwarp,
  morrow,
];

export function buildLandmarkIsle(level: number, detail: Detail, mended = false): IsleModel {
  const index = (level - 1) % BUILD.length;
  const { main, second } = dyesFor(level);
  const kit: Kit = {
    solid: meshBuilder(),
    glow: meshBuilder(),
    detail,
    mended,
    rand: rng(level * 13 + 1),
    main,
    second,
  };
  (BUILD[index] as (k: Kit) => void)(kit);
  return kit;
}
