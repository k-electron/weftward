/** A floating isle: a mossy top, rock tapering to a point, and the loose threads it came away with. */
import { rng } from '../math.ts';
import { type MeshBuilder, meshBuilder, type V3 } from '../mesh-builder.ts';
import { DYE, mix } from '../palette.ts';

const SIDES = 16;

/** Top surface radius 1 at y = 0. `squash` flattens it front to back. */
export function buildIsle(
  seed: number,
  detail: 'home' | 'main' | 'far' = 'main',
  squash = 0.62,
): MeshBuilder {
  const rand = rng(seed);
  const b = meshBuilder();
  const sides = detail === 'far' ? 9 : SIDES + 8;
  const jitter = Array.from({ length: sides }, () => 0.86 + rand() * 0.28);
  const layers: [number, number][] = [
    [0.02, -1.25],
    [0.2, -0.98],
    [0.36, -0.7],
    [0.55, -0.55],
    [0.78, -0.3],
    [0.93, -0.16],
    [1.04, -0.05],
    [1, 0],
  ];
  const rock = [DYE.stoneDark, 0x55495a, DYE.stone, 0x6e5a58, DYE.oakDark, DYE.walnut];
  b.lathe(
    layers,
    sides,
    (ring, side) => {
      if (ring >= 6) return mix(DYE.moss, DYE.mossDark, rand() * 0.5);
      const base = rock[Math.min(ring, rock.length - 1)] as number;
      return mix(base, side % 2 ? DYE.walnut : DYE.stone, rand() * 0.22);
    },
    { at: [0, 0, 0] },
    (ring, side) => (jitter[side] as number) * (ring >= 6 ? 1 : 0.85 + rand() * 0.3),
  );
  // Turf, domed a little so the top catches light.
  b.lathe(
    [
      [1, 0],
      [0.7, 0.055],
      [0.35, 0.085],
      [0.001, 0.09],
    ],
    sides,
    () => mix(mix(DYE.moss, DYE.verdigris, rand() * 0.4), DYE.mossDark, rand() * 0.45),
    {},
    (ring, side) => (ring === 0 ? (jitter[side] as number) : 0.93 + rand() * 0.14),
  );
  squashBack(b, squash);

  const tufts = detail === 'far' ? 5 : 46;
  for (let i = 0; i < tufts; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.45 + Math.sqrt(rand()) * 0.5;
    const at: V3 = [Math.cos(a) * r, 0.04, Math.sin(a) * r * squash];
    const h = 0.04 + rand() * 0.05;
    const green = mix(DYE.moss, DYE.weld, rand() * 0.3);
    for (const lean of [-0.6, 0, 0.6]) {
      b.tri(
        [at[0] - 0.008, at[1], at[2]],
        [at[0] + 0.008, at[1], at[2]],
        [at[0] + lean * h, at[1] + h, at[2]],
        green,
      );
    }
  }
  // Frayed threads trailing from the underside.
  const strands = detail === 'far' ? 3 : 14;
  // The home isle is drawn three times the size, so its threads are spun finer.
  const gauge = detail === 'home' ? 0.4 : 1;
  const dyes = [DYE.linen, DYE.woad, DYE.weld, DYE.linen, DYE.madder];
  for (let i = 0; i < strands; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.2 + rand() * 0.6;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r * squash;
    const top = -1.0 + r * 0.95;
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
  return b;
}

function squashBack(b: MeshBuilder, squash: number): void {
  const { positions, normals } = b.raw();
  for (let i = 0; i < positions.length; i += 3) {
    positions[i + 2] = (positions[i + 2] as number) * squash;
    const nx = normals[i] as number;
    const ny = normals[i + 1] as number;
    const nz = (normals[i + 2] as number) / squash;
    const l = Math.hypot(nx, ny, nz) || 1;
    normals[i] = nx / l;
    normals[i + 1] = ny / l;
    normals[i + 2] = nz / l;
  }
}
