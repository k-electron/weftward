/** Thread x Tension, the charms held, line stitches, dust and the guardian's knots. */
import type { CrossingView, Pull } from '../../app/view.ts';
import type { Requirement, StarGate } from '../../core/types.ts';
import { RarityMark } from './Rarity.tsx';

export function Score({ view }: { view: CrossingView }) {
  // Weave joins the sum once it has been explained.
  const pull: Pull | null = view.explained.pull ? view.pull : null;
  const thread = view.pull?.thread ?? view.thread;
  const tension = view.pull?.tension ?? view.tension;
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
            {/* The sum is only ever shown finished: a number counting up would read as wrong. */}
            <b key={pull.id} class="pop">
              {pull.weave}
            </b>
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
        <span class="sr-only">{r.met ? ', untied' : ', still tied'}</span>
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
            : 'No knots to untie. Every clean letter still counts.'}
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
      <p>{left ? 'Keep going. The moths will wait.' : 'Every knot is untied.'}</p>
    </section>
  );
}
