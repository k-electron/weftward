/** The Weftward: a loom-shuttle the size of a boat, pointed at both ends, prow along +x. */
import { Container3D } from '@pixi/3d';
import type { Worn } from '../finishes.ts';
import { lerp, rng } from '../math.ts';
import { meshBuilder, type V3 } from '../mesh-builder.ts';
import { DYE, mix } from '../palette.ts';
import type { World } from '../world.ts';

export interface Shuttle {
  node: Container3D;
  sail: Container3D;
  spool: Container3D;
  pennant: Container3D;
  bird: Container3D;
}

const RIBS = 18;
const PLANKS = 7;

function hullPoint(s: number, a: number): V3 {
  const width = 0.3 * Math.max(0, 1 - Math.abs(s) ** 2.4) ** 0.8;
  const depth = 0.3 * Math.max(0, 1 - Math.abs(s) ** 3) + 0.015;
  const sheer = 0.17 * s ** 4;
  return [s * 1.15, sheer - depth * Math.sin(a) ** 0.75, width * Math.cos(a)];
}

export function buildShuttle(world: World, worn: Worn): Shuttle {
  const rand = rng(7);
  const [hullA = DYE.oak, hullB = hullA, trim = DYE.oakLight] = worn.hull;
  const node = new Container3D();

  const hull = meshBuilder();
  const inside: V3 = [0, 0.05, 0];
  for (let i = 0; i < RIBS; i++) {
    const s0 = (i / RIBS) * 2 - 1;
    const s1 = ((i + 1) / RIBS) * 2 - 1;
    for (let p = 0; p < PLANKS; p++) {
      const a0 = (p / PLANKS) * Math.PI;
      const a1 = ((p + 1) / PLANKS) * Math.PI;
      // Alternate planks, each board a slightly different cut.
      const board = mix(p % 2 ? hullB : hullA, 0xffffff, 0.04 + rand() * 0.07);
      hull.quad(
        hullPoint(s0, a0),
        hullPoint(s1, a0),
        hullPoint(s1, a1),
        hullPoint(s0, a1),
        board,
        inside,
      );
    }
    // Deck, set just below the rail.
    const deck = (s: number, side: number): V3 => {
      const [x, , z] = hullPoint(s, 0);
      return [x, 0.17 * s ** 4 - 0.055, z * 0.92 * side];
    };
    hull.quad(
      deck(s0, 1),
      deck(s1, 1),
      deck(s1, -1),
      deck(s0, -1),
      mix(DYE.oakDark, DYE.oak, i % 2 ? 0.5 : 0.25),
      [0, -5, 0],
    );
  }
  const rail = (side: number) =>
    Array.from(
      { length: RIBS + 1 },
      (_, i): V3 => hullPoint((i / RIBS) * 2 - 1, side > 0 ? 0 : Math.PI),
    );
  hull.tube(rail(1), 0.028, trim);
  hull.tube(rail(-1), 0.028, trim);
  // Keel strake.
  hull.tube(
    Array.from({ length: 11 }, (_, i): V3 => hullPoint((i / 10) * 1.9 - 0.95, Math.PI / 2)),
    0.022,
    mix(hullA, 0x000000, 0.35),
  );
  // Painted band of stitches along the flank.
  for (let i = 1; i < 26; i++) {
    const s = (i / 26) * 1.8 - 0.9;
    for (const side of [1, -1]) {
      const a = side > 0 ? 0.5 : Math.PI - 0.5;
      const [x, y, z] = hullPoint(s, a);
      hull.box([0.05, 0.016, 0.016], DYE.linen, {
        at: [x, y, z * 1.04],
        turn: [0, 0, (i % 2 ? 1 : -1) * 0.45],
      });
    }
  }
  node.addChild(world.mesh(hull, 'wood'));

  // Brass tips: where the shuttle meets the warp first.
  const brass = meshBuilder();
  for (const end of [1, -1]) {
    brass.lathe(
      [
        [0.001, 0],
        [0.055, 0.02],
        [0.04, 0.12],
        [0.001, 0.24],
      ],
      7,
      DYE.brass,
      {
        at: [end * 1.09, 0.15, 0],
        turn: [0, 0, (-end * Math.PI) / 2 + end * 0.32],
      },
    );
  }
  brass.ball([0.035, 0.035, 0.035], DYE.weld, { at: [0, 1.29, 0] }, 7);
  node.addChild(world.mesh(brass, 'brass'));

  const spool = new Container3D();
  spool.position.set(-0.24, 0.09, 0);
  const wound = meshBuilder();
  const [thread = DYE.linen] = worn.thread;
  const rings: [number, number][] = [
    [0.001, -0.27],
    [0.17, -0.27],
    [0.17, -0.22],
    [0.09, -0.22],
  ];
  for (let i = 0; i <= 10; i++) rings.push([i % 2 ? 0.142 : 0.128, -0.2 + i * 0.04]);
  rings.push([0.09, 0.22], [0.17, 0.22], [0.17, 0.27], [0.001, 0.27]);
  wound.lathe(
    rings,
    10,
    (ring) => {
      if (ring < 3 || ring > rings.length - 5) return DYE.oakLight;
      return worn.thread[Math.floor(ring / 2) % worn.thread.length] ?? thread;
    },
    { turn: [0, 0, -Math.PI / 2] },
  );
  wound.tube(
    [
      [-0.31, 0, 0],
      [0.31, 0, 0],
    ],
    0.025,
    DYE.oakDark,
  );
  spool.addChild(world.mesh(wound, 'wood'));
  node.addChild(spool);

  const spars = meshBuilder();
  spars.tube(
    [
      [0.2, -0.06, 0],
      [0.2, 1.27, 0],
    ],
    [0.035, 0.022],
    DYE.oakLight,
    6,
  );
  spars.tube(
    [
      [0.2, 0.3, 0],
      [-0.66, 0.36, 0.02],
    ],
    0.017,
    DYE.oakLight,
  );
  spars.tube(
    [
      [0.2, 1.14, 0],
      [-0.2, 1.0, 0.02],
    ],
    0.015,
    DYE.oakLight,
  );
  // Stays.
  spars.tube(
    [
      [0.2, 1.25, 0],
      [1.08, 0.13, 0],
    ],
    0.005,
    DYE.linen,
    3,
  );
  spars.tube(
    [
      [0.2, 1.25, 0],
      [-1.0, 0.12, 0],
    ],
    0.005,
    DYE.linen,
    3,
  );
  // Crates and a coil, so the deck is lived in.
  spars.box([0.16, 0.12, 0.16], DYE.oakLight, { at: [0.48, 0.02, 0.03], turn: [0, 0.4, 0] });
  spars.box([0.17, 0.02, 0.17], DYE.oakDark, { at: [0.48, 0.02, 0.03], turn: [0, 0.4, 0] });
  node.addChild(world.mesh(spars, 'wood'));

  const sail = new Container3D();
  sail.position.set(0.19, 0.31, 0);
  const cloth = meshBuilder();
  const COLS = 7;
  const ROWS = 9;
  const point = (c: number, r: number): V3 => {
    const u = c / COLS;
    const v = r / ROWS;
    const foot: V3 = [lerp(0, -0.84, u), lerp(0, 0.06, u), 0];
    const head: V3 = [lerp(0, -0.38, u), lerp(0.83, 0.7, u), 0];
    const billow = Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 0.9 + 0.15) * 0.1;
    return [lerp(foot[0], head[0], v), lerp(foot[1], head[1], v), billow];
  };
  for (let r = 0; r < ROWS; r++) {
    const stripe =
      worn.sail[Math.floor(r / (worn.sail.length > 2 ? 1 : 2)) % worn.sail.length] ?? DYE.linen;
    for (let c = 0; c < COLS; c++) {
      // One darned patch, the rest barely varied.
      const patch =
        c === 4 && r === 2 ? mix(stripe, DYE.woad, 0.45) : mix(stripe, DYE.walnut, rand() * 0.035);
      cloth.quad(point(c, r), point(c + 1, r), point(c + 1, r + 1), point(c, r + 1), patch);
    }
  }
  for (let r = 0; r < ROWS; r++) {
    const [x, y, z] = point(COLS, r);
    const [, y1] = point(COLS, r + 1);
    cloth.tube([[x, y, z], point(COLS, r + 1)], 0.011, DYE.oakDark, 4);
    cloth.box([0.05, 0.012, 0.012], DYE.linen, { at: [x + 0.035, (y + y1) / 2, z + 0.012] });
  }
  sail.addChild(world.mesh(cloth, 'cloth'));
  node.addChild(sail);

  const pennant = new Container3D();
  pennant.position.set(0.2, 1.24, 0);
  const flag = meshBuilder();
  flag.tri([0, 0, 0], [-0.34, -0.03, 0.03], [0, -0.11, 0], worn.thread[1] ?? DYE.madder);
  pennant.addChild(world.mesh(flag, 'cloth'));
  node.addChild(pennant);

  // Bobbin, the brass spool-bird, at the prow.
  const bird = new Container3D();
  bird.position.set(0.78, 0.13, 0);
  const b = meshBuilder();
  b.lathe(
    [
      [0.001, 0],
      [0.07, 0.005],
      [0.07, 0.025],
      [0.045, 0.035],
      [0.075, 0.08],
      [0.045, 0.125],
      [0.001, 0.13],
    ],
    8,
    DYE.brass,
  );
  b.ball([0.05, 0.047, 0.047], 0xd9ad5c, { at: [0.035, 0.165, 0] }, 8);
  b.lathe(
    [
      [0.017, 0],
      [0.001, 0.075],
    ],
    5,
    DYE.weld,
    { at: [0.075, 0.163, 0], turn: [0, 0, -Math.PI / 2 - 0.15] },
  );
  b.tri([-0.05, 0.08, 0], [-0.17, 0.15, 0.05], [-0.17, 0.12, -0.05], DYE.brass);
  b.tri([-0.05, 0.08, 0], [-0.18, 0.09, 0.02], [-0.17, 0.12, -0.05], 0xa57c36);
  b.ball([0.013, 0.013, 0.013], DYE.walnut, { at: [0.07, 0.18, 0.032] }, 5);
  b.ball([0.013, 0.013, 0.013], DYE.walnut, { at: [0.07, 0.18, -0.032] }, 5);
  bird.addChild(world.mesh(b, 'brass'));
  node.addChild(bird);

  const lantern = meshBuilder();
  lantern.ball([0.045, 0.06, 0.045], 0xffcf6a, { at: [-0.86, 0.2, 0] }, 7);
  node.addChild(world.mesh(lantern, 'glow'));
  const cage = meshBuilder();
  cage.tube(
    [
      [-0.86, 0.05, 0],
      [-0.86, 0.14, 0],
    ],
    0.014,
    DYE.oakDark,
  );
  cage.lathe(
    [
      [0.06, 0],
      [0.001, 0.05],
    ],
    6,
    DYE.walnut,
    { at: [-0.86, 0.255, 0] },
  );
  node.addChild(world.mesh(cage, 'wood'));

  return { node, sail, spool, pennant, bird };
}
