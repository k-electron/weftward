/** The Pattern Book's pictures, drawn by hand in SVG. Sums live in analysis.ts. */
import type { RunLog } from '../../app/profile.ts';
import { isleFor } from '../../content/isles.ts';
import { ALL, KEYS, LEFT, RIGHT } from '../../core/layout.ts';
import type { Key, LearnerRecord } from '../../core/types.ts';
import {
  BARS,
  type CrossingPoint,
  confusions,
  crossingSeries,
  fingerPairs,
  keyName,
  keyStats,
  keyTrend,
  type Move,
  missEndings,
  move,
  moveMark,
  percent,
  share,
  shareFloor,
  toldApart,
} from './analysis.ts';
import { Figure, type Mark } from './Figure.tsx';
import { SKILL_LEVEL } from './phase.ts';

const isle = (level: number): string => isleFor(level)?.name ?? `Isle ${level}`;

/** The last 20 presses of one key, oldest first. */
export function Strip({ verdicts, name }: { verdicts: readonly boolean[]; name: string }) {
  const clean = verdicts.filter(Boolean).length;
  const step = 17;
  const slots = Array.from({ length: BARS.of }, (_, i) => ({ x: i * step + 1, v: verdicts[i] }));
  return (
    <svg
      class="strip"
      viewBox={`0 0 ${BARS.of * step} 18`}
      role="img"
      aria-label={`${name}: ${clean} of the last ${verdicts.length} right first time`}
    >
      {slots.map(({ x, v }) => {
        if (v === undefined)
          return (
            <rect key={x} class="strip-none" x={x + 0.5} y={2.5} width={13} height={13} rx={3} />
          );
        if (v)
          return <rect key={x} class="strip-clean" x={x} y={2} width={14} height={14} rx={3} />;
        return (
          <g key={x}>
            <rect class="strip-miss" x={x} y={2} width={14} height={14} rx={3} />
            <path class="strip-cross" d={`M${x + 4} 6l6 6M${x + 10} 6l-6 6`} />
          </g>
        );
      })}
    </svg>
  );
}

const TREND = { w: 340, h: 108, left: 40, right: 10, top: 10, bottom: 22 };

/** An axis names a key as its cap does. */
const cap = (key: string): string => KEYS[key]?.label ?? key;

export function KeyTrend({ runs, keyId }: { runs: readonly RunLog[]; keyId: Key }) {
  const data = keyTrend(runs, keyId);
  const name = keyName(keyId);
  if (data.length < 2)
    return <p class="muted">The trend starts once you have typed {name} on two visits.</p>;
  const values = data.map((d) => share(d.clean, d.judged));
  const floor = shareFloor(values);
  const { w, h, left, right, top, bottom } = TREND;
  const x = (i: number) => left + 4 + (i * (w - left - right - 8)) / (data.length - 1);
  const y = (v: number) => top + (1 - (v - floor) / (1 - floor)) * (h - top - bottom);
  return (
    <svg
      class="trend"
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={`${name} by visit: ${data
        .map((d, i) => `visit ${d.sitting} ${percent(values[i] ?? 0)}`)
        .join(', ')}`}
    >
      {[floor, 1].map((v) => (
        <g key={v}>
          <line class="grid" x1={left} x2={w - right} y1={y(v)} y2={y(v)} />
          <text class="axis" x={left - 6} y={y(v) + 4} text-anchor="end">
            {percent(v)}
          </text>
        </g>
      ))}
      <polyline class="line" points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
      {values.map((v, i) => (
        <circle key={data[i]?.sitting} class="dot" cx={x(i)} cy={y(v)} r={4}>
          <title>{`Visit ${data[i]?.sitting}: ${percent(v)}`}</title>
        </circle>
      ))}
      <text class="axis" x={left} y={h - 4}>
        Visit {data[0]?.sitting}
      </text>
      <text class="axis" x={w - right} y={h - 4} text-anchor="end">
        Visit {data.at(-1)?.sitting}
      </text>
    </svg>
  );
}

// ---------------------------------------------------------------- mix-up map

