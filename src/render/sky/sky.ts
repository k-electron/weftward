import { Buffer, BufferUsage, Geometry, Mesh, Shader, UniformGroup } from 'pixi.js';
import { GLSL_FRAGMENT, GLSL_VERTEX, PATCHES, WGSL } from './shader.ts';

export const SkyMode = { crossing: 0, torn: 1, isles: 2, cloth: 3 } as const;

export interface Sky {
  readonly mesh: Mesh<Geometry, Shader>;
  /** Write these freely; `flush` uploads once a frame. */
  readonly u: {
    uShake: Float32Array;
    /** top px, height px, progress 0..1, opacity */
    uBand: Float32Array;
    /** centre y px, half height px, strength */
    uCalm: Float32Array;
    /** centre x, y, radius x, radius y */
    uTear: Float32Array;
    /** x, y, radius, strength */
    uGlow: Float32Array;
    /** per patch: x, y, radius, how woven 0..1 */
    uPatch: Float32Array;
    uFell: number;
    uMode: number;
    uTime: number;
    uDim: number;
    uLight: number;
  };
  resize(w: number, h: number): void;
  /** Back to a plain sky before a scene sets it up. */
  reset(): void;
  flush(): void;
  destroy(): void;
}

export function createSky(): Sky {
  const vec = (size: number) => new Float32Array(size);
  // Field order must match the WGSL struct.
  const uniforms = new UniformGroup({
    uRes: { value: vec(2), type: 'vec2<f32>' },
    uShake: { value: vec(2), type: 'vec2<f32>' },
    uBand: { value: vec(4), type: 'vec4<f32>' },
    uCalm: { value: vec(4), type: 'vec4<f32>' },
    uTear: { value: vec(4), type: 'vec4<f32>' },
    uGlow: { value: vec(4), type: 'vec4<f32>' },
    uPatch: { value: vec(4 * PATCHES), type: 'vec4<f32>', size: PATCHES },
    uFell: { value: 0, type: 'f32' },
    uMode: { value: 0, type: 'f32' },
    uTime: { value: 0, type: 'f32' },
    uDim: { value: 1, type: 'f32' },
    uLight: { value: 1, type: 'f32' },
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
  mesh.eventMode = 'none';
  const u = uniforms.uniforms as unknown as Sky['u'] & { uRes: Float32Array };

  return {
    mesh,
    u,
    resize(w, h) {
      u.uRes[0] = w;
      u.uRes[1] = h;
    },
    reset() {
      u.uBand.fill(0);
      u.uCalm.fill(0);
      u.uGlow.fill(0);
      u.uPatch.fill(0);
      u.uShake.fill(0);
      u.uFell = u.uRes[1] as number;
      u.uDim = 1;
    },
    flush: () => uniforms.update(),
    destroy() {
      mesh.destroy();
      geometry.destroy(true);
      shader.destroy();
    },
  };
}
