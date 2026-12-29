/** Flecks of moth dust: they puff out, hang, then stream home to the shuttle. */
import { Container, Sprite } from 'pixi.js';
import { rng } from '../math.ts';
import type { Textures } from '../textures.ts';
import type { Point2 } from './needles.ts';

const POOL = 260;

interface Fleck {
  sprite: Sprite;
  age: number;
  life: number;
  vx: number;
  vy: number;
  size: number;
  home: boolean;
}

export interface Dust {
  node: Container;
  /** `home` flecks end at the sink; others just settle and fade. */
  puff(x: number, y: number, count: number, color: number, home: boolean, spread?: number): void;
  update(dt: number, sink: Point2, u: number): void;
  clear(): void;
}

export function createDust(textures: Textures): Dust {
  const node = new Container();
  const rand = rng(5);
  const flecks: Fleck[] = Array.from({ length: POOL }, () => {
    const sprite = new Sprite(textures.mote);
    sprite.anchor.set(0.5);
    sprite.visible = false;
    node.addChild(sprite);
    return { sprite, age: -1, life: 1, vx: 0, vy: 0, size: 1, home: false };
  });
  let next = 0;

  return {
    node,

    puff(x, y, count, color, home, spread = 1) {
      for (let i = 0; i < count; i++) {
        const f = flecks[next] as Fleck;
        next = (next + 1) % POOL;
        const a = rand() * Math.PI * 2;
        const speed = (30 + rand() * 120) * spread;
        f.age = 0;
        f.life = home ? 0.9 + rand() * 0.5 : 0.45 + rand() * 0.45;
        f.vx = Math.cos(a) * speed;
        f.vy = Math.sin(a) * speed - 30;
        f.size = 0.45 + rand() * 0.75;
        f.home = home;
        f.sprite.position.set(x, y);
        f.sprite.tint = color;
        f.sprite.rotation = rand() * 3;
        f.sprite.visible = true;
      }
    },

    update(dt, sink, u) {
      for (const f of flecks) {
        if (f.age < 0) continue;
        f.age += dt;
        const t = f.age / f.life;
        const s = f.sprite;
        if (t >= 1) {
          f.age = -1;
          s.visible = false;
          continue;
        }
        const drag = Math.exp(-3.4 * dt);
        f.vx *= drag;
        f.vy = f.vy * drag + (f.home ? 0 : 55 * dt);
        s.x += f.vx * dt * u;
        s.y += f.vy * dt * u;
        if (f.home && t > 0.28) {
          const pull = 1 - Math.exp(-((t - 0.28) ** 2) * 34 * dt);
          s.x += (sink.x - s.x) * pull;
          s.y += (sink.y - s.y) * pull;
        }
        s.alpha = Math.min(1, (1 - t) * 3.2);
        s.scale.set(f.size * (f.home ? 1 - t * 0.4 : 1) * (0.5 + u * 0.5));
      }
    },

    clear() {
      for (const f of flecks) {
        f.age = -1;
        f.sprite.visible = false;
      }
    },
  };
}
