/** Thread x Tension, the charms held, line stitches, dust and the guardian's knots. */
import { useEffect, useState } from 'preact/hooks';
import type { CrossingView, Pull } from '../../app/view.ts';
import type { Requirement, StarGate } from '../../core/types.ts';
import { RarityMark } from './Rarity.tsx';

/** Counts from 0 to `to` in well under a second, so the pull feels like it adds up. */
function useCountUp(to: number, run: number, still: boolean): number {
  const [value, setValue] = useState(to);
  useEffect(() => {
    if (still || !run) {
      setValue(to);
      return;
    }
    let frame = 0;
    const from = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - from) / 600);
      setValue(Math.round(to * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    setValue(0);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, run, still]);
  return value;
}

export function Score({ view, still }: { view: CrossingView; still: boolean }) {
  const pull: Pull | null = view.pull;
  const thread = pull?.thread ?? view.thread;
  const tension = pull?.tension ?? view.tension;
  const weave = useCountUp(pull?.weave ?? 0, pull?.id ?? 0, still);
  return (
    <div class={`score ${pull ? `pulled tier-${pull.tier}` : ''}`}>
      <div class="score-part thread">
        <b key={thread} class="pop">
          {thread}
        </b>
        <span>Thread</span>
      </div>
      <span class="score-op">×</span>
      <div class="score-part tension">
        <b key={tension} class="pop">
          {tension}
        </b>
        <span>Tension</span>
      </div>
      {pull && (
        <>
          {pull.times > 1 && <span class="score-times">×{Math.round(pull.times * 100) / 100}</span>}
          <span class="score-op">=</span>
          <div class="score-part weave">
            <b>{weave}</b>
            <span>Weave</span>
          </div>
        </>
      )}
    </div>
  );
}

export function Charms({ charms }: { charms: CrossingView['charms'] }) {
  if (!charms.length) return null;
  return (
    <ul class="charm-tags" aria-label="Charms held">
      {charms.map((c) => (
        <li key={`${c.id}-${c.fired}`} class={c.fired ? 'fired' : ''}>
          <RarityMark rarity={c.rarity} />
          <span class="charm-name">{c.name}</span>
          <span class="charm-rule">{c.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** One stitch for each line woven. No total is shown, so it never reads as a countdown. */
export function Stitches({ woven }: { woven: number }) {
  return (
    <div class="stitches" role="img" aria-label={`Lines woven: ${woven}`}>
      {Array.from({ length: woven }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: stitches are only ever added
        <i key={i} class="sewn" />
      ))}
      <i />
    </div>
  );
}

function Knot({ r, fresh }: { r: Requirement; fresh: boolean }) {
  const part = r.need > 0 ? Math.max(0, Math.min(1, r.have / r.need)) : 0;
  return (
    <li class={`${r.met ? 'met' : ''} ${fresh ? 'fresh' : ''}`}>
      <svg viewBox="0 0 20 20" aria-hidden="true">
        {r.met ? (
          <path d="M3 11l5 5l9-11" />
        ) : (
          <path d="M2 14c4 0 6-2 8-5c2-4 6-4 6-1s-4 4-6 1c-2 3-4 5-8 5M10 9c2 3 4 5 8 5" />
        )}
      </svg>
      <span class="knot-label">
        {r.label}
        <span class="sr-only">{r.met ? ', done' : ', still tied'}</span>
      </span>
      {!r.met && r.need > 1 && (
        <span class="knot-meter" aria-hidden="true">
          <i style={{ width: `${part * 100}%` }} />
        </span>
      )}
    </li>
  );
}

export interface KnotsProps {
  title: string;
  knots: readonly Requirement[];
  loosened: ReadonlySet<string>;
  practice: boolean;
  gate: StarGate | null;
}

export function Knots({ title, knots, loosened, practice, gate }: KnotsProps) {
  if (practice) {
    return (
      <section class="guardian-knots">
        <h2>{gate ? 'A replay for stars' : 'Practice crossing'}</h2>
        <p>
          {gate
            ? `Isle ${gate.level} opens at ${gate.need} stars. You have ${gate.have}. Clean typing earns more.`
            : 'No knots to undo. Every clean letter still counts.'}
        </p>
      </section>
    );
  }
  if (!knots.length) return null;
  const left = knots.filter((k) => !k.met).length;
  return (
    <section class="guardian-knots">
      <h2>{title}</h2>
      <ul>
        {knots.map((r) => (
          <Knot key={r.id} r={r} fresh={loosened.has(r.id)} />
        ))}
      </ul>
      <p>{left ? 'Keep going. There is no rush.' : 'Every knot is undone.'}</p>
    </section>
  );
}
