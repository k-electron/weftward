/** Dev only: a button for every sound. Open /dev/audio.html with the dev server. */
import type { Settings } from '../src/app/profile.ts';
import type { UiSound } from '../src/audio/api.ts';
import { createAudio } from '../src/audio/audio.ts';
import type { GameEvent, Moth } from '../src/game/types.ts';

const settings: Settings = {
  master: 0.8,
  music: 0.7,
  sfx: 0.9,
  shake: 0,
  reduceMotion: false,
  reduceFlash: false,
  textSize: 1,
  highContrast: false,
  quality: 'auto',
};
const audio = createAudio(settings);
const main = document.querySelector('main') as HTMLElement;
let tension = 1;
let missSound = true;

function group(title: string, buttons: Record<string, () => void>): void {
  const heading = document.createElement('h2');
  heading.textContent = title;
  main.append(heading);
  for (const [label, play] of Object.entries(buttons)) {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = () => {
      audio.unlock();
      play();
    };
    main.append(button);
  }
}

const send = (...events: GameEvent[]) => audio.handle(events, { missSound });
const stitch = (key: string) => send({ type: 'stitch', key, index: 0, thread: 1 });
const moths = (n: number): Moth[] =>
  Array.from({ length: n }, (_, id) => ({
    id,
    kind: 'nibbler',
    hp: 1,
    maxHp: 1,
    dust: 1,
    x: 0,
    y: 0.5,
    z: 0.5,
  }));
const pull = (weave: number) =>
  send({
    type: 'pull',
    thread: weave,
    tension: 1,
    times: 1,
    weave,
    fullyClean: true,
    steps: [],
    size: 'good',
  });
const setTension = (next: number) => {
  tension = next;
  send({ type: 'group', index: 0, clean: false, tension });
};
function typeLine(): void {
  [...'asdf jkl; fjfj dkdk slsl a;a;'].forEach((key, i) => {
    setTimeout(() => {
      stitch(key);
      if (key === ' ') send({ type: 'group', index: 0, clean: true, tension: ++tension });
    }, i * 160);
  });
}

group(
  'Strands',
  Object.fromEntries([...'asdfjkl; '].map((k) => [k === ' ' ? 'space' : k, () => stitch(k)])),
);
group('Typing', {
  'type a line': typeLine,
  'clean group': () => send({ type: 'group', index: 0, clean: true, tension }),
  'tension 1': () => setTension(1),
  'tension 4': () => setTension(4),
  'tension 8': () => setTension(8),
  miss: () => send({ type: 'miss', index: 0, expected: 'f', hit: 'g' }),
  'miss sound on/off': () => {
    missSound = !missSound;
  },
  recovered: () => send({ type: 'recovered', index: 0 }),
  charm: () => send({ type: 'charm', id: 'little-fingers', effect: {} }),
  'other charm': () => send({ type: 'charm', id: 'clean-sweep', effect: {} }),
});
group('Line end', {
  'pull, small': () => pull(20),
  'pull, medium': () => pull(100),
  'pull, large': () => pull(300),
  '3 moths felled': () => send({ type: 'felled', moths: moths(3), dust: 3 }),
  '30 moths felled': () => send({ type: 'felled', moths: moths(30), dust: 30 }),
  'moths escaped': () => send({ type: 'escaped', ids: [1, 2] }),
  'knot undone': () =>
    send({
      type: 'knot',
      requirement: {
        id: 'f',
        kind: 'solid',
        label: 'F is solid',
        have: 17,
        need: 17,
        met: true,
        notEnough: false,
        missing: [],
      },
    }),
  'guardian leaves': () => send({ type: 'guardianLeaves' }),
});
group(
  'UI',
  Object.fromEntries(
    (['move', 'choose', 'back', 'buy', 'deny', 'page'] satisfies UiSound[]).map((s) => [
      s,
      () => audio.ui(s),
    ]),
  ),
);
group('Music', {
  title: () => audio.music('title'),
  homerow: () => audio.music('homerow'),
  crossing: () => audio.music('crossing'),
  quiet: () => audio.music('quiet'),
});
group('Beat', {
  '8 wpm': () => audio.beat(8),
  '20 wpm': () => audio.beat(20),
  off: () => audio.beat(null),
});

const levels = document.createElement('p');
for (const name of ['master', 'music', 'sfx'] as const) {
  const label = document.createElement('label');
  const input = Object.assign(document.createElement('input'), {
    type: 'range',
    min: '0',
    max: '1',
    step: '0.05',
    value: String(settings[name]),
  });
  input.oninput = () => {
    settings[name] = Number(input.value);
    audio.configure(settings);
  };
  label.append(`${name} `, input);
  levels.append(label);
}
main.append(levels);

addEventListener('keydown', (e) => {
  if (e.repeat || !'asdfjkl; '.includes(e.key)) return;
  e.preventDefault();
  audio.unlock();
  stitch(e.key);
});
