/**
 * The 3D half of a scene: a transparent View3D over the sky, one warm lamp and a cool rim, and a
 * way to put things at screen positions so the composition holds at any window size.
 */
import {
  DirectionalLight,
  FlatMaterial,
  Geometry3D,
  Material3D,
  Mesh3D,
  Vector3,
  View3D,
} from '@pixi/3d';
import { FOV, type Frame, worldPerPx } from './layout.ts';
import type { MeshBuilder } from './mesh-builder.ts';

type Look = 'wood' | 'cloth' | 'brass' | 'glow';

/** `size` in px fixes the view for drawing into a picture; without it the view fills the canvas. */
export function createWorld(size?: { width: number; height: number }) {
  const view = new View3D({
    ...(size ?? { autoResize: true }),
    environment: { skyColor: 0x86a6d0, groundColor: 0x4a3428, intensity: 0.95 },
  });
  view.eventMode = 'none';
  view.camera.fov = FOV;
  view.camera.near = 0.2;
  view.camera.far = 120;
  view.camera.position.set(0, 0, 0);
  view.camera.lookAt({ x: 0, y: 0, z: -1 });

  const lamp = new DirectionalLight({ color: 0xffe2b0, intensity: 2.7 });
  lamp.position.set(-5, 6, 4);
  lamp.lookAt({ x: 0, y: 0, z: -4 });
  const rim = new DirectionalLight({ color: 0x6f9bd8, intensity: 1.2 });
  rim.position.set(6, 1, -10);
  rim.lookAt({ x: 0, y: 0, z: -4 });
  view.root.addChild(lamp, rim);

  const materials = new Map<Look, Material3D | FlatMaterial>();
  const geometries: Geometry3D[] = [];
  const owned: { destroy(): void }[] = [];

  function material(look: Look): Material3D | FlatMaterial {
    let m = materials.get(look);
    if (m) return m;
    m =
      look === 'glow'
        ? new FlatMaterial({ vertexColors: true, doubleSided: true })
        : new Material3D({
            vertexColors: true,
            roughness: look === 'brass' ? 0.42 : look === 'wood' ? 0.8 : 0.96,
            metallic: look === 'brass' ? 0.45 : 0,
            doubleSided: look === 'cloth',
          });
    materials.set(look, m);
    return m;
  }

  function geometry(b: MeshBuilder): Geometry3D {
    const g = new Geometry3D(b.build());
    geometries.push(g);
    return g;
  }

  function mesh(b: MeshBuilder, look: Look = 'wood'): Mesh3D {
    const m = new Mesh3D({ geometry: geometry(b), material: material(look) });
    m.castShadow = false;
    m.receiveShadow = false;
    return m;
  }

  const spot = new Vector3();

  return {
    view,
    material,
    geometry,
    mesh,
    /** World position that lands on screen point (x, y) at `depth` in front of the camera. */
    at(x: number, y: number, depth: number, f: Frame): Vector3 {
      const k = worldPerPx(depth, f.h);
      spot.x = (x - f.w / 2) * k;
      spot.y = -(y - f.h / 2) * k;
      spot.z = -depth;
      return spot;
    },
    /** Destroyed with the world. */
    own<T extends { destroy(): void }>(thing: T): T {
      owned.push(thing);
      return thing;
    },
    destroy() {
      view.removeFromParent();
      view.destroy({ children: true });
      for (const g of geometries) g.destroy();
      for (const m of materials.values()) m.destroy();
      for (const t of owned) t.destroy();
    },
  };
}

export type World = ReturnType<typeof createWorld>;
