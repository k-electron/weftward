/**
 * The top left of a crossing: the nine keys, filling as letters count, and under them what else the
 * isle asks. Together these are the guardian's knots.
 */
import type { CrossingView } from '../../app/view.ts';
import { KeyRow } from '../components/KeyRow.tsx';
import { askedKeys, spools } from '../components/keyrow.ts';
import { asks } from '../components/knotwords.ts';

/** Before knots have been explained: the keys alone, filling, which is where they are learned. */
export function FirstKeys({ view }: { view: CrossingView }) {
  const { keys, pending, level, help } = view;
  const nine = spools(keys, { level, pending });
  const helped = new Set(help.map((c) => c.key));
  return (
    <section class="hud-keys">
      <KeyRow size="small" spools={nine} helped={helped} />
      <p>
        Your keys fill as you type them right.
        {nine.some((s) => s.solid) && ' Green is solid.'}
        {helped.size > 0 && ' A hand: help is showing, so that key waits.'}
      </p>
    </section>
  );
}

export function Knots({ view, title }: { view: CrossingView; title: string }) {
  const { mode, gate, knots, loosened, keys, pending, level, help, leaving } = view;
  const practice = mode === 'practice';
  const row = (
    <KeyRow
      size="small"
      spools={spools(keys, { level, pending, asked: askedKeys(knots) })}
      helped={new Set(help.map((c) => c.key))}
      // The thread under each key shows while the practice total is what's asked.
      totals={knots.some((k) => k.kind === 'total' && !k.met)}
    />
  );
  if (practice) {
    return (
      <section class="guardian-knots">
        <h2>{gate ? 'A replay for stars' : 'Practice crossing'}</h2>
        <p>
          {gate
            ? `Isle ${gate.level} opens at ${gate.need} stars. You have ${gate.have}. Clean typing earns more.`
            : 'No knots to untie. Every clean letter still counts.'}
        </p>
        {row}
      </section>
    );
  }
  const list = asks(knots);
  // Once the last line is in, there is nothing more to ask of anyone.
  let next =
    knots.every((k) => k.met) && view.phase !== 'ending'
      ? 'Every knot is loose. Finish the crossing.'
      : '';
  if (leaving) next = 'The guardian is leaving.';
  return (
    <section class="guardian-knots">
      <h2>{title}</h2>
      {row}
      {list.length > 0 && (
        <ul class="asks">
          {list.map((a) => (
            <li
              key={a.ids.join()}
              class={`${a.met ? 'met' : ''} ${a.ids.some((id) => loosened.has(id)) ? 'fresh' : ''}`}
            >
              {a.text}
            </li>
          ))}
        </ul>
      )}
      {next && <p>{next}</p>}
    </section>
  );
}
