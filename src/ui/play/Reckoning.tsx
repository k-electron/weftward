/**
 * The crossing's last moment: a woven band for each line drops onto the one before, then the total
 * lands on top. The sound goes by the same beats. Any key moves on.
 */
import { type Reckoning, reckonNote } from '../../app/reckoning.ts';
import { reckonAt } from '../../audio/api.ts';

const number = (n: number) => n.toLocaleString('en-GB');
const after = (seconds: number) => ({ animationDelay: `${seconds}s` });

export function ReckoningView({ reckoning }: { reckoning: Reckoning }) {
  const { lines, counting, total, best } = reckoning;
  const at = reckonAt(lines.length);
  const most = Math.max(1, ...lines.map((line) => line.weave));
  /** 0 for a total of a hundred or so, 1 from a few hundred thousand: how grand the cloth is. */
  const rich = Math.min(1, Math.max(0, (Math.log10(Math.max(total, 1)) - 2) / 3.5));
  const note = reckonNote(reckoning);
  return (
    <section
      class={best ? 'reckoning panel is-best' : 'reckoning panel'}
      style={{ '--rich': rich }}
    >
      <p class="reckon-label">This crossing wove</p>
      {/* A place is held for it, so nothing shifts as it lands. */}
      <p class="reckon-total" style={after(at.total)}>
        {number(total)}
      </p>
      <p class="reckon-note" style={after(at.total + 0.18)}>
        {note}
      </p>
      {/* The first line lies at the bottom, as cloth grows. */}
      <ol class="cloth" aria-label="Each line">
        {lines.map((line, i) => (
          <li
            key={i}
            class={[
              'band',
              `size-${line.size}`,
              i >= counting ? 'extra' : '',
              i === counting && lines.length > counting ? 'first-extra' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            style={{ '--tall': 0.3 + 0.7 * Math.sqrt(line.weave / most), ...after(at.line(i)) }}
          >
            <i aria-hidden="true" />
            <span>{number(line.weave)}</span>
          </li>
        ))}
      </ol>
      <p class="reckon-skip" style={after(at.total)}>
        Any key: results
      </p>
    </section>
  );
}
