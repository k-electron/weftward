/** Thread x Tension, the charms held, line stitches, dust and the guardian's knots. */
import type { CrossingView, Pull } from '../../app/view.ts';
import type { Requirement, StarGate } from '../../core/types.ts';
import { knotCount, knotShort } from '../components/knotwords.ts';
import { RarityMark } from './Rarity.tsx';

export function Score({ view }: { view: CrossingView }) {
  // Weave joins the sum once it has been explained.
  const pull: Pull | null = view.explained.pull ? view.pull : null;
  const thread = view.pull?.thread ?? view.thread;
  const tension = view.pull?.tension ?? view.tension;
  return (
    <div class={`score ${pull ? `pulled tier-${pull.tier}` : ''} ${view.leaving ? 'parting' : ''}`}>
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
          {/* Whatever else multiplied the line is in the sum, so the sum is always right. */}
          <Factor times={pull.times / pull.cloth} name="Charms" />
          <Factor times={pull.cloth} name="Isle cloth" />
          {/* One piece, so a narrow window never splits "=" from its answer. */}
          <div class="score-total">
            <span class="score-op">=</span>
            <div class="score-part weave">
              {/* The sum is only ever shown finished: a number counting up would read as wrong. */}
              <b key={pull.id} class="pop">
                {pull.weave}
              </b>
              <span>Weave</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** One more number in the sum, left out when it changes nothing. */
function Factor({ times, name }: { times: number; name: string }) {
  const shown = Math.round(times * 100) / 100;
  if (shown === 1) return null;
  return (
    <>
      <span class="score-op">×</span>
      <div class="score-part times">
        <b>{shown}</b>
        <span>{name}</span>
      </div>
    </>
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

interface KnotProps {
  r: Requirement;
  fresh: boolean;
  checking: boolean;
}

function Knot({ r, fresh, checking }: KnotProps) {
  const part = r.need > 0 ? Math.max(0, Math.min(1, r.have / r.need)) : 0;
  const state = checking ? 'checking' : r.met ? 'met' : '';
  return (
    <li class={`${state} ${fresh ? 'fresh' : ''}`}>
      <svg viewBox="0 0 20 20" aria-hidden="true">
        {checking ? (
          <circle cx="10" cy="10" r="6.5" />
        ) : r.met ? (
          <path d="M3 11l5 5l9-11" />
        ) : (
          <path d="M2 14c4 0 6-2 8-5c2-4 6-4 6-1s-4 4-6 1c-2 3-4 5-8 5M10 9c2 3 4 5 8 5" />
        )}
      </svg>
      <span class="knot-label">
        {r.label}
        {!checking && <span class="sr-only">{r.met ? ', untied' : ', still tied'}</span>}
      </span>
      {checking && <span class="knot-note">being checked</span>}
      {!r.met && r.need > 1 && (
        <span class="knot-note">
          <span class="knot-meter" aria-hidden="true">
            <i style={{ width: `${part * 100}%` }} />
          </span>
          {/* The practice total counts keys, which says more than its share out of 100. */}
          {r.kind === 'total' ? knotShort(r) : knotCount(r)}
        </span>
      )}
    </li>
  );
}

export interface KnotsProps {
  title: string;
  knots: readonly Requirement[];
  loosened: ReadonlySet<string>;
  checking: ReadonlySet<string>;
  practice: boolean;
  gate: StarGate | null;
  /** The last line is in. */
  ending: boolean;
  leaving: boolean;
}

export function Knots(props: KnotsProps) {
  const { title, knots, loosened, checking, practice, gate, ending, leaving } = props;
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
  let next = 'Keep going. The moths will wait.';
  // Once the last line is in, there is nothing more to ask of anyone.
  if (!left) next = ending ? '' : 'Every knot is loose. Finish the crossing.';
  if (leaving) next = 'The guardian is leaving.';
  return (
    <section class="guardian-knots">
      <h2>{title}</h2>
      <ul>
        {knots.map((r) => (
          <Knot key={r.id} r={r} fresh={loosened.has(r.id)} checking={checking.has(r.id)} />
        ))}
      </ul>
      <p>{next}</p>
    </section>
  );
}
