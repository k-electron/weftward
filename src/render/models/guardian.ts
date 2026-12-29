/**
 * A guardian moth: large and strange, with embroidered wings. Each of the Ten gets its own dyes and
 * cut of wing. Wings are drawn once into a texture and hinged on the body.
 */
import { Container3D, FlatMaterial, Mesh3D, PlaneGeometry } from '@pixi/3d';
import { Graphics, type Renderer, type Texture } from 'pixi.js';
import { lerp, rng } from '../math.ts';
import { meshBuilder } from '../mesh-builder.ts';
import { DYE, mix } from '../palette.ts';
import { bake } from '../textures.ts';
import type { World } from '../world.ts';

const DYES: [ground: number, band: number, accent: number, eye: number][] = [
  [0x8d7b68, 0x5d4a55, 0xc9b58e, 0xe6b549],
  [0xb08968, 0x6a4a3c, 0xefe6d2, 0x5a9c86],
  [0x6f8f86, 0x3f5560, 0xd9d2b4, 0xc2492f],
  [0x9a5f55, 0x4f3448, 0xe0b07a, 0xefe6d2],
  [0x8a86a0, 0x454566, 0xd8ccb0, 0xe6b549],
  [0xa8935a, 0x5f5132, 0xefe6d2, 0x8f3526],
  [0x5f7a9a, 0x2f3f63, 0xc4d2d6, 0xe6b549],
  [0x7d8a5e, 0x3f4a36, 0xe6d9a8, 0x9a5f7a],
  [0x8f4a3a, 0x3b2a3f, 0xd99a5a, 0x93cbb7],
  [0x6e689a, 0x35305c, 0xb6c8da, 0xf6dc8f],
];

const W = 320;
const H = 420;

type Pt = [number, number];

