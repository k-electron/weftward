import { HOME, KEYS } from '../../core/layout.ts';
import type { Key } from '../../core/types.ts';
import { keyName } from '../book/analysis.ts';

/** The home row as a small picture, with some keys lit. */
export function HomeKeys({ lit }: { lit: readonly Key[] }) {
  return (
    <div
      class="mini-keys"
      role="img"
      aria-label={`Home row with ${lit.map(keyName).join(', ')} marked`}
    >
      {HOME.map((k) => (
        <span
          key={k}
          class={`mini-key ${lit.includes(k) ? 'lit' : ''} ${k === 'f' || k === 'j' ? 'bump' : ''}`}
        >
          {KEYS[k]?.label}
        </span>
      ))}
      <span class={`mini-key mini-space ${lit.includes(' ') ? 'lit' : ''}`}>space</span>
    </div>
  );
}
