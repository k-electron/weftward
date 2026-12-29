/**
 * The sky is costly per pixel and hardly ever changes, so it is drawn into a texture and only the
 * rectangle that did change is drawn again. Most frames just copy it to the screen.
 */
import {
  Buffer,
  BufferUsage,
  Geometry,
  Mesh,
  type Renderer,
  RenderTexture,
  Shader,
  Sprite,
  UniformGroup,
} from 'pixi.js';
import { type Dyes, PLAIN_DYES } from '../dyes.ts';
import { GLSL_FRAGMENT, GLSL_VERTEX, MARGIN, PATCHES, WGSL } from './shader.ts';

export const SkyMode = { crossing: 0, torn: 1, isles: 2, cloth: 3 } as const;

/** The stars and dye wash drift so slowly that a few steps a second look the same as sixty. */
const TIME_STEP = 0.15;

function writeDye(into: Float32Array, at: number, hex: number, w: number): void {
  into[at] = ((hex >> 16) & 255) / 255;
  into[at + 1] = ((hex >> 8) & 255) / 255;
  into[at + 2] = (hex & 255) / 255;
  into[at + 3] = w;
}

export interface Sky {
  readonly node: Sprite;
  /** Write these freely; `flush` redraws what they changed. */
  readonly u: {
    /** top px, height px, progress 0..1, opacity */
    uBand: Float32Array;
    /** centre y px, half height px, strength, how far bright dyes are capped under words */
    uCalm: Float32Array;
    /** centre x, y, radius x, radius y */
    uTear: Float32Array;
    /** x, y, radius, strength */
    uGlow: Float32Array;
    /** per patch: centre x, y, extra light, how woven 0..1 */
    uPatch: Float32Array;
    /** how far the whole sky has faded in at once, 0..1 */
    uWhole: number;
    /** 0..1: fuller colour and more light, for the finished sky of the finale. */
    uRich: number;
    uFell: number;
    uMode: number;
    uTime: number;
    uDim: number;
    uLight: number;
  };
  /** The dyes of the cloth, and how strongly they tint the bare sky (0 leaves it plain). */
  dye(dyes: Dyes, tint: number): void;
  /** The dyes of one patch; `gilt` 0..1 turns its joins gold. */
  patchDye(index: number, dyes: Dyes, gilt?: number): void;
  /** Call after the renderer's size or resolution changes. */
  resize(w: number, h: number): void;
  /** Back to a plain sky before a scene sets it up. */
  reset(): void;
  shake(x: number, y: number): void;
  flush(): void;
  destroy(): void;
}

