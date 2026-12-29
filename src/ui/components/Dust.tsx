/** An amount of moth dust, with its mark. */
export function Dust({ amount, label = true }: { amount: number; label?: boolean }) {
  return (
    <span class="dust">
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 1l1.8 5.2L15 8l-5.2 1.8L8 15l-1.8-5.2L1 8l5.2-1.8z" />
      </svg>
      {amount.toLocaleString('en-GB')}
      {label ? ' dust' : <span class="sr-only"> dust</span>}
    </span>
  );
}