const CELL = { w: 46, h: 30, left: 70, top: 46 };
const HIT_COLS: readonly string[] = [...ALL, 'other'];

/** One hue, dim to bright: the more often the wrong key, the brighter. */
const heat = (n: number): number => Math.min(5, n);

export function MixupMap({ record }: { record: LearnerRecord }) {
  const all = confusions(record);
  const counts = new Map<string, number>();
  for (const c of all) {
    const id = `${c.asked}|${ALL.includes(c.hit) ? c.hit : 'other'}`;
    counts.set(id, (counts.get(id) ?? 0) + c.count);
  }
  const width = CELL.left + HIT_COLS.length * CELL.w + 4;
  const height = CELL.top + ALL.length * CELL.h + 4;
  const marks: Mark[] = [];
  const label = (k: string) => (k === 'other' ? 'other' : keyName(k));

  return (
    <Figure
      title="Mix-up map"
      note="Rows are the key the line asked for. Columns are what you pressed instead. Each number is how many times in that key's last 20."
      width={width}
      height={height}
      marks={marks}
      empty={
        all.length === 0 && 'No mix-ups to show. When you press one key for another, it lands here.'
      }
      table={{
        head: ['Asked for', 'You pressed', 'Times'],
        rows: all.map((c) => [keyName(c.asked), keyName(c.hit), c.count]),
      }}
      legend={
        <span class="scale">
          Fewer
          {[1, 2, 3, 4, 5].map((n) => (
            <span key={n} class={`swatch heat-${n}`} />
          ))}
          More (5 or more)
        </span>
      }
    >
      <text
        class="axis-title"
        x={CELL.left + (HIT_COLS.length * CELL.w) / 2}
        y={14}
        text-anchor="middle"
      >
        You pressed
      </text>
      <text class="axis-title" x={8} y={CELL.top - 8}>
        Asked
      </text>
      {HIT_COLS.map((k, i) => (
        <text
          key={k}
          class="axis"
          x={CELL.left + i * CELL.w + CELL.w / 2}
          y={CELL.top - 8}
          text-anchor="middle"
        >
          {cap(k)}
        </text>
      ))}
      {ALL.map((asked, row) => {
        const y = CELL.top + row * CELL.h;
        return (
          <g key={asked}>
            <text class="axis" x={CELL.left - 10} y={y + CELL.h / 2 + 4} text-anchor="end">
              {cap(asked)}
            </text>
            {HIT_COLS.map((hit, col) => {
              const x = CELL.left + col * CELL.w;
              const n = counts.get(`${asked}|${hit}`) ?? 0;
              if (n > 0)
                marks.push({
                  id: `${asked}|${hit}`,
                  x,
                  y,
                  w: CELL.w,
                  h: CELL.h,
                  value: n === 1 ? 'Once' : `${n} times`,
                  label: `Asked for ${keyName(asked)}, pressed ${label(hit)}`,
                });
              const cls = asked === hit ? 'cell cell-self' : n ? `cell heat-${heat(n)}` : 'cell';
              return (
                <g key={hit}>
                  <rect
                    class={cls}
                    x={x + 1}
                    y={y + 1}
                    width={CELL.w - 2}
                    height={CELL.h - 2}
                    rx={3}
                  />
                  {n > 0 && (
                    <text
                      class={heat(n) >= 4 ? 'cell-text on-light' : 'cell-text'}
                      x={x + CELL.w / 2}
                      y={y + CELL.h / 2 + 4.5}
                      text-anchor="middle"
                    >
                      {n}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
    </Figure>
  );
}

// ---------------------------------------------------------------- same-hand moves

const MOVE = { w: 62, h: 40, left: 44, top: 46, gap: 36 };
const GLYPH = { good: '✓ ', fair: '~ ', weak: '! ', early: '', untried: '' } as const;
const SAY = {
  good: 'going well',
  fair: 'getting there',
  weak: 'needs practice',
  early: 'only a few tries so far',
  untried: 'not tried yet',
} as const;

export function MoveMap({ record }: { record: LearnerRecord }) {
  const block = MOVE.left + 4 * MOVE.w;
  const width = block * 2 + MOVE.gap;
  const height = MOVE.top + 4 * MOVE.h + 4;
  const marks: Mark[] = [];
  const moves: Move[] = [];

  const grid = (keys: readonly Key[], title: string, offset: number) => (
    <g key={title} transform={`translate(${offset} 0)`}>
      <text class="axis-title" x={MOVE.left + 2 * MOVE.w} y={14} text-anchor="middle">
        {title}
      </text>
      {keys.map((k, i) => (
        <text
          key={k}
          class="axis"
          x={MOVE.left + i * MOVE.w + MOVE.w / 2}
          y={MOVE.top - 8}
          text-anchor="middle"
        >
          then {cap(k)}
        </text>
      ))}
      {keys.map((from, row) => {
        const y = MOVE.top + row * MOVE.h;
        return (
          <g key={from}>
            <text class="axis" x={MOVE.left - 10} y={y + MOVE.h / 2 + 4} text-anchor="end">
              {cap(from)}
            </text>
            {keys.map((to, col) => {
              const x = MOVE.left + col * MOVE.w;
              const box = { x: x + 1, y: y + 1, width: MOVE.w - 2, height: MOVE.h - 2, rx: 3 };
              if (from === to) return <rect key={to} class="cell cell-self" {...box} />;
              const m = move(record, from, to);
              const mark = moveMark(m);
              moves.push(m);
              marks.push({
                id: `${from}>${to}`,
                x: offset + x,
                y,
                w: MOVE.w,
                h: MOVE.h,
                value: m.tries ? `${m.right} of ${m.tries} right` : 'No tries yet',
                label: `${keyName(from)} then ${keyName(to)}: ${SAY[mark]}`,
              });
              return (
                <g key={to}>
                  <rect class={`cell move-${mark}`} {...box} />
                  <text
                    class="cell-text"
                    x={x + MOVE.w / 2}
                    y={y + MOVE.h / 2 + 4.5}
                    text-anchor="middle"
                  >
                    {m.tries ? `${GLYPH[mark]}${m.right}/${m.tries}` : '·'}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );

  const grids = [grid(LEFT, 'Left hand', 0), grid(RIGHT, 'Right hand', block + MOVE.gap)];

  return (
    <Figure
      title="Same-hand moves"
      note="From the key at the side to the key at the top. 7/10 means right on 7 of your last 10 tries."
      width={width}
      height={height}
      marks={marks}
      empty={moves.every((m) => !m.tries) && 'These fill in as you type pairs like S then D.'}
      table={{
        head: ['Move', 'Right', 'Tries'],
        rows: moves
          .filter((m) => m.tries)
          .map((m) => [`${keyName(m.from)} then ${keyName(m.to)}`, m.right, m.tries]),
      }}
      legend={
        <>
          <span>
            <span class="swatch move-good" /> ✓ 8 in 10 or better
          </span>
          <span>
            <span class="swatch move-fair" /> ~ getting there
          </span>
          <span>
            <span class="swatch move-weak" /> ! half or less
          </span>
          <span>
            <span class="swatch move-early" /> under 5 tries
          </span>
        </>
      }
    >
      {grids}
    </Figure>
  );
}

// ---------------------------------------------------------------- over time

const LINE = { w: 860, h: 240, left: 46, right: 16, top: 26, bottom: 28 };

function lineFrame(count: number) {
  const { w, h, left, right, top, bottom } = LINE;
  const x = (i: number) =>
    count < 2 ? (left + w - right) / 2 : left + 10 + (i * (w - left - right - 20)) / (count - 1);
  const y = (part: number) => top + (1 - part) * (h - top - bottom);
  return { x, y };
}

function Gridlines({
  ticks,
  y,
  text,
}: {
  ticks: number[];
  y: (v: number) => number;
  text: (v: number) => string;
}) {
  return (
    <>
      {ticks.map((v) => (
        <g key={v}>
          <line class="grid" x1={LINE.left} x2={LINE.w - LINE.right} y1={y(v)} y2={y(v)} />
          <text class="axis" x={LINE.left - 8} y={y(v) + 4} text-anchor="end">
            {text(v)}
          </text>
        </g>
      ))}
    </>
  );
}

/** A hairline where each new sitting starts, named where there is room. */
function Sittings({ points, x }: { points: readonly CrossingPoint[]; x: (i: number) => number }) {
  let labelled = -100;
  return (
    <>
      {points.map((p, i) => {
        if (!p.newSitting) return null;
        const at = i === 0 ? LINE.left : (x(i - 1) + x(i)) / 2;
        const room = at - labelled >= 76 && at < LINE.w - 70;
        if (room) labelled = at;
        return (
          <g key={p.at}>
            {i > 0 && (
              <line class="sitting" x1={at} x2={at} y1={LINE.top - 6} y2={LINE.h - LINE.bottom} />
            )}
            {room && (
              <text class="axis" x={at + 4} y={LINE.top - 12}>
                Visit {p.sitting}
              </text>
            )}
          </g>
        );
      })}
    </>
  );
}

function pointMarks(
  points: readonly CrossingPoint[],
  x: (i: number) => number,
  value: (p: CrossingPoint) => string,
): Mark[] {
  const band = points.length < 2 ? 40 : x(1) - x(0);
  return points.map((p, i) => ({
    id: String(p.at),
    x: x(i) - band / 2,
    y: LINE.top,
    w: band,
    h: LINE.h - LINE.top - LINE.bottom,
    value: value(p),
    label: `Crossing ${i + 1}, ${isle(p.level)}${p.practice ? ' (practice)' : ''}, visit ${p.sitting}`,
  }));
}

export function CleanChart({ runs }: { runs: readonly RunLog[] }) {
  const points = crossingSeries(runs.filter(toldApart));
  const floor = shareFloor(points.map((p) => p.clean));
  const { x, y: at } = lineFrame(points.length);
  const y = (v: number) => at((v - floor) / (1 - floor));
  const last = points.at(-1);
  return (
    <Figure
      title="Right first time, crossing by crossing"
      note="Share of letters and spaces typed right first time. Those typed with help showing don't count. The early isles use finger patterns, not words, and often score a little lower, so compare crossings from the same isle."
      width={LINE.w}
      height={LINE.h}
      marks={pointMarks(points, x, (p) => `${percent(p.clean)} clean`)}
      empty={
        points.length === 0 &&
        (runs.length === 0
          ? 'Your first crossing puts the first dot here.'
          : 'No dot yet. A crossing gets one when most of it is typed without help.')
      }
      table={{
        head: ['Crossing', 'Isle', 'Visit', 'Clean', 'Kind'],
        rows: points.map((p, i) => [
          i + 1,
          isle(p.level),
          p.sitting,
          percent(p.clean),
          p.practice ? 'Practice' : 'Crossing',
        ]),
      }}
      legend={
        <>
          <span>● Crossing</span>
          <span>○ Practice</span>
          <span>Dashed line: a new visit</span>
        </>
      }
    >
      <Gridlines ticks={[floor, (floor + 1) / 2, 1]} y={y} text={percent} />
      <Sittings points={points} x={x} />
      <polyline class="line" points={points.map((p, i) => `${x(i)},${y(p.clean)}`).join(' ')} />
      {points.map((p, i) => (
        <circle
          key={p.at}
          class={p.practice ? 'dot dot-hollow' : 'dot'}
          cx={x(i)}
          cy={y(p.clean)}
          r={4.5}
        />
      ))}
      {last && (
        <text class="end-label" x={x(points.length - 1)} y={y(last.clean) - 11} text-anchor="end">
          {percent(last.clean)}
        </text>
      )}
      <text class="axis" x={LINE.left} y={LINE.h - 8}>
        Older
      </text>
      <text class="axis" x={LINE.w - LINE.right} y={LINE.h - 8} text-anchor="end">
        Newest
      </text>
    </Figure>
  );
}

export function PaceChart({ points }: { points: readonly CrossingPoint[] }) {
  const top = Math.max(20, Math.ceil(Math.max(0, ...points.map((p) => p.wpm)) / 10) * 10);
  const { x, y: at } = lineFrame(points.length);
  const y = (v: number) => at(v / top);
  return (
    <Figure
      title="Pace"
      note={`Words a minute on your crossings from isle ${SKILL_LEVEL.pace} on, pauses and all. Clean letters come first.`}
      width={LINE.w}
      height={LINE.h}
      marks={pointMarks(points, x, (p) => `${Math.round(p.wpm)} words a minute`)}
      empty={points.length === 0 && 'Your next long crossing puts the first dot here.'}
      table={{
        head: ['Crossing', 'Isle', 'Words a minute'],
        rows: points.map((p, i) => [i + 1, isle(p.level), Math.round(p.wpm)]),
      }}
    >
      <Gridlines ticks={[0, top / 2, top]} y={y} text={String} />
      <Sittings points={points} x={x} />
      <polyline class="line" points={points.map((p, i) => `${x(i)},${y(p.wpm)}`).join(' ')} />
      {points.map((p, i) => (
        <circle key={p.at} class="dot" cx={x(i)} cy={y(p.wpm)} r={4.5} />
      ))}
    </Figure>
  );
}

export function MissChart({ runs }: { runs: readonly RunLog[] }) {
  const m = missEndings(runs);
  const width = 620;
  let from = 0;
  const parts = [
    { id: 'now', n: m.atOnce, label: 'Fixed at once' },
    { id: 'soon', n: m.soon, label: 'Within two presses' },
    { id: 'later', n: m.later, label: 'Later' },
  ]
    .filter((p) => p.n > 0)
    .map((p) => {
      const w = (p.n / m.total) * width;
      const x = from;
      from += w;
      return { ...p, cls: `end-${p.id}`, x, w };
    });
  return (
    <Figure
      title="How your misses end"
      note="Each share is out of your misses in the last 20 crossings. Catch a slip early and there are fewer letters to put right."
      width={width}
      height={34}
      marks={parts.map((p) => ({
        id: p.id,
        x: p.x,
        y: 0,
        w: p.w,
        h: 34,
        value: `${p.n} of ${m.total} misses`,
        label: p.label,
      }))}
      empty={m.total === 0 && 'No misses to sort yet.'}
      table={{ head: ['How it ended', 'Misses'], rows: parts.map((p) => [p.label, p.n]) }}
      legend={parts.map((p) => (
        <span key={p.id}>
          <span class={`swatch ${p.cls}`} /> {p.label}: {percent(share(p.n, m.total))}
        </span>
      ))}
    >
      {parts.map((p, i) => (
        <rect
          key={p.id}
          class={p.cls}
          x={p.x + (i ? 2 : 0)}
          y={6}
          width={Math.max(2, p.w - (i ? 2 : 0))}
          height={22}
          rx={4}
        />
      ))}
    </Figure>
  );
}

// ---------------------------------------------------------------- hands

const BELL = { w: 640, left: 90, right: 30, top: 30, row: 46 };

export function FingerChart({ record }: { record: LearnerRecord }) {
  const pairs = fingerPairs(record);
  const values = pairs
    .flatMap((p) => [p.left, p.right])
    .filter((s) => s.of)
    .map((s) => share(s.right, s.of));
  const floor = shareFloor(values);
  const height = BELL.top + pairs.length * BELL.row + 6;
  const x = (v: number) =>
    BELL.left + ((v - floor) / (1 - floor)) * (BELL.w - BELL.left - BELL.right);
  const marks: Mark[] = [];
  return (
    <Figure
      title="Finger against finger"
      note="Right first time over each key's last 20. The same finger on each hand shares a row."
      width={BELL.w}
      height={height}
      marks={marks}
      empty={values.length === 0 && 'Your two hands line up here after your first crossing.'}
      table={{
        head: ['Finger', 'Left hand', 'Right hand'],
        rows: pairs.map((p) => [
          p.finger,
          ...[p.left, p.right].map((s) =>
            s.of ? `${keyName(s.key)}: ${s.right} of ${s.of}` : `${keyName(s.key)}: not met`,
          ),
        ]),
      }}
      legend={
        <>
          <span>
            <span class="swatch hand-left round" /> Left hand
          </span>
          <span>
            <span class="swatch hand-right" /> Right hand
          </span>
        </>
      }
    >
      {[floor, (floor + 1) / 2, 1].map((v) => (
        <g key={v}>
          <line class="grid" x1={x(v)} x2={x(v)} y1={BELL.top - 8} y2={height - 6} />
          <text class="axis" x={x(v)} y={BELL.top - 14} text-anchor="middle">
            {percent(v)}
          </text>
        </g>
      ))}
      {pairs.map((p, row) => {
        const y = BELL.top + row * BELL.row + BELL.row / 2;
        const sides = [
          { s: p.left, hand: 'left', dy: -8 },
          { s: p.right, hand: 'right', dy: 8 },
        ].filter((side) => side.s.of);
        for (const { s, hand, dy } of sides)
          marks.push({
            id: s.key,
            x: x(share(s.right, s.of)) - 12,
            y: y + dy - 8,
            w: 24,
            h: 16,
            value: `${s.right} of ${s.of}`,
            label: `${keyName(s.key)}, ${hand} ${p.finger} finger`,
          });
        return (
          <g key={p.finger}>
            <text class="axis" x={BELL.left - 24} y={y + 4} text-anchor="end">
              {p.finger}
            </text>
            {sides.map(({ s, hand, dy }) => {
              const cx = x(share(s.right, s.of));
              const cy = y + dy;
              return (
                <g key={hand}>
                  <line class="link" x1={BELL.left} x2={cx} y1={cy} y2={cy} />
                  {hand === 'left' ? (
                    <circle class="hand-left" cx={cx} cy={cy} r={6} />
                  ) : (
                    <rect
                      class="hand-right"
                      x={cx - 5.5}
                      y={cy - 5.5}
                      width={11}
                      height={11}
                      rx={1.5}
                    />
                  )}
                  <text class="axis" x={BELL.left - 6} y={cy + 4} text-anchor="end">
                    {cap(s.key)}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
    </Figure>
  );
}

export function PracticeChart({ record }: { record: LearnerRecord }) {
  const stats = keyStats(record);
  const width = 640;
  const left = 56;
  const right = 52;
  const row = 24;
  const height = stats.length * row + 22;
  const x = (n: number) => left + (Math.min(n, BARS.total) / BARS.total) * (width - left - right);
  return (
    <Figure
      title="Practice counted"
      note={`Every key needs ${BARS.total} clean presses to finish the phase. The number at the end is yours so far. Extra presses on one key can't stand in for another.`}
      width={width}
      height={height}
      marks={stats.map((s, i) => ({
        id: s.key,
        x: 0,
        y: i * row,
        w: width,
        h: row,
        value: `${s.total} of ${BARS.total}`,
        label: `${keyName(s.key)}, clean presses`,
      }))}
      table={{ head: ['Key', 'Clean presses'], rows: stats.map((s) => [keyName(s.key), s.total]) }}
    >
      {stats.map((s, i) => {
        const y = i * row;
        return (
          <g key={s.key}>
            <text class="axis" x={left - 10} y={y + row / 2 + 4} text-anchor="end">
              {cap(s.key)}
            </text>
            <rect
              class="track"
              x={left}
              y={y + 6}
              width={width - left - right}
              height={12}
              rx={4}
            />
            {s.total > 0 && (
              <rect
                class="bar"
                x={left}
                y={y + 6}
                width={Math.max(4, x(s.total) - left)}
                height={12}
                rx={4}
              />
            )}
            <text class="axis" x={width - right + 8} y={y + row / 2 + 4}>
              {s.total >= BARS.total ? `✓ ${s.total}` : s.total}
            </text>
          </g>
        );
      })}
      <text class="axis" x={left} y={height - 6}>
        0
      </text>
      <text class="axis" x={width - right} y={height - 6} text-anchor="end">
        {BARS.total} needed
      </text>
    </Figure>
  );
}
