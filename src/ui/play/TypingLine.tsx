/** The line being typed. Letters never move: every state is painted inside the same box. */
import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { profile, stage } from '../../app/store.ts';
import type { LinePart } from '../../core/types.ts';
import { phraseAt, wrapAt } from './wrap.ts';

export interface TypingLineProps {
  text: string;
  parts: readonly LinePart[];
  show: 'line' | 'phrase';
  cursor: number;
  missed: ReadonlySet<number>;
  /** Counts wrong presses, to replay the flash on the waiting letter. */
  wrongs: number;
}

/** A run of chain stitch, where more is coming. It looks like no key, so nobody tries to type it. */
function Stitch() {
  const loop = 'c3-6 12-6 12 0c0 6-9 6-12 0z';
  return (
    <svg class="stitch-mark" viewBox="0 0 34 14" aria-hidden="true">
      <path d={`M2 7${loop}M11 7${loop}M20 7${loop}`} />
    </svg>
  );
}

/** How wide a letter is, as a share of the type size. The stylesheet fits the line with it too. */
const LETTER = 0.69;

/** Whether the line is wider than the window at the size the player asked for. */
function useTooWide(chars: number): boolean {
  const [width, setWidth] = useState(innerWidth);
  useEffect(() => {
    const measure = () => setWidth(innerWidth);
    addEventListener('resize', measure);
    return () => removeEventListener('resize', measure);
  }, []);
  const asked = profile.value?.settings.textSize ?? 1;
  // The normal size keeps to one row, shrunk if it must be.
  if (asked <= 1) return false;
  const ui = Number(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale')) || 1;
  return chars * LETTER * 46 * asked * ui > width - 64;
}

export function TypingLine({ text, parts, show, cursor, missed, wrongs }: TypingLineProps) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    stage.value?.setAnchors((index) => {
      const el = box.current?.querySelectorAll('.ch')[index];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    return () => stage.value?.setAnchors(() => null);
  }, []);

  const until = show === 'phrase' ? phraseAt(parts, cursor).end : text.length - 1;
  const tooWide = useTooWide(text.length);
  const wrap = tooWide ? wrapAt(text, parts) : null;
  const longest = wrap === null ? text.length : Math.max(wrap + 1, text.length - wrap - 1);

  return (
    <div
      // A finished line lets its crosses go as the sum takes over.
      class={['typing', wrap === null ? '' : 'two', cursor >= text.length ? 'finished' : '']
        .filter(Boolean)
        .join(' ')}
      style={{ '--chars': Math.max(longest, 14) }}
    >
      <span class="sr-only">{`Line to type: ${text.slice(0, until + 1)}`}</span>
      <div class="typing-line" ref={box} aria-hidden="true">
        {[...text].map((c, i) => {
          const state = i < cursor ? 'done' : i === cursor ? 'now' : i > until ? 'later' : 'todo';
          /** The space after what shows, when more is coming. */
          const stitched = i === until + 1 && until < text.length - 1;
          const cls = [
            'ch',
            state,
            c === ' ' ? 'space' : '',
            missed.has(i) ? 'missed' : '',
            stitched ? 'stitched' : '',
            i === cursor && wrongs ? (wrongs % 2 ? 'wrong-a' : 'wrong-b') : '',
          ];
          return (
            <Fragment key={i}>
              <span class={cls.filter(Boolean).join(' ')}>
                {c}
                {stitched && i !== cursor && <Stitch />}
              </span>
              {i === wrap && <br />}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
