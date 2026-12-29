/**
 * Dev only: drives the stage with made-up events. Not part of the build.
 * URL: ?scene=crossing|homerow|title|quiet&level=1&mended=0.2&shot=1
 * Also: &passed=1,2 (homerow), &finale, &still (reduced motion), &dye=<finish id>.
 */
import type { Settings } from '../src/app/profile.ts';
import type { Requirement } from '../src/core/types.ts';
import { newGameSave, TOWN } from '../src/game/shop.ts';
import type { GameEvent, Moth, MothKind } from '../src/game/types.ts';
import type { StageApi, StageScene } from '../src/render/api.ts';
import { createStage } from '../src/render/stage.ts';

const params = new URLSearchParams(location.search);
if (params.has('shot')) document.body.classList.add('shot');

const settings: Settings = {
  master: 1,
  music: 1,
  sfx: 1,
  shake: 1,
  reduceMotion: params.has('still'),
  reduceFlash: params.has('noflash'),
  textSize: 1,
  highContrast: false,
  quality: (params.get('quality') as Settings['quality']) ?? 'auto',
};

const host = document.getElementById('stage') as HTMLElement;
const line = document.getElementById('line') as HTMLElement;
const info = document.getElementById('info') as HTMLElement;
const TEXT = 'fjf jfj dkd kdk fdj jkf asdf jkl; fada';

const stage: StageApi = await createStage(host, settings);
const level = Number(params.get('level') ?? 2);
const worn = { ...newGameSave().worn };
for (const slot of ['sail', 'hull', 'thread'] as const) worn[slot] = params.get(slot) ?? worn[slot];

const passed = (params.get('passed') ?? '1,2,3').split(',').filter(Boolean).map(Number);
const scenes: Record<string, StageScene> = {
  title: { name: 'title' },
  homerow: {
    name: 'homerow',
    town: params.get('town')?.split(',') ?? TOWN.map((t) => t.id),
    passed,
    level: passed.length + 1,
    worn,
    stars: Object.fromEntries(passed.map((p, i) => [p, ((i + 2) % 3) + 1])),
    finale: params.has('finale'),
  },
  crossing: {
    name: 'crossing',
    level,
    mended: Number(params.get('mended') ?? 0.2),
    worn,
    seed: 4,
    knots: ['a', 'b', 'c'].map((id) => ({ id, met: false })),
  },
  quiet: { name: 'quiet' },
};

let cursor = 0;
let nextId = 1;
let alive: Moth[] = [];
let lines = 0;
let knots = 0;

function paint(): void {
  line.replaceChildren(
    ...[...TEXT].map((ch, i) => {
      const span = document.createElement('span');
      span.textContent = ch;
      span.className = i < cursor ? 'done' : i === cursor ? 'now' : '';
      return span;
    }),
  );
}

stage.setAnchors((index) => {
  const el = line.children[index];
  if (!el) return null;
  const box = el.getBoundingClientRect();
  return { x: box.x + box.width / 2, y: box.y + box.height * 0.3 };
});

const send = (...events: GameEvent[]) => stage.handle(events);

function spawn(count = 18): void {
  const kinds: MothKind[] = [
    'nibbler',
    'nibbler',
    'nibbler',
    'duster',
    'cocoon',
    'lantern',
    'nibbler',
    'duster',
  ];
  const moths = Array.from({ length: count }, (_, i): Moth => {
    const id = nextId++;
    const r = (n: number) => ((id * n) % 101) / 101;
    return {
      id,
      kind: kinds[i % kinds.length] as MothKind,
      hp: 2,
      maxHp: 2,
      dust: 2,
      x: r(37) * 2 - 1,
      y: r(53),
      z: Number(params.get('near') ? r(71) : 0.55 + r(71) * 0.45),
    };
  });
  alive.push(...moths);
  send({ type: 'spawn', moths });
}

