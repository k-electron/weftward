/** Stars won on an isle: filled and hollow shapes, with the count in words for screen readers. */
export function Stars({
  count,
  of = 3,
  text = false,
}: {
  count: number;
  of?: number;
  text?: boolean;
}) {
  return (
    <span class="stars">
      {Array.from({ length: of }, (_, i) => (
        <svg key={i} viewBox="0 0 16 16" aria-hidden="true" class={i < count ? 'won' : 'unwon'}>
          <path d="M8 1.2l2 4.3 4.6.6-3.4 3.2.9 4.6L8 11.6l-4.1 2.3.9-4.6L1.4 6.1 6 5.5z" />
        </svg>
      ))}
      <span class={text ? 'stars-text' : 'sr-only'}>
        {count} of {of} stars
      </span>
    </span>
  );
}
