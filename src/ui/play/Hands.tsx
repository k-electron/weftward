/** A home row and two simple hands. Used for help, for finding home, and in onboarding. */
import { HOME, KEYS } from '../../core/layout.ts';
import type { HelpCue, Key } from '../../core/types.ts';
import { notLabel } from './helpView.ts';

const WIDTH = 640;
const PITCH = 58;
const KEY_W = 52;
const LEFT_EDGE = (WIDTH - (KEY_W + 9 * PITCH)) / 2;
const centre = (col: number) => LEFT_EDGE + col * PITCH + KEY_W / 2;
const info = (key: Key) => KEYS[key] as (typeof KEYS)[string];

type Point = readonly [number, number];
/** Knuckle, bend and tip, then half the width at each. */
type Digit = readonly [Point, Point, Point, readonly [number, number, number]];

/** The left hand from above, resting on A S D F. The right is its mirror. */
const FINGERS: Record<string, Digit> = {
  little: [
    [86, 164],
    [66, 126],
    [59, 92],
    [15, 13.5, 11.5],
  ],
  ring: [
    [122, 152],
    [116, 108],
    [117, 76],
    [17, 15.5, 13],
  ],
  middle: [
    [161, 148],
    [170, 102],
    [175, 69],
    [17.5, 16, 13.5],
  ],
  index: [
    [200, 156],
    [224, 116],
    [233, 80],
    [17.5, 16, 13.5],
  ],
};
const THUMB: Digit = [
  [205, 190],
  [240, 178],
  [284, 197],
  [19, 15, 12.5],
];
const DIGITS = [...Object.values(FINGERS), THUMB];
const PALM =
  'M71 160C76 146 100 138 122 137C142 133 164 132 180 137C200 140 215 147 217 158C219 170 226 172 236 171C238 184 226 200 216 208C208 216 204 226 203 240H106C104 218 77 200 71 160z';
const KNUCKLES = 'M112 166q8-5 15-1M152 160q9-5 17 0M188 166q8-3 14 3';
const MIRRORED = `translate(${WIDTH} 0) scale(-1 1)`;

/** A finger that tapers along a gentle curve, round at both ends. */
function outline([base, bend, tip, [r0, r1, r2]]: Digit): string {
  const left: string[] = [];
  const right: string[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const at = (n: 0 | 1) => (1 - t) ** 2 * base[n] + 2 * t * (1 - t) * bend[n] + t ** 2 * tip[n];
    const slope = (n: 0 | 1) => (1 - t) * (bend[n] - base[n]) + t * (tip[n] - bend[n]);
    const r = t < 0.5 ? r0 + (r1 - r0) * 2 * t : r1 + (r2 - r1) * (2 * t - 1);
    const long = Math.hypot(slope(0), slope(1));
    const [dx, dy] = [(slope(1) / long) * r, (slope(0) / long) * r];
    left.push(`${(at(0) + dx).toFixed(1)} ${(at(1) - dy).toFixed(1)}`);
    right.unshift(`${(at(0) - dx).toFixed(1)} ${(at(1) + dy).toFixed(1)}`);
  }
  return `M${left.join('L')}A${r2} ${r2} 0 0 1 ${right.join('L')}A${r0} ${r0} 0 0 1 ${left[0]}z`;
}

/** Degrees that turn something drawn upright to lie along the finger, from `a` to `b`. */
const along = (a: Point, b: Point) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + 90;

const SHAPES = [...DIGITS.map(outline), PALM].join('');
const THUMB_SHAPE = outline(THUMB);

/** Nails, and a crease at each finger's middle joint. Drawn over the light, so a lit finger has them. */
function Details() {
  return (
    <>
      {DIGITS.map(([, bend, tip, [, , r]]) => (
        <rect
          key={tip[0]}
          class="nail"
          x={-r * 0.58}
          y={-r * 0.62}
          width={r * 1.16}
          height={r * 1.25}
          rx={r * 0.5}
          transform={`translate(${tip.join(' ')}) rotate(${along(bend, tip)})`}
        />
      ))}
      {Object.values(FINGERS).map(([base, bend, tip]) => {
        const joint = [0, 1].map(
          (n) => 0.25 * (base[n] ?? 0) + 0.5 * (bend[n] ?? 0) + 0.25 * (tip[n] ?? 0),
        );
        return (
          <path
            key={tip[0]}
            class="crease"
            d="M-8-2q8-3.5 16 0M-6.5 2.5q6.5-3 13 0"
            transform={`translate(${joint.join(' ')}) rotate(${along(base, tip)})`}
          />
        );
      })}
      <path class="crease" d={KNUCKLES} />
    </>
  );
}