function curve(from: Pt, parts: [Pt, Pt, Pt][], steps = 18): Pt[] {
  const out: Pt[] = [from];
  let p = from;
  for (const [a, b, c] of parts) {
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const u = 1 - t;
      out.push([
        u * u * u * p[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * c[0],
        u * u * u * p[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t * t * t * c[1],
      ]);
    }
    p = c;
  }
  return out;
}

const inset = (pts: Pt[], root: Pt, k: number): number[] =>
  pts.flatMap(([x, y]) => [lerp(root[0], x, k), lerp(root[1], y, k)]);

function stitches(g: Graphics, pts: Pt[], root: Pt, k: number, color: number, alpha = 1): void {
  for (let i = 0; i + 2 < pts.length; i += 4) {
    const [ax, ay] = pts[i] as Pt;
    const [bx, by] = pts[i + 2] as Pt;
    g.moveTo(lerp(root[0], ax, k), lerp(root[1], ay, k)).lineTo(
      lerp(root[0], bx, k),
      lerp(root[1], by, k),
    );
  }
  g.stroke({ color, width: 3.2, alpha, cap: 'round' });
}

function drawWing(level: number): Graphics {
  const [ground, band, accent, eye] = DYES[(level - 1) % DYES.length] as [
    number,
    number,
    number,
    number,
  ];
  const rand = rng(level * 31 + 5);
  const g = new Graphics();
  const root: Pt = [6, 196];
  const reach = 0.9 + rand() * 0.1;
  const hook = 20 + rand() * 46;
  const tail = 0.3 + rand() * 0.7;
  const fore = curve(root, [
    [
      [50, 90],
      [150, 12],
      [W * reach, 14 + rand() * 12],
    ],
    [
      [W * reach - 2, 62],
      [W * reach - hook, 92],
      [W * reach - 30, 150],
    ],
    [[228, 214], [110, 222], root],
  ]);
  const hind = curve(root, [
    [
      [110, 190],
      [250, 205],
      [246, 272],
    ],
    [
      [244, 330],
      [186, 322],
      [170, 352],
    ],
    [
      [150, 388],
      [190 - tail * 60, 372 + tail * 44],
      [120 - tail * 20, 340 + tail * 40],
    ],
    [[92, 330], [40, 290], root],
  ]);

  for (const [wing, spots, spotR] of [
    [hind, [150, 270] as Pt, 40],
    [fore, [204, 96] as Pt, 46],
  ] as const) {
    g.poly(inset(wing, root, 1)).fill(band);
    // Scalloped hem.
    for (let i = 6; i < wing.length - 8; i += 7) {
      const [x, y] = wing[i] as Pt;
      g.circle(lerp(root[0], x, 0.985), lerp(root[1], y, 0.985), 8).fill(band);
    }
    g.poly(inset(wing, root, 0.88)).fill(ground);
    g.poly(inset(wing, root, 0.66)).fill(mix(ground, accent, 0.32));
    g.poly(inset(wing, root, 0.6)).fill(mix(ground, band, 0.18));
    g.poly(inset(wing, root, 0.36)).fill(mix(band, DYE.walnut, 0.3));
    // Veins.
    for (let i = 8; i < wing.length - 8; i += 9) {
      const [x, y] = wing[i] as Pt;
      g.moveTo(root[0], root[1])
        .quadraticCurveTo(
          lerp(root[0], x, 0.55),
          lerp(root[1], y, 0.55) - 14,
          lerp(root[0], x, 0.87),
          lerp(root[1], y, 0.87),
        )
        .stroke({ color: mix(band, DYE.walnut, 0.4), width: 2.6, alpha: 0.85 });
    }
    // Weft ticks across the field, as though the wing were woven.
    for (let i = 0; i < 90; i++) {
      const [x, y] = wing[Math.floor(rand() * wing.length)] as Pt;
      const k = 0.4 + rand() * 0.45;
      const px = lerp(root[0], x, k);
      const py = lerp(root[1], y, k);
      g.moveTo(px - 5, py + 2)
        .lineTo(px + 5, py - 2)
        .stroke({ color: rand() > 0.5 ? accent : band, width: 2, alpha: 0.5 });
    }
    stitches(g, wing, root, 0.94, accent);
    stitches(g, wing, root, 0.63, accent, 0.8);
    for (let i = 10; i < wing.length - 14; i += 6) {
      const [x, y] = wing[i] as Pt;
      g.circle(lerp(root[0], x, 0.8), lerp(root[1], y, 0.8), 4.2 + rand() * 2).fill(accent);
    }
    // The eye.
    const [ex, ey] = spots;
    g.circle(ex, ey, spotR).fill(mix(band, DYE.walnut, 0.45));
    g.circle(ex, ey, spotR * 0.82).fill(accent);
    g.circle(ex, ey, spotR * 0.64).fill(eye);
    g.circle(ex, ey, spotR * 0.4).fill(DYE.indigoDeep);
    g.circle(ex + spotR * 0.13, ey - spotR * 0.13, spotR * 0.13).fill(DYE.linen);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      g.moveTo(ex + Math.cos(a) * spotR * 0.88, ey + Math.sin(a) * spotR * 0.88)
        .lineTo(ex + Math.cos(a) * spotR * 1.14, ey + Math.sin(a) * spotR * 1.14)
        .stroke({ color: accent, width: 3, cap: 'round' });
    }
  }
  return g;
}

export interface Guardian {
  node: Container3D;
  /** open 0 folded .. 1 spread; flap is added on top; shown 0 dusky .. 1 full colour. */
  pose(open: number, flap: number, shown: number): void;
  destroy(): void;
}