export function createSky(renderer: Renderer): Sky {
  const vec = (size: number) => new Float32Array(size);
  // Field order must match the WGSL struct.
  const uniforms = new UniformGroup({
    uRes: { value: vec(2), type: 'vec2<f32>' },
    // WebGL stores a render texture the other way up.
    uFlip: { value: renderer.name === 'webgpu' ? -1 : 1, type: 'f32' },
    uRect: { value: vec(4), type: 'vec4<f32>' },
    uBand: { value: vec(4), type: 'vec4<f32>' },
    uCalm: { value: vec(4), type: 'vec4<f32>' },
    uTear: { value: vec(4), type: 'vec4<f32>' },
    uGlow: { value: vec(4), type: 'vec4<f32>' },
    uDyeA: { value: vec(4), type: 'vec4<f32>' },
    uDyeB: { value: vec(4), type: 'vec4<f32>' },
    uPatch: { value: vec(4 * PATCHES), type: 'vec4<f32>', size: PATCHES },
    uPatchA: { value: vec(4 * PATCHES), type: 'vec4<f32>', size: PATCHES },
    uPatchB: { value: vec(4 * PATCHES), type: 'vec4<f32>', size: PATCHES },
    uFell: { value: 0, type: 'f32' },
    uMode: { value: 0, type: 'f32' },
    uTime: { value: 0, type: 'f32' },
    uDim: { value: 1, type: 'f32' },
    uLight: { value: 1, type: 'f32' },
    uWhole: { value: 0, type: 'f32' },
    uRich: { value: 0, type: 'f32' },
  });
  const geometry = new Geometry({
    attributes: {
      aPosition: {
        buffer: new Buffer({
          data: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
          usage: BufferUsage.VERTEX,
        }),
        format: 'float32x2',
      },
    },
    indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
  const shader = Shader.from({
    gl: { vertex: GLSL_VERTEX, fragment: GLSL_FRAGMENT },
    gpu: {
      vertex: { source: WGSL, entryPoint: 'mainVert' },
      fragment: { source: WGSL, entryPoint: 'mainFrag' },
    },
    resources: { sky: uniforms },
  });
  const mesh = new Mesh({ geometry, shader });
  // The quad is positioned in the shader, so Pixi must not cull it by its 1x1 bounds.
  mesh.cullable = false;

  const u = uniforms.uniforms as unknown as Sky['u'] & {
    uRes: Float32Array;
    uRect: Float32Array;
    uDyeA: Float32Array;
    uDyeB: Float32Array;
    uPatchA: Float32Array;
    uPatchB: Float32Array;
  };
  const node = new Sprite();
  node.blendMode = 'none';
  let texture: RenderTexture | null = null;
  let margin = MARGIN;
  let stale = true;

  // What the texture was last drawn with.
  const drawn = {
    band: vec(4),
    calm: vec(4),
    tear: vec(4),
    glow: vec(4),
    patch: vec(4 * PATCHES),
    dyeA: vec(4),
    dyeB: vec(4),
    patchA: vec(4 * PATCHES),
    patchB: vec(4 * PATCHES),
    whole: 0,
    rich: 0,
    fell: 0,
    mode: 0,
    time: 0,
    dim: 1,
    light: 1,
  };

  /** Whether any value is further than `px` from what was drawn; those from `share` on are 0..1. */
  function moved(now: Float32Array, was: Float32Array, px: number, share = 3): boolean {
    for (let i = 0; i < now.length; i++) {
      const limit = i % 4 >= share && px > 0 ? 0.004 : px;
      if (Math.abs((now[i] as number) - (was[i] as number)) > limit) return true;
    }
    return false;
  }

  /** Whether every patch is woven, so no bare sky is left to drift. */
  function mended(): boolean {
    for (let i = 3; i < u.uPatch.length; i += 4) if ((u.uPatch[i] as number) < 1) return false;
    return true;
  }

  let left = 0;
  let top = 0;
  let right = 0;
  let bottom = 0;
  function add(x0: number, y0: number, x1: number, y1: number): void {
    left = Math.min(left, x0);
    top = Math.min(top, y0);
    right = Math.max(right, x1);
    bottom = Math.max(bottom, y1);
  }
  /** The full width, from y0 to y1. */
  const rows = (y0: number, y1: number) => add(-MARGIN, y0, (u.uRes[0] as number) + MARGIN, y1);

  /** Gathers the rectangle that no longer matches the uniforms. */
  function changed(): void {
    const h = u.uRes[1] as number;
    const s = Math.min(Math.max(h / 900, 0.8), 1.6);
    left = top = Number.POSITIVE_INFINITY;
    right = bottom = Number.NEGATIVE_INFINITY;
    const all =
      stale ||
      u.uMode !== drawn.mode ||
      u.uLight !== drawn.light ||
      Math.abs(u.uDim - drawn.dim) > 0.002 ||
      Math.abs(u.uWhole - drawn.whole) > 0.004 ||
      Math.abs(u.uRich - drawn.rich) > 0.004 ||
      moved(u.uTear, drawn.tear, 0.5) ||
      moved(u.uDyeA, drawn.dyeA, 0) ||
      moved(u.uDyeB, drawn.dyeB, 0) ||
      moved(u.uPatchA, drawn.patchA, 0) ||
      moved(u.uPatchB, drawn.patchB, 0) ||
      // The light and the weaving of a patch are 0..1, its place is px.
      moved(u.uPatch, drawn.patch, 0.5, 2);

    if (moved(u.uBand, drawn.band, 0)) {
      for (const b of [drawn.band, u.uBand]) {
        if ((b[3] as number) > 0)
          rows((b[0] as number) - 1, (b[0] as number) + (b[1] as number) + 1);
      }
      drawn.band.set(u.uBand);
    }
    if (moved(u.uCalm, drawn.calm, 0.5, 2)) {
      for (const c of [drawn.calm, u.uCalm]) {
        const reach = (c[1] as number) * 2.4;
        if ((c[2] as number) > 0) {
          // The help and "Esc pause" are capped all the way down.
          rows(
            (c[0] as number) - reach,
            (c[3] as number) > 0 ? h + MARGIN : (c[0] as number) + reach,
          );
        }
      }
      drawn.calm.set(u.uCalm);
    }
    if (moved(u.uGlow, drawn.glow, 1.5)) {
      for (const g of [drawn.glow, u.uGlow]) {
        const [x, y, r, strength] = g as unknown as [number, number, number, number];
        if (strength > 0) add(x - r, y - r, x + r, y + r);
      }
      drawn.glow.set(u.uGlow);
    }
    if (Math.abs(u.uFell - drawn.fell) > 0.4) {
      rows(Math.min(u.uFell, drawn.fell) - 40 * s, h + MARGIN);
      drawn.fell = u.uFell;
    }
    // Only bare sky moves with time: all of it where torn, else what is above the fell.
    const bare = u.uMode !== SkyMode.cloth && !(u.uMode === SkyMode.isles && mended());
    if (bare && Math.abs(u.uTime - drawn.time) >= TIME_STEP) {
      rows(-MARGIN, u.uMode === SkyMode.torn ? h + MARGIN : u.uFell + 40 * s);
      drawn.time = u.uTime;
    }
    if (all) {
      rows(-MARGIN, h + MARGIN);
      drawn.tear.set(u.uTear);
      drawn.patch.set(u.uPatch);
      drawn.dyeA.set(u.uDyeA);
      drawn.dyeB.set(u.uDyeB);
      drawn.patchA.set(u.uPatchA);
      drawn.patchB.set(u.uPatchB);
      drawn.whole = u.uWhole;
      drawn.rich = u.uRich;
      drawn.mode = u.uMode;
      drawn.light = u.uLight;
      drawn.dim = u.uDim;
      drawn.time = u.uTime;
      stale = false;
    }
  }

  return {
    node,
    u,
    dye({ main, second }, tint) {
      writeDye(u.uDyeA, 0, main, tint);
      writeDye(u.uDyeB, 0, second, 0);
    },
    patchDye(index, { main, second }, gilt = 0) {
      writeDye(u.uPatchA, index * 4, main, gilt);
      writeDye(u.uPatchB, index * 4, second, 0);
    },
    resize(w, h) {
      const { resolution } = renderer;
      const same = texture?.source.resolution === resolution && u.uRes[0] === w && u.uRes[1] === h;
      u.uRes[0] = w;
      u.uRes[1] = h;
      stale = true;
      // A whole number of device pixels, so the copy to the screen stays sharp.
      margin = Math.ceil(MARGIN * resolution) / resolution;
      node.position.set(-margin, -margin);
      if (same) return;
      const old = texture;
      texture = RenderTexture.create({
        width: w + margin * 2,
        height: h + margin * 2,
        resolution,
        scaleMode: 'nearest',
      });
      node.texture = texture;
      old?.destroy(true);
    },
    reset() {
      u.uBand.fill(0);
      u.uCalm.fill(0);
      u.uGlow.fill(0);
      u.uPatch.fill(0);
      u.uWhole = 0;
      u.uRich = 0;
      writeDye(u.uDyeA, 0, PLAIN_DYES.main, 0);
      writeDye(u.uDyeB, 0, PLAIN_DYES.second, 0);
      u.uFell = u.uRes[1] as number;
      u.uDim = 1;
    },
    shake(x, y) {
      const resolution = renderer.resolution;
      node.position.set(
        Math.round(x * resolution) / resolution - margin,
        Math.round(y * resolution) / resolution - margin,
      );
    },
    flush() {
      if (!texture) return;
      changed();
      const w = u.uRes[0] as number;
      const h = u.uRes[1] as number;
      left = Math.max(left, -MARGIN);
      top = Math.max(top, -MARGIN);
      right = Math.min(right, w + MARGIN);
      bottom = Math.min(bottom, h + MARGIN);
      if (right <= left || bottom <= top) return;
      u.uRect[0] = left;
      u.uRect[1] = top;
      u.uRect[2] = right;
      u.uRect[3] = bottom;
      uniforms.update();
      renderer.render({ container: mesh, target: texture, clear: false });
    },
    destroy() {
      node.destroy();
      texture?.destroy(true);
      mesh.destroy();
      geometry.destroy(true);
      shader.destroy();
    },
  };
}