/** One finger: lit, or outlined for the key not wanted. */
function Finger({ k, lit, lettered }: { k: Key; lit: boolean; lettered: boolean }) {
  const { col, finger, label } = info(k);
  const digit = FINGERS[finger];
  if (!digit) return null;
  return (
    <g class={lit ? 'finger-lit' : 'finger-not'}>
      <path d={outline(digit)} transform={col > 4 ? MIRRORED : undefined} />
      {lettered && (
        <text x={centre(col)} y={digit[2][1] + 7}>
          {label}
        </text>
      )}
    </g>
  );
}

export interface HandsProps {
  cues: readonly HelpCue[];
  /** Draw the keys even when no cue asks for them. */
  keys?: boolean;
  /** Keys already tried, marked with a tick. */
  done?: readonly Key[];
  /** A key that is mixed up with the lit one: outlined, never lit. */
  not?: Key | null;
}

export function Hands({ cues, keys = false, done = [], not = null }: HandsProps) {
  const showKeys = keys || cues.some((c) => c.show === 'finger and key');
  const litKeys = new Set(
    cues.filter((c) => keys || c.show === 'finger and key').map((c) => c.key),
  );
  const litFingers = new Set(cues.map((c) => c.key));
  const space = litFingers.has(' ');
  return (
    <svg class="hands" viewBox="0 0 640 216" aria-hidden="true">
      <defs>
        {/* A lit finger fades into the hand at its knuckle; the hand fades out at the wrist. */}
        <linearGradient id="finger-glow" x1="0" y1="0" x2="0" y2="1">
          <stop class="glow" offset="0.62" />
          <stop class="glow out" offset="1" />
        </linearGradient>
        <linearGradient id="thumb-glow" x1="1" y1="0" x2="0" y2="0">
          <stop class="glow" offset="0.55" />
          <stop class="glow out" offset="1" />
        </linearGradient>
        <linearGradient id="wrist" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.92" stop-color="#fff" />
          <stop offset="1" stop-color="#000" />
        </linearGradient>
        <mask id="hand-fade">
          <rect width={WIDTH} height={216} fill="url(#wrist)" />
        </mask>
      </defs>
      <g class={showKeys ? 'hands-keys on' : 'hands-keys'}>
        {[4, 5].map((col) => (
          <rect
            key={col}
            class="keycap ghost"
            x={centre(col) - KEY_W / 2}
            y={4}
            width={KEY_W}
            height={48}
            rx={8}
          />
        ))}
        {HOME.map((k) => {
          const { col, label, bump } = info(k);
          const x = centre(col);
          const state = done.includes(k) ? 'done' : litKeys.has(k) ? 'lit' : k === not ? 'not' : '';
          return (
            <g key={k} class={`key ${state}`}>
              <rect class="keycap" x={x - KEY_W / 2} y={4} width={KEY_W} height={48} rx={8} />
              <text x={x} y={33}>
                {k === not ? notLabel(k) : label}
              </text>
              {bump && <path class="bump" d={`M${x - 9} 43 h18`} />}
              {done.includes(k) && <path class="tick" d={`M${x + 10} 12 l4 4 l8 -9`} />}
            </g>
          );
        })}
      </g>
      <g
        class={`spacebar ${done.includes(' ') ? 'done' : space ? 'lit' : ''} ${showKeys ? 'on' : ''}`}
      >
        <rect class="keycap" x={250} y={188} width={140} height={24} rx={8} />
        <text x={320} y={205}>
          space
        </text>
        {done.includes(' ') && <path class="tick" d="M352 199 l4 4 l8 -9" />}
      </g>
      <g mask="url(#hand-fade)">
        {[undefined, MIRRORED].map((side) => (
          <g key={side ?? ''} transform={side}>
            {/* The outline first, then the fill over it, so that no line crosses the hand. */}
            <path class="hand-edge" d={SHAPES} />
            <path class="hand" d={SHAPES} />
            {space && <path class="thumb-lit" d={THUMB_SHAPE} />}
          </g>
        ))}
        {HOME.filter((k) => litFingers.has(k) || k === not).map((k) => (
          // With two keys in play each finger carries its letter.
          <Finger key={k} k={k} lit={litFingers.has(k)} lettered={not !== null} />
        ))}
        {[undefined, MIRRORED].map((side) => (
          <g key={side ?? ''} transform={side} class={not !== null ? 'plain-hand' : ''}>
            <Details />
          </g>
        ))}
      </g>
    </svg>
  );
}