export function buildGuardian(world: World, renderer: Renderer, level: number): Guardian {
  const dyes = DYES[(level - 1) % DYES.length] as [number, number, number, number];
  const [ground, band, accent, eye] = dyes;
  const node = new Container3D();
  const texture: Texture = bake(renderer, drawWing(level), W, H);
  const material = new FlatMaterial({
    baseColorTexture: texture,
    alphaMode: 'mask',
    alphaCutoff: 0.5,
    doubleSided: true,
  });
  const plane = world.own(new PlaneGeometry({ width: 1.5, height: (1.5 * H) / W, flipV: true }));

  const hinges = [1, -1].map((side) => {
    const hinge = new Container3D();
    hinge.position.set(side * 0.08, 0.05, 0);
    const wing = new Mesh3D({ geometry: plane, material });
    wing.castShadow = false;
    // Root sits at (6, 196) of the drawing.
    wing.position.set(side * (0.75 - (6 / W) * 1.5), -(0.5 - 196 / H) * ((1.5 * H) / W), 0);
    wing.scale.x = side;
    hinge.addChild(wing);
    node.addChild(hinge);
    return hinge;
  });

  const b = meshBuilder();
  const fur = mix(band, DYE.walnut, 0.2);
  const ruff = mix(ground, DYE.linen, 0.3);
  const rand = rng(level);
  b.ball([0.17, 0.25, 0.17], fur, { at: [0, 0.14, 0.04] }, 9);
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2;
    const y = 0.24 + (rand() - 0.5) * 0.18;
    const r = 0.13 + rand() * 0.04;
    b.ball(
      [0.045, 0.055, 0.045],
      mix(ruff, fur, rand() * 0.5),
      { at: [Math.cos(a) * r, y, 0.05 + Math.sin(a) * r], turn: [rand(), rand(), rand()] },
      5,
    );
  }
  // Abdomen: stitched segments, tapering.
  for (let i = 0; i < 6; i++) {
    const r = 0.15 - i * 0.018;
    b.ball(
      [r, 0.09, r],
      i % 2 ? mix(accent, fur, 0.35) : fur,
      { at: [0, -0.1 - i * 0.11, 0.03] },
      9,
    );
  }
  b.ball([0.13, 0.12, 0.12], ruff, { at: [0, 0.43, 0.07] }, 8);
  for (const side of [1, -1]) {
    b.ball([0.07, 0.075, 0.06], DYE.walnut, { at: [side * 0.085, 0.45, 0.16] }, 8);
    // Feathered antennae.
    const stem: [number, number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      stem.push([side * (0.06 + t * t * 0.62 + t * 0.06), 0.52 + Math.sin(t * 2.2) * 0.5, 0.08]);
    }
    b.tube(stem, 0.016, ruff, 4);
    for (let i = 2; i <= 8; i++) {
      const [x, y, z] = stem[i] as [number, number, number];
      const len = 0.11 * (1 - Math.abs(i - 5) / 7);
      b.tube(
        [
          [x, y, z],
          [x + side * len * 0.9, y - len * 0.45, z],
        ],
        0.008,
        accent,
        3,
      );
      b.tube(
        [
          [x, y, z],
          [x - side * len * 0.35, y + len * 0.9, z],
        ],
        0.008,
        accent,
        3,
      );
    }
    // Legs, gripping the isle.
    for (let i = 0; i < 3; i++) {
      const y = 0.1 - i * 0.16;
      b.tube(
        [
          [side * 0.1, y, 0.12],
          [side * 0.3, y - 0.03, 0.22],
          [side * 0.33, y - 0.24, 0.16],
        ],
        [0.022, 0.016, 0.008],
        DYE.walnut,
        4,
      );
    }
  }
  node.addChild(world.mesh(b, 'wood'));
  const eyes = meshBuilder();
  for (const side of [1, -1]) {
    eyes.ball([0.022, 0.026, 0.015], eye, { at: [side * 0.07, 0.47, 0.22] }, 7);
  }
  node.addChild(world.mesh(eyes, 'glow'));

  const dusk: [number, number, number] = [0.46, 0.43, 0.56];
  return {
    node,
    pose(open, flap, shown) {
      const angle = lerp(1.12, 0.14, open) + flap;
      (hinges[0] as Container3D).rotation.y = -angle;
      (hinges[1] as Container3D).rotation.y = angle;
      material.baseColor = [
        lerp(dusk[0], 1, shown),
        lerp(dusk[1], 1, shown),
        lerp(dusk[2], 1, shown),
      ];
    },
    destroy() {
      material.destroy();
      texture.destroy(true);
    },
  };
}
