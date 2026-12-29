/**
 * What a screen reader hears while a line is typed: each new line, the finger hint once the typing
 * stops long enough to want it, and one word about a wrong key however often it is pressed.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { CrossingView } from '../../app/view.ts';
import { cueCaption, helpView } from './helpView.ts';
import { phraseAt } from './wrap.ts';

const HINT_AFTER_MS = 1200;

const spoken = (text: string) => text.replaceAll(';', ' semicolon');

export function Voice({ view, lineUp }: { view: CrossingView; lineUp: boolean }) {
  const { text, parts, show, cursor, wrongs, help } = view;
  const { start, end } =
    show === 'phrase' ? phraseAt(parts, cursor) : { start: 0, end: text.length };
  const wanted = text[cursor] ?? '';
  const caption = lineUp ? cueCaption(helpView(help, wanted)) : '';

  const [hint, setHint] = useState('');
  useEffect(() => {
    setHint('');
    if (!caption) return;
    const timer = setTimeout(() => setHint(caption), HINT_AFTER_MS);
    return () => clearTimeout(timer);
  }, [caption]);

  const slip = useRef('');
  if (!wrongs) slip.current = '';
  else slip.current ||= `Not that key. ${wanted === ' ' ? 'Space' : spoken(wanted)} is waiting.`;

  return (
    <div class="sr-only">
      <p aria-live="polite">
        {/* A new node for each line or phrase, so it is read whole. */}
        {lineUp && <span key={`${start}:${text}`}>{spoken(text.slice(start, end + 1))}</span>}
      </p>
      <p aria-live="polite">{hint}</p>
      <p aria-live="polite">{lineUp && slip.current}</p>
    </div>
  );
}
