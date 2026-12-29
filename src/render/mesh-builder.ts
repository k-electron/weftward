/**
 * Builds flat-shaded, vertex-coloured meshes from a few hand tools. Each model becomes one mesh, so
 * a whole shuttle or isle costs one draw.
 */
import { linear } from './palette.ts';

export type V3 = [number, number, number];

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
}

export interface Place {
  at?: V3;
  /** Euler turn in radians, applied x then y then z, before moving to `at`. */
  turn?: V3;
}

export function turn(p: V3, [rx, ry, rz]: V3): V3 {
  let [x, y, z] = p;
  let a = Math.cos(rx);
  let b = Math.sin(rx);
  [y, z] = [y * a - z * b, y * b + z * a];
  a = Math.cos(ry);
  b = Math.sin(ry);
  [x, z] = [x * a + z * b, z * a - x * b];
  a = Math.cos(rz);
  b = Math.sin(rz);
  [x, y] = [x * a - y * b, x * b + y * a];
  return [x, y, z];
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

interface MeshArrays {
  positions: number[];
  normals: number[];
  colors: number[];
}

export function meshBuilder() {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  /**
   * With an `inside` point the triangle is turned to face away from it; without one the given
   * winding is kept (flat, two-sided things).
   */
  function tri(a: V3, b: V3, c: V3, color: number, inside: V3 | null = null): void {
    let n = cross(sub(b, a), sub(c, a));
    const length = Math.hypot(n[0], n[1], n[2]);
    if (length < 1e-10) return;
    const flip = inside !== null && dot(n, sub(a, inside)) < 0;
    const s = (flip ? -1 : 1) / length;
    n = [n[0] * s, n[1] * s, n[2] * s];
    const [r, g, bl] = linear(color);
    // A touch darker underneath, so shapes read without shadow maps.
    const shade = 1 - Math.max(0, -n[1]) * 0.35;
    for (const p of flip ? [a, c, b] : [a, b, c]) {
      positions.push(p[0], p[1], p[2]);
      normals.push(n[0], n[1], n[2]);
      colors.push(r * shade, g * shade, bl * shade, 1);
    }
  }

  function quad(a: V3, b: V3, c: V3, d: V3, color: number, inside: V3 | null = null): void {
    tri(a, b, c, color, inside);
    tri(a, c, d, color, inside);
  }

  const placer =
    (place: Place) =>
    (p: V3): V3 =>
      add(place.turn ? turn(p, place.turn) : p, place.at ?? [0, 0, 0]);

  function box(size: V3, color: number, place: Place = {}): void {
    const x = size[0] / 2;
    const y = size[1] / 2;
    const z = size[2] / 2;
    const to = placer(place);
    const c0 = to([-x, -y, -z]);
    const c1 = to([x, -y, -z]);
    const c2 = to([x, y, -z]);
    const c3 = to([-x, y, -z]);
    const c4 = to([-x, -y, z]);
    const c5 = to([x, -y, z]);
    const c6 = to([x, y, z]);
    const c7 = to([-x, y, z]);
    const mid = to([0, 0, 0]);
    quad(c0, c1, c2, c3, color, mid);
    quad(c4, c5, c6, c7, color, mid);
    quad(c0, c4, c7, c3, color, mid);
    quad(c1, c5, c6, c2, color, mid);
    quad(c3, c2, c6, c7, color, mid);
    quad(c0, c1, c5, c4, color, mid);
  }

  /**
   * Turned on a lathe around +y. `rings` are [radius, height]; `wobble` scales the radius per
   * (ring, side) for hand-made or rocky shapes.
   */
  function lathe(
    rings: [number, number][],
    sides: number,
    color: number | ((ring: number, side: number) => number),
    place: Place = {},
    wobble?: (ring: number, side: number) => number,
  ): void {
    const to = placer(place);
    const grid = rings.map(([radius, y], ring) =>
      Array.from({ length: sides }, (_, side): V3 => {
        const a = (side / sides) * Math.PI * 2;
        const k = radius * (wobble ? wobble(ring, side) : 1);
        return to([Math.cos(a) * k, y, Math.sin(a) * k]);
      }),
    );
    for (let i = 0; i < rings.length - 1; i++) {
      const [r0, y0] = rings[i] as [number, number];
      const [r1, y1] = rings[i + 1] as [number, number];
      // Flat ends face up or down, not away from the axis.
      const from = to([0, y0 === y1 ? y0 + (r1 < r0 ? -1 : 1) : (y0 + y1) / 2, 0]);
      const low = grid[i] as V3[];
      const high = grid[i + 1] as V3[];
      for (let s = 0; s < sides; s++) {
        const t = (s + 1) % sides;
        const c = typeof color === 'number' ? color : color(i, s);
        quad(low[s] as V3, low[t] as V3, high[t] as V3, high[s] as V3, c, from);
      }
    }
  }

  /** A faceted ellipsoid. */
  function ball(radius: V3, color: number, place: Place = {}, sides = 8): void {
    const bands = Math.max(3, Math.round(sides * 0.6));
    const to = placer(place);
    const point = (band: number, side: number): V3 => {
      const lat = (band / bands) * Math.PI - Math.PI / 2;
      const lon = (side / sides) * Math.PI * 2;
      return to([
        Math.cos(lat) * Math.cos(lon) * radius[0],
        Math.sin(lat) * radius[1],
        Math.cos(lat) * Math.sin(lon) * radius[2],
      ]);
    };
    const mid = to([0, 0, 0]);
    for (let i = 0; i < bands; i++) {
      for (let s = 0; s < sides; s++) {
        quad(point(i, s), point(i, s + 1), point(i + 1, s + 1), point(i + 1, s), color, mid);
      }
    }
  }

  /** A round stick or rope through `points`. */
  function tube(points: V3[], radius: number | number[], color: number, sides = 5): void {
    const rings = points.map((p, i) => {
      const a = points[Math.max(i - 1, 0)] as V3;
      const b = points[Math.min(i + 1, points.length - 1)] as V3;
      let dir = sub(b, a);
      const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
      dir = [dir[0] / len, dir[1] / len, dir[2] / len];
      let side = cross(dir, Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]);
      const sl = Math.hypot(side[0], side[1], side[2]) || 1;
      side = [side[0] / sl, side[1] / sl, side[2] / sl];
      const up = cross(dir, side);
      const r = typeof radius === 'number' ? radius : (radius[i] as number);
      return Array.from({ length: sides }, (_, s): V3 => {
        const t = (s / sides) * Math.PI * 2;
        const x = Math.cos(t) * r;
        const y = Math.sin(t) * r;
        return [
          p[0] + side[0] * x + up[0] * y,
          p[1] + side[1] * x + up[1] * y,
          p[2] + side[2] * x + up[2] * y,
        ];
      });
    });
    for (let i = 0; i < rings.length - 1; i++) {
      const a = points[i] as V3;
      const b = points[i + 1] as V3;
      const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      const r0 = rings[i] as V3[];
      const r1 = rings[i + 1] as V3[];
      for (let s = 0; s < sides; s++) {
        const t = (s + 1) % sides;
        quad(r0[s] as V3, r0[t] as V3, r1[t] as V3, r1[s] as V3, color, mid);
      }
    }
  }

  /** A flat shape cut out of board: `outline` in x and y, seen from `inside` it, `depth` thick. */
  function slab(
    outline: readonly [number, number][],
    inside: [number, number],
    depth: number,
    color: number,
    place: Place = {},
  ): void {
    const to = placer(place);
    const z = depth / 2;
    const mid = to([inside[0], inside[1], 0]);
    for (let i = 0; i < outline.length; i++) {
      const [ax, ay] = outline[i] as [number, number];
      const [bx, by] = outline[(i + 1) % outline.length] as [number, number];
      tri(to([inside[0], inside[1], z]), to([ax, ay, z]), to([bx, by, z]), color, mid);
      tri(to([inside[0], inside[1], -z]), to([ax, ay, -z]), to([bx, by, -z]), color, mid);
      quad(to([ax, ay, z]), to([bx, by, z]), to([bx, by, -z]), to([ax, ay, -z]), color, mid);
    }
  }

  /** Copies another builder's triangles in, stretched by `scale` and then moved to `at`. */
  function add3(from: { raw(): MeshArrays }, scale: V3, at: V3 = [0, 0, 0]): void {
    const other = from.raw();
    for (let i = 0; i < other.positions.length; i += 3) {
      const n: V3 = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const axis = k as 0 | 1 | 2;
        positions.push((other.positions[i + k] as number) * scale[axis] + at[axis]);
        n[axis] = (other.normals[i + k] as number) / scale[axis];
      }
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      normals.push(n[0] / l, n[1] / l, n[2] / l);
    }
    colors.push(...other.colors);
  }

  return {
    tri,
    quad,
    box,
    lathe,
    ball,
    tube,
    slab,
    add: add3,
    raw: (): MeshArrays => ({ positions, normals, colors }),
    build(): MeshData {
      const count = positions.length / 3;
      const indices = new Uint32Array(count);
      for (let i = 0; i < count; i++) indices[i] = i;
      return {
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        colors: new Float32Array(colors),
        indices,
      };
    },
  };
}

export type MeshBuilder = ReturnType<typeof meshBuilder>;
