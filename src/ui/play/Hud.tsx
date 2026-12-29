/** Thread x Tension, the charms held and the thread along the top. */
import type { CrossingView, Factor, Pay, Pull } from '../../app/view.ts';
import type { Charm } from '../../game/types.ts';

export function Score({ view }: { view: CrossingView }) {
  // Weave joins the sum once it has been explained.
  const pull: Pull | null = view.explained.pull ? view.pull : null;
  const thread = view.pull?.thread ?? view.thread;
  const tension = view.pull?.tension ?? view.tension;
  const { pays } = view;
  return (
    <div class={`score ${pull ? `pulled size-${pull.size}` : ''} ${view.leaving ? 'parting' : ''}`}>
      <div class="score-part thread">
        <b key={thread} class="pop">
          {thread}
        </b>
        <span>Thread</span>
        {pays.thread && <Paid key={pays.thread.seq} pay={pays.thread} />}
      </div>
      <span class="score-op">×</span>
      <div class="score-part tension">
        <b key={tension} class="pop">
          {tension}
        </b>
        <span>Tension</span>
        {pays.tension && <Paid key={pays.tension.seq} pay={pays.tension} />}
      </div>
      {pull && (
        <>
          {/* Each charm that multiplies the line has its turn, so the sum is always right. */}
          {pull.factors.map((f, i) => (
            <Times key={`${pull.id}-${f.name}`} factor={f} beat={i} />
          ))}
          <div class="score-total" key={pull.id} style={{ '--beat': pull.factors.length }}>
            <span class="score-op">=</span>
            <div class="score-part weave">
              {/* The sum is only ever shown finished: a number counting up would read as wrong. */}
              <b>{pull.weave}</b>
              <span>{pull.size === 'best' ? 'New best!' : 'Weave'}</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** What charms have just added, floating up from the number they added it to. */
function Paid({ pay }: { pay: Pay }) {
  return (
    <em class="paid" style={{ color: pay.colour }} aria-hidden="true">
      +{pay.amount}
    </em>
  );
}

/** One more number in the sum, under the name of the charm that brought it. */
function Times({ factor, beat }: { factor: Factor; beat: number }) {
  return (
    <div class="score-factor" style={{ '--beat': beat, color: factor.colour }}>
      <span class="score-op">×</span>
      <div class="score-part times">
        <b>{Math.round(factor.times * 100) / 100}</b>
        <span>{factor.name}</span>
      </div>
    </div>
  );
}

/** A charm as a pill: its colour, and its rule in a few characters. */
export function Pills({
  charms,
}: {
  charms: readonly (Charm & { fired?: number; colour: string })[];
}) {
  return (
    <ul class="charm-tags" aria-label="Charms held">
      {charms.map((c) => (
        <li
          key={`${c.id}-${c.fired}`}
          class={c.fired ? 'fired' : ''}
          style={{ '--charm': c.colour }}
          title={`${c.name}. ${c.text}`}
        >
          <i aria-hidden="true" />
          <span class="sr-only">{`${c.name}: `}</span>
          <span class="charm-short">{c.short}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The thread along the top: a stitch for every line the crossing could take, so its end is in
 * sight from the start, and above them the Weave, filling towards three marks.
 */
export function Thread({ view }: { view: CrossingView }) {
  const { woven, lines, early } = view;
  // The marks wait for the card that explains them.
  const marks = view.explained.marks ? view.marks : null;
  /** The last mark stands near the end, with a little thread past it. */
  const along = (weave: number) => Math.min(100, (weave / (marks?.at.at(-1) ?? 1)) * 92);
  return (
    <div class={early ? 'top-thread early' : 'top-thread'}>
      {marks && (
        <div class="weave-line" role="img" aria-label={`Marks passed: ${marks.passed} of 3`}>
          <b style={{ width: `${along(marks.filled)}%` }} />
          {marks.at.map((at, i) => (
            <span
              key={at}
              class={i < marks.passed ? 'pennant passed' : 'pennant'}
              style={{ left: `${along(at)}%` }}
            >
              <svg viewBox="0 0 14 16" aria-hidden="true">
                <path d="M2 16V1l11 4.5L2 10" />
              </svg>
              {Array.from({ length: 6 }, (_, n) => (
                <i key={n} />
              ))}
            </span>
          ))}
        </div>
      )}
      <div class="stitches" role="img" aria-label={`Lines woven: ${woven} of up to ${lines}`}>
        {Array.from({ length: lines }, (_, i) => (
          <i key={i} class={i < woven ? 'sewn' : i === woven && !early ? 'now' : ''} />
        ))}
      </div>
      {early && <p class="early-note">Early! That was all it needed.</p>}
    </div>
  );
}
