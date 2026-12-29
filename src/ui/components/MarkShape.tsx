import { type KeyMark, MARK_LABEL } from '../book/analysis.ts';

/** A key's state as a shape, so it never rests on colour alone. */
export function MarkShape({ mark, label = false }: { mark: KeyMark; label?: boolean }) {
  return (
    <span class={`mark mark-${mark}`}>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        {mark === 'new' && <circle cx="8" cy="8" r="5.5" class="hollow" />}
        {mark === 'settling' && (
          <>
            <circle cx="8" cy="8" r="5.5" class="hollow" />
            <path d="M8 2.5a5.5 5.5 0 0 1 0 11z" />
          </>
        )}
        {mark === 'solid' && <circle cx="8" cy="8" r="6.5" />}
        {mark === 'kept' && <path d="M8 .5L15.5 8 8 15.5.5 8z" />}
        {mark === 'slipped' && <path d="M8 1.5l7 13H1z" />}
      </svg>
      {label ? MARK_LABEL[mark] : <span class="sr-only">{MARK_LABEL[mark]}</span>}
    </span>
  );
}
