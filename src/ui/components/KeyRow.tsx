/**
 * The nine keys as the home row they are learned on. Each fills like a spool, turns green when
 * solid, and carries a lit lantern once it has held up after a rest. It needs no words to read.
 */
import { useEffect, useState } from 'preact/hooks';
import { profile } from '../../app/store.ts';
import { KEYS, LEFT, RIGHT } from '../../core/layout.ts';
import type { Key } from '../../core/types.ts';
import { BARS } from '../book/phase.ts';
import { legendFor, type Spool, spoolWords } from './keyrow.ts';
import { noteSeen } from './play.ts';
import '../styles/keyrow.css';

interface KeyRowProps {
  spools: readonly Spool[];
  size: 'small' | 'card' | 'large';
  /** Keys as they were: those that changed fill from there, one after another. */
  from?: readonly Spool[];
  /** Keys with help on screen, whose letters are not counting. */
  helped?: ReadonlySet<Key>;
  /** Show the thread under each key that fills with its clean presses. */
  totals?: boolean;
  /** Makes each key a button. */
  onPick?: (key: Key) => void;
  picked?: Key;
}

const Lantern = () => (
  <svg class="spool-lantern" viewBox="0 0 12 14" aria-hidden="true">
    <path class="wire" d="M4 3a2 2 0 0 1 4 0M2.5 3.5h7M3 12.5h6" />
    <path class="flame" d="M3 4.5h6q1.5 3.5 0 7H3q-1.5-3.5 0-7z" />
  </svg>
);

/** An open hand: help is out, so this letter counts neither way. */
const OpenHand = () => (
  <svg class="spool-hand" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M5 9V4M7.5 8V2.5M10 8V3M12.5 9V5M5 9q-1.500-1-3 0l3.500 4.500q4.500 2.500 7-1V9" />
  </svg>
);

export function KeyRow(props: KeyRowProps) {
  const { spools, size, from, helped, totals, onPick, picked } = props;
  const byKey = new Map(spools.map((s) => [s.key, s]));
  const changed = (s: Spool) => {
    const was = from?.find((f) => f.key === s.key);
    return was && (was.fill !== s.fill || was.kept !== s.kept) ? was : null;
  };
  // Each key that changed has its turn, left to right.
  const turns = spools.filter(changed).map((s) => s.key);

  const spool = (key: Key) => {
    const s = byKey.get(key) as Spool;
    const was = changed(s);
    const open = helped?.has(key) ?? false;
    const cls = [
      'spool',
      key === ' ' && 'spool-space',
      s.met ? 'met' : 'unmet',
      s.solid && 'solid',
      s.kept && 'kept',
      s.dipped && 'dipped',
      s.asked && !(s.solid && s.kept) && 'asked',
      KEYS[key]?.bump && 'bump',
      was && 'moved',
      was && s.solid && !was.solid && 'turned',
      was && s.kept && !was.kept && 'lit',
    ]
      .filter(Boolean)
      .join(' ');
    const inside = (
      <>
        <span class="spool-top">{open ? <OpenHand /> : s.kept && <Lantern />}</span>
        <span class="spool-key">
          <i class="spool-fill" />
          <b>{key === ' ' ? 'space' : KEYS[key]?.label}</b>
        </span>
        {totals && s.met && (
          <span class="spool-total">
            <i style={{ width: `${s.total * 100}%` }} />
          </span>
        )}
      </>
    );
    const style = {
      '--fill': s.fill,
      '--from': was?.fill ?? s.fill,
      '--turn': turns.indexOf(key),
    };
    return onPick ? (
      <button
        type="button"
        key={key}
        class={cls}
        style={style}
        data-nav
        aria-pressed={picked === key}
        aria-label={spoolWords(s, open)}
        onClick={() => onPick(key)}
      >
        {inside}
      </button>
    ) : (
      <span key={key} class={cls} style={style} data-key={key}>
        {inside}
      </span>
    );
  };

  const rows = (
    <>
      <span class="keyrow-home">
        {LEFT.map(spool)}
        <span class="keyrow-gap" />
        {RIGHT.map(spool)}
      </span>
      {spool(' ')}
    </>
  );
  return onPick ? (
    <div class={`keyrow keyrow-${size}`}>{rows}</div>
  ) : (
    <div
      class={`keyrow keyrow-${size}`}
      role="img"
      aria-label={`Your keys. ${spools.map((s) => spoolWords(s, helped?.has(s.key))).join('. ')}.`}
    >
      {rows}
    </div>
  );
}

/** The last stretch of the phase has its own words for the thread under each key. */
export const KEY_STRETCH = `Last stretch: Phase 1 asks for ${BARS.total} presses of every key, right with no help. The thread under each one fills towards that.`;

/**
 * What the marks on screen mean, each said the first time it shows. It stays up for this visit to
 * the screen: `told` is what had been said on arriving.
 */
export function Legend({ spools, told }: { spools: readonly Spool[]; told?: readonly string[] }) {
  const [arrived] = useState(() => told ?? profile.value?.game.tips ?? []);
  const say = legendFor(spools, arrived);
  const ids = say.map((mark) => mark.id).join();
  useEffect(() => {
    for (const { id } of say) if (!profile.value?.game.tips.includes(id)) noteSeen(id);
  }, [ids]);
  return say.length ? <p class="keyrow-legend">{say.map((m) => m.text).join(' ')}</p> : null;
}
