/** A guardian moth, drawn from its rank so each has its own shape. Unmet ones are a plain shadow. */
export function MothMark({ rank, met, left }: { rank: number; met: boolean; left: boolean }) {
  // Grander guardians (rank 1 is first of the moths) get longer wings and more eyes.
  const grand = (10 - rank) / 9;
  const span = 20 + grand * 9;
  const drop = 8 + ((rank * 7) % 9);
  const tail = 6 + ((rank * 5) % 11);
  const wing = `M32 22C${32 + span * 0.5} ${2 + (rank % 3) * 3} ${32 + span} ${6 + (rank % 4)} ${32 + span - 2} ${16 + drop * 0.4}C${32 + span - 4} ${26 + drop * 0.3} 46 30 34 29C${44} ${34 + drop * 0.3} ${32 + span * 0.7} ${38 + tail * 0.5} ${36 + tail} ${44 + tail * 0.4}C36 46 33 38 32 32Z`;
  return (
    <svg
      viewBox="0 0 64 60"
      class={`moth ${met ? 'met' : 'unmet'} ${left ? 'left' : ''}`}
      aria-hidden="true"
    >
      <path class="wing" d={wing} />
      <path class="wing" d={wing} transform="matrix(-1 0 0 1 64 0)" />
      <ellipse class="body" cx="32" cy="29" rx="2.8" ry="11" />
      <path class="feeler" d="M31 19C28 12 23 10 20 12M33 19C36 12 41 10 44 12" />
      {met &&
        Array.from({ length: 1 + Math.floor(grand * 2.99) }, (_, i) => (
          <g key={i}>
            <circle class="eye" cx={45 + i * 3} cy={16 + i * 6} r={2.6 - i * 0.5} />
            <circle class="eye" cx={19 - i * 3} cy={16 + i * 6} r={2.6 - i * 0.5} />
          </g>
        ))}
    </svg>
  );
}
