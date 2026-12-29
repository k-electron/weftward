/**
 * The frame every chart sits in. The SVG is the picture; plain elements laid over it are the
 * hover and focus targets, so each point can be read by mouse, by Tab or from the home row.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '../../app/store.ts';
import { focusFirst, guardNav } from '../nav.ts';

/** One readable point, placed in the SVG's own units. */
export interface Mark {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  value: string;
  label: string;
}

export interface TableData {
  head: string[];
  rows: (string | number)[][];
}

export function DataTable({ head, rows }: TableData) {
  return (
    <table class="data">
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.join('|')}>
            {row.map((cell, i) =>
              i === 0 ? (
                <th key={head[i]} scope="row">
                  {cell}
                </th>
              ) : (
                <td key={head[i]}>{cell}</td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface Props {
  title: string;
  note?: ComponentChildren;
  legend?: ComponentChildren;
  width: number;
  height: number;
  /** Read after the chart has drawn, so a chart may fill it while drawing. */
  marks: Mark[];
  table: TableData;
  /** Said instead of the chart when there is nothing to plot yet. */
  empty?: string | false;
  children: ComponentChildren;
}

export function Figure(props: Props) {
  const { title, note, legend, width, height, marks, table, empty, children } = props;
  const [asTable, setAsTable] = useState(false);
  const [stepping, setStepping] = useState(false);
  const [tip, setTip] = useState<Mark | null>(null);
  const stepButton = useRef<HTMLButtonElement>(null);
  const stepped = useRef(false);

  useEffect(() => {
    if (stepping) {
      stepped.current = true;
      guardNav(150);
      focusFirst();
    } else if (stepped.current) {
      stepButton.current?.focus();
    }
  }, [stepping]);

  const choose = (run: () => void) => () => {
    audio.value?.ui('choose');
    setTip(null);
    run();
  };

  const tipX = tip ? (tip.x + tip.w / 2) / width : 0;
  const below = tip ? tip.y < height * 0.3 : false;

  return (
    <figure class="panel chart" {...(stepping ? { 'data-nav-scope': true } : {})}>
      <figcaption>
        <h3>{title}</h3>
        {note && <p class="muted">{note}</p>}
      </figcaption>
      {empty ? (
        <p class="chart-empty">{empty}</p>
      ) : (
        <>
          {legend && <div class="legend">{legend}</div>}
          {/* A steady wrapper: swapping it must not move the buttons, or they lose focus. */}
          <div>
            {asTable ? (
              <DataTable {...table} />
            ) : (
              <div class="plot" style={{ maxWidth: `${width}px` }}>
                <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}>
                  {children}
                </svg>
                {marks.map((m, i) => (
                  <button
                    type="button"
                    key={m.id}
                    class="hit"
                    aria-label={`${m.label}: ${m.value}`}
                    {...(stepping ? { 'data-nav': true } : {})}
                    {...(stepping && i === 0 ? { 'data-nav-first': true } : {})}
                    style={{
                      left: `${(m.x / width) * 100}%`,
                      top: `${(m.y / height) * 100}%`,
                      width: `${(m.w / width) * 100}%`,
                      height: `${(m.h / height) * 100}%`,
                    }}
                    onPointerEnter={() => setTip(m)}
                    onPointerLeave={() => setTip(null)}
                    onFocus={() => setTip(m)}
                    onBlur={() => setTip(null)}
                  />
                ))}
                {tip && (
                  <div
                    class={`tip ${tipX < 0.2 ? 'tip-start' : tipX > 0.8 ? 'tip-end' : ''} ${below ? 'tip-below' : ''}`}
                    style={{
                      left: `${tipX * 100}%`,
                      top: `${((below ? tip.y + tip.h : tip.y) / height) * 100}%`,
                    }}
                    aria-hidden="true"
                  >
                    <strong>{tip.value}</strong>
                    <span>{tip.label}</span>
                  </div>
                )}
              </div>
            )}
          </div>
          <div class="chart-tools">
            {stepping ? (
              <button
                type="button"
                class="btn btn-small"
                data-nav
                data-nav-back
                onClick={choose(() => setStepping(false))}
              >
                Done reading
              </button>
            ) : (
              <>
                <button
                  type="button"
                  class="btn btn-small"
                  data-nav
                  aria-pressed={asTable}
                  onClick={choose(() => setAsTable(!asTable))}
                >
                  {asTable ? 'Show the chart' : 'Show as table'}
                </button>
                {!asTable && marks.length > 0 && (
                  <button
                    ref={stepButton}
                    type="button"
                    class="btn btn-small"
                    data-nav
                    onClick={choose(() => setStepping(true))}
                  >
                    Read point by point
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}
    </figure>
  );
}
