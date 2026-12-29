/** Thread x Tension, the charms held and the thread along the top. */
import type { Beat, CrossingView, Pull } from '../../app/view.ts';
import type { Charm } from '../../game/types.ts';

const number = (n: number) => n.toLocaleString('en-GB');
/** Without a trail of noughts: ×1.75, ×2, ×3.5. */
const factor = (n: number) => String(Math.round(n * 100) / 100);

/** A charm's share of the sum, as it is said by the number and on its pill. */
export const shareOf = (b: Beat): string =>
  [b.thread && `+${b.thread}`, b.tension && `+${b.tension}`, b.times !== 1 && `×${factor(b.times)}`]
    .filter(Boolean)
    .join(' ');

/**
 * The sum. While a line is typed it is Thread x Tension, with no charms in it. At the pull each
 * charm adds its share in turn, and then the Weave lands above. Every number shown is a true one.
 */
export function Score({ view }: { view: CrossingView }) {
  // Weave joins the screen once it has been explained, and what makes it a crossing later.
  const pull = view.explained.pull ? view.pull : null;
  const landed = pull !== null && pull.at > pull.beats.length;
  const had = pull ? pull.beats.slice(0, pull.at) : [];
  const beat = pull && !landed ? had.at(-1) : undefined;
  const sum = view.explained.sum;
  const thread = pull ? pull.thread + had.reduce((n, b) => n + b.thread, 0) : view.thread;
  const tension = pull ? pull.tension + had.reduce((n, b) => n + b.tension, 0) : view.tension;
  const times = had.reduce((n, b) => n * b.times, 1);
  const by = had.filter((b) => b.times !== 1).at(-1);
  return (
    <div
      class={`score ${landed ? `pulled size-${pull.size}` : ''} ${view.leaving ? 'parting' : ''}`}
    >
      {sum && (
        <div class="score-sum">
          <div class="score-part thread">
            <b key={thread} class="pop">
              {number(thread)}
            </b>
            <span>Thread</span>
            {beat && beat.thread > 0 && <Paid key={pull?.at} beat={beat} amount={beat.thread} />}
          </div>
          <span class="score-op">×</span>
          <div class="score-part tension">
            <b key={tension} class="pop">
              {number(tension)}
            </b>
            <span>Tension</span>
            {beat && beat.tension > 0 && <Paid key={pull?.at} beat={beat} amount={beat.tension} />}
          </div>
          {by && (
            <>
              <span class="score-op">×</span>
              <div class="score-part times" style={{ color: by.colour }}>
                <b key={times} class="pop">
                  {factor(times)}
                </b>
                <span>{view.charms.find((c) => c.id === by.id)?.name}</span>
              </div>
            </>
          )}
        </div>
      )}
      {landed && (
        <div class="score-part weave" key={pull.id}>
          {/* The answer is only ever shown finished: a number counting up would read as wrong. */}
          <b>{number(pull.weave)}</b>
          <span>{pull.size === 'best' ? 'New best!' : 'Weave'}</span>
        </div>
      )}
    </div>
  );
}

/** What the charm whose turn it is adds, floating up from the number it adds it to. */
function Paid({ beat, amount }: { beat: Beat; amount: number }) {
  return (
    <em class="paid" style={{ color: beat.colour }} aria-hidden="true">
      +{amount}
    </em>
  );
}

/**
 * A charm as a pill: its colour, and its rule in a few characters. At the pull each lights in turn
 * and keeps what it added.
 */
export function Pills({
  charms,
  pull = null,
}: {
  charms: readonly (Charm & { fired?: number; colour: string })[];
  pull?: Pull | null;
}) {
  const had = pull ? pull.beats.slice(0, pull.at) : [];
  const turn = pull && pull.at <= pull.beats.length ? had.at(-1)?.id : undefined;
  return (
    <ul class="charm-tags" aria-label="Charms held">
      {charms.map((c) => {
        const share = had.find((b) => b.id === c.id);
        return (
          <li
            key={share ? c.id : `${c.id}-${c.fired}`}
            class={turn === c.id ? 'lit' : share ? 'paid-up' : c.fired ? 'fired' : ''}
            style={{ '--charm': c.colour }}
            title={`${c.name}. ${c.text}`}
          >
            <i aria-hidden="true" />
            <span class="sr-only">{`${c.name}: `}</span>
            <span class="charm-short">{c.short}</span>
            {pull?.beats.some((b) => b.id === c.id) && (
              <em class="share">{share ? shareOf(share) : ''}</em>
            )}
          </li>
        );
      })}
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
