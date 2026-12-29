/** A plain progress bar. The words beside it carry the numbers, so it is hidden from readers. */
export function Meter({ have, need }: { have: number; need: number }) {
  const part = need > 0 ? Math.min(1, Math.max(0, have / need)) : 0;
  return (
    <span class="meter" aria-hidden="true">
      <span style={{ width: `${part * 100}%` }} />
    </span>
  );
}
