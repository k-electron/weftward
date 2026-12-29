/** The line being typed. Letters never move: every state is painted inside the same box. */
import { useEffect, useRef } from 'preact/hooks';
import { stage } from '../../app/store.ts';
import type { LinePart } from '../../core/types.ts';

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

/** Index of the last letter to show when the text comes a phrase at a time. */
function phraseEnd(parts: readonly LinePart[], cursor: number): number {
  let start = 0;
  let end = 0;
  for (const part of parts) {
    if (start > cursor) break;
    end = start + part.text.length - 1;
    start = end + 2;
  }
  return end;
}

export function TypingLine({ text, parts, show, cursor, missed, wrongs }: TypingLineProps) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    stage.value?.setAnchors((index) => {
      const el = box.current?.children[index];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    return () => stage.value?.setAnchors(() => null);
  }, []);

  const until = show === 'phrase' ? phraseEnd(parts, cursor) : text.length - 1;

  return (
    <div class="typing" style={{ '--chars': Math.max(text.length, 14) }}>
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
            <span key={i} class={cls.filter(Boolean).join(' ')}>
              {c}
              {stitched && i !== cursor && <Stitch />}
            </span>
          );
        })}
      </div>
    </div>
  );
}
