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

/** Fingertips follow the shape of a resting hand: middle highest, little lowest. */
const TIP_Y: Record<string, number> = { little: 82, ring: 70, middle: 64, index: 72 };

/** The left hand, wrist to fingertips. Its fingers sit under A S D F. The right is its mirror. */
const HAND =
  'M74 216C70 194 39 182 39 150V102a20 20 0 0 1 40 0V134q9 8 18 0V90a20 20 0 0 1 40 0V132q9 8 18 0V84a20 20 0 0 1 40 0V132q9 8 18 0V92a20 20 0 0 1 40 0V148q2 14 19 24l14 10a12 12 0 0 1-14 20l-34-18q-18 8-22 32z';
const THUMB = 'M253 150q2 14 19 22l14 10a12 12 0 0 1-14 20l-34-18q0-20 15-34z';
const MIRRORED = `translate(${WIDTH} 0) scale(-1 1)`;

/** The part of a finger above the knuckle: lit, or outlined for the key not wanted. */
function Finger({ k, lit, lettered }: { k: Key; lit: boolean; lettered: boolean }) {
  const { col, finger, label } = info(k);
  const x = centre(col);
  const y = (TIP_Y[finger] ?? 70) + 20;
  return (
    <g class={lit ? 'finger-lit' : 'finger-not'}>
      <path d={`M${x - 18} 138V${y}a18 18 0 0 1 36 0V138q-18 12-36 0z`} />
      {lettered && (
        <text x={x} y={y + 22}>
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
      <path class="hand" d={HAND} />
      <path class="hand" d={HAND} transform={MIRRORED} />
      {HOME.filter((k) => litFingers.has(k) || k === not).map((k) => (
        // With two keys in play each finger carries its letter.
        <Finger key={k} k={k} lit={litFingers.has(k)} lettered={not !== null} />
      ))}
      {space && (
        <>
          <path class="finger-lit" d={THUMB} />
          <path class="finger-lit" d={THUMB} transform={MIRRORED} />
        </>
      )}
    </svg>
  );
}