function press(): void {
  if (cursor >= TEXT.length) cursor = 0;
  const events: GameEvent[] = [
    { type: 'stitch', key: TEXT[cursor] ?? 'f', index: cursor, thread: cursor },
  ];
  if (TEXT[cursor + 1] === ' ') {
    const group = TEXT.slice(0, cursor).split(' ').length - 1;
    events.push({ type: 'group', index: group, clean: true, tension: 3 });
  }
  cursor++;
  paint();
  send(...events);
}

function miss(): void {
  send({ type: 'miss', index: cursor, expected: 'f', hit: 'g' });
}

function pull(weave = 90): void {
  lines++;
  const caught = alive.splice(0, Math.min(alive.length, Math.ceil(weave / 12)));
  send(
    {
      type: 'pull',
      thread: 30,
      tension: 4,
      times: 1,
      weave,
      fullyClean: true,
      steps: [],
      size: 'good',
    },
    {
      type: 'felled',
      moths: caught.map((m) => ({ id: m.id, dust: m.dust })),
      dust: caught.length * 2,
    },
  );
  cursor = 0;
  paint();
}

function knot(): void {
  const requirement = { id: ['a', 'b', 'c'][knots++ % 3], met: true } as Requirement;
  send({ type: 'knot', requirement });
}

/** As a crossing finishes: the moths still out are felled, and the guardian is cut loose. */
function leave(): void {
  const caught = alive.splice(0);
  const moths = caught.map((m) => ({ id: m.id, dust: m.dust }));
  send({ type: 'felled', moths, dust: moths.length * 2 }, { type: 'guardianLeaves' });
  line.style.display = 'none';
}

function show(name: string): void {
  stage.setScene(scenes[name] as StageScene);
  line.style.display = name === 'crossing' ? '' : 'none';
  alive = [];
  cursor = 0;
  paint();
  if (name === 'crossing') spawn(Number(params.get('moths') ?? 22));
}

const actions: Record<string, () => void> = {
  title: () => show('title'),
  homerow: () => show('homerow'),
  crossing: () => show('crossing'),
  quiet: () => show('quiet'),
  press,
  miss,
  'step back': () => send({ type: 'stepBack', to: Math.max(0, cursor - 1) }),
  spawn: () => spawn(12),
  'pull 1': () => pull(24),
  'pull 2': () => pull(90),
  'pull 3': () => pull(200),
  knot,
  'guardian leaves': leave,
  'lose context': () => {
    const gl = host.querySelector('canvas')?.getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  },
};
let focus = 0;
let shipyard = false;
actions.shipyard = () => {
  shipyard = !shipyard;
  stage.shipyard?.(shipyard ? { preview: params.get('dye') } : null);
};
actions.portraits = async () => {
  for (let i = 1; i <= 10; i++) {
    const img = new Image(120);
    img.src = (await stage.portrait?.(i)) ?? '';
    img.style.cssText = `position:fixed;top:40px;left:${(i - 1) * 124}px`;
    document.body.appendChild(img);
  }
};
actions['focus isle'] = () => {
  focus = (focus % 10) + 1;
  stage.focusIsle(focus);
};

const bar = document.getElementById('bar') as HTMLElement;
for (const [name, run] of Object.entries(actions)) {
  const button = document.createElement('button');
  button.textContent = name;
  button.onclick = () => {
    button.blur();
    run();
  };
  bar.appendChild(button);
}
addEventListener('keydown', (e) =>
  e.key === 'Enter' ? pull(90) : e.key === 'x' ? miss() : press(),
);

show(params.get('scene') ?? 'crossing');
if (params.has('focus')) stage.focusIsle(Number(params.get('focus')));

let frames = 0;
let since = performance.now();
let fps = 0;
function count(now: number): void {
  frames++;
  if (now - since > 500) {
    fps = Math.round((frames * 1000) / (now - since));
    frames = 0;
    since = now;
    info.textContent = `${stage.backend}  ${fps} fps  ${lines} lines`;
  }
  requestAnimationFrame(count);
}
requestAnimationFrame(count);

Object.assign(window, {
  dev: { actions, stage, pull, press, miss, spawn, knot, leave, fps: () => fps },
});
