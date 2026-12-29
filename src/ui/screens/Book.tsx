/** The Pattern Book: what to work on next, and the record behind it. */
import { useEffect, useState } from 'preact/hooks';
import type { Profile } from '../../app/profile.ts';
import { audio, go, profile } from '../../app/store.ts';
import { isleFor } from '../../content/isles.ts';
import { figure, keyTruth, keyWords } from '../../content/keytruth.ts';
import { shows } from '../../content/shows.ts';
import { strandFor } from '../../content/strands.ts';
import { HOME, KEYS, LEFT, RIGHT } from '../../core/layout.ts';
import type { Key, LearnerRecord } from '../../core/types.ts';
import {
  BARS,
  dippedKeys,
  findingRatio,
  handShare,
  keyName,
  keyStat,
  MARK_LABEL,
  paceOpen,
  paceSeries,
  percent,
  share,
} from '../book/analysis.ts';
import {
  CleanChart,
  FingerChart,
  KeyTrend,
  MissChart,
  MixupMap,
  MoveMap,
  PaceChart,
  PracticeChart,
  Strip,
} from '../book/charts.tsx';
import { DataTable } from '../book/Figure.tsx';
import {
  ENOUGH_PRESSES,
  type Finding,
  findings,
  hasEvidence,
  judgedPresses,
} from '../book/findings.ts';
import { introLevel, PHASE, SKILL_LEVEL } from '../book/phase.ts';
import { SOLID_RULE } from '../components/knotwords.ts';
import { MarkShape } from '../components/MarkShape.tsx';
import { Meter } from '../components/Meter.tsx';
import { openIsle } from '../components/play.ts';
import { ReadingPage } from '../components/ReadingPage.tsx';
import { Tabs } from '../components/Tabs.tsx';
import { useCheckGuard } from '../components/useCheckGuard.tsx';
import { useQuietScene } from '../components/useScene.ts';
import { useScreenFocus } from '../components/useScreenFocus.ts';
import { sentence } from '../components/words.ts';
import '../styles/screens.css';

/** The small dot of a key that is still solid but under the bar, as on the key pictures. */
function CareMark({ quiet = false }: { quiet?: boolean }) {
  return (
    <span class="care-mark">
      <i aria-hidden="true" />
      <span class={quiet ? 'sr-only' : ''}>Wants care</span>
    </span>
  );
}

const TABS = [
  { id: 'keys', label: 'Next and keys' },
  { id: 'pairs', label: 'Mix-ups and moves' },
  { id: 'time', label: 'Over time' },
  { id: 'hands', label: 'Hands' },
] as const;

type Tab = (typeof TABS)[number]['id'];

type Start = (level: number, focus?: readonly Key[]) => void;

interface CardProps {
  finding: Finding;
  record: LearnerRecord;
  start: Start;
  lead: boolean;
}

function FindingCard({ finding, record, start, lead }: CardProps) {
  const level = openIsle(record, finding.level);
  const isle = isleFor(level)?.name ?? `isle ${level}`;
  return (
    <li class={`panel finding ${lead ? 'finding-lead' : ''}`}>
      <h3>{finding.title}</h3>
      <p class="finding-evidence">{finding.evidence}</p>
      <p class="muted">{finding.why}</p>
      <button
        type="button"
        class={`btn ${lead ? 'btn-primary' : ''}`}
        data-nav
        onClick={() => start(level, finding.keys)}
      >
        Practise at {isle}
      </button>
    </li>
  );
}

function Next({ record, list, start }: { record: LearnerRecord; list: Finding[]; start: Start }) {
  if (!hasEvidence(record)) {
    const left = ENOUGH_PRESSES - judgedPresses(record);
    return (
      <div class="panel empty">
        <p>
          <strong>Not enough to go on yet.</strong> After about {left} more letters and spaces typed
          with no help, this page will point to the one thing most worth your time.
        </p>
        <button
          type="button"
          class="btn btn-primary"
          data-nav
          onClick={() => go({ name: 'homerow' })}
        >
          Back home
        </button>
      </div>
    );
  }
  if (!list.length)
    return (
      <div class="panel empty">
        <p>
          <strong>Nothing stands out.</strong> Your keys are holding. Set out again to keep them
          warm.
        </p>
      </div>
    );
  return (
    <ul class="findings">
      {list.map((f, i) => (
        <FindingCard key={f.id} finding={f} record={record} start={start} lead={i === 0} />
      ))}
    </ul>
  );
}

function timeWords(record: LearnerRecord, key: Key): string {
  const ratio = findingRatio(record, key);
  if (ratio === null) return key === ' ' ? 'Not compared for space' : 'Not enough to compare yet';
  if (ratio > 1.5) return 'Much longer than your other keys';
  if (ratio > 1.15) return 'A little longer than your other keys';
  return ratio < 0.85 ? 'Less than your other keys' : 'About the same as your other keys';
}

function KeyDetail({ p, keyId }: { p: Profile; keyId: Key }) {
  const stat = keyStat(p.learner, keyId);
  const strand = strandFor(keyId);
  const name = sentence(keyName(keyId));
  const truth = keyTruth(p.learner.keys[keyId]);
  return (
    <section class="panel detail" aria-label={`${name} in detail`} aria-live="polite">
      <header>
        <h3>
          {/* A key under the bar isn't headed "Kept" or "Solid" above words that ask for care. */}
          {name} {stat.dipped ? <CareMark /> : <MarkShape mark={stat.mark} label />}
        </h3>
        <p class="muted">Your {strand?.finger}</p>
      </header>
      {stat.judged === 0 ? (
        <p>
          You have not typed {name} yet.{' '}
          {introLevel(keyId) > p.learner.level
            ? `It joins at ${isleFor(introLevel(keyId))?.name}, isle ${introLevel(keyId)}.`
            : 'It comes up on your next crossing.'}
        </p>
      ) : (
        <>
          <div>
            <h4 class={truth.standing === 'dipped' ? 'wobbly' : ''}>{keyWords(keyId, truth)}</h4>
            <Strip verdicts={stat.strip} name={name} />
            {truth.standing === 'dipped' && (
              <p class="wobbly">
                Nothing is lost. It stays solid unless it falls to {BARS.slipped} of {BARS.of}.
              </p>
            )}
          </div>
          <dl class="facts">
            <dt>Pressed instead</dt>
            <dd>
              {stat.hits.length
                ? stat.hits
                    .map((h) => `${keyName(h.key)} ${h.count === 1 ? 'once' : `${h.count} times`}`)
                    .join(', ')
                : 'Nothing lately'}
            </dd>
            {/* Nothing about time until a level asks for evenness. */}
            {(p.learner.level >= SKILL_LEVEL.even || p.learner.phaseDone) && (
              <>
                <dt>Time to find it</dt>
                <dd>{timeWords(p.learner, keyId)}</dd>
              </>
            )}
            {shows(PHASE, p.learner).total && (
              <>
                <dt>Clean presses</dt>
                <dd>
                  {stat.total} of {BARS.total}
                  <Meter have={stat.total} need={BARS.total} />
                </dd>
              </>
            )}
          </dl>
          <div>
            <h4>Right first time, visit by visit</h4>
            <KeyTrend runs={p.runs} keyId={keyId} />
          </div>
        </>
      )}
      {strand && (
        <>
          <p class="tip-line">{strand.tip}</p>
          <p class="muted small">
            {strand.name}. {strand.home}. {strand.lore}
          </p>
        </>
      )}
    </section>
  );
}

function Keys({ p, list, start }: { p: Profile; list: Finding[]; start: Start }) {
  const [picked, setPicked] = useState<Key>(list.find((f) => f.keys.length)?.keys[0] ?? 'f');
  const [asTable, setAsTable] = useState(false);
  const stats = [...HOME, ' '].map((k) => keyStat(p.learner, k));
  const dipped = dippedKeys(p.learner).length > 0;
  const { total } = shows(PHASE, p.learner);

  const cap = (key: Key) => {
    const s = keyStat(p.learner, key);
    return (
      <button
        type="button"
        key={key}
        class={`cap cap-${s.mark} ${key === ' ' ? 'cap-space' : ''} ${
          key === 'f' || key === 'j' ? 'bump' : ''
        }`}
        data-nav
        aria-pressed={picked === key}
        onClick={() => {
          audio.value?.ui('choose');
          setPicked(key);
        }}
      >
        <span class="cap-letter">{KEYS[key]?.label}</span>
        {s.dipped ? <CareMark quiet /> : <MarkShape mark={s.mark} />}
        <span class="cap-score">{s.of ? figure(s) : 'not yet'}</span>
        {total && (
          <>
            <span class="sr-only">{s.total} clean presses</span>
            <Meter have={s.total} need={BARS.total} />
          </>
        )}
      </button>
    );
  };

  return (
    <>
      <section>
        <h2 class="section-title">Work on this next</h2>
        <Next record={p.learner} list={list} start={start} />
      </section>
      <section class="keys-grid">
        <div class="panel board">
          <header>
            <h2 class="section-title">Your home row</h2>
            <p class="muted">
              Choose a key to look closer. The numbers say how many of its last {BARS.of} tries were
              right first time.
              {total && ` The bar fills towards ${BARS.total} clean ones.`}
            </p>
          </header>
          <div>
            {asTable ? (
              <DataTable
                head={[
                  'Key',
                  'State',
                  `Right of last ${BARS.of}`,
                  ...(total ? ['Clean presses'] : []),
                ]}
                rows={stats.map((s) => [
                  keyName(s.key),
                  MARK_LABEL[s.mark],
                  s.of ? figure(s) : 'not yet',
                  ...(total ? [s.total] : []),
                ])}
              />
            ) : (
              <div class="caps">
                <div class="caps-hand">{LEFT.map(cap)}</div>
                <div class="caps-hand">{RIGHT.map(cap)}</div>
                {cap(' ')}
              </div>
            )}
          </div>
          <div class="legend">
            {(['new', 'settling', 'solid', 'kept', 'slipped'] as const).map((m) => (
              <MarkShape key={m} mark={m} label />
            ))}
            {dipped && <CareMark />}
          </div>
          <p class="muted small">{SOLID_RULE} Kept means it held up on a later visit.</p>
          <div class="chart-tools">
            <button
              type="button"
              class="btn btn-small"
              data-nav
              aria-pressed={asTable}
              onClick={() => setAsTable(!asTable)}
            >
              {asTable ? 'Show the keys' : 'Show as table'}
            </button>
          </div>
        </div>
        <KeyDetail p={p} keyId={picked} />
      </section>
    </>
  );
}

function HandTiles({ record }: { record: LearnerRecord }) {
  const sides = [
    ['Left hand', handShare(record, LEFT)],
    ['Right hand', handShare(record, RIGHT)],
    ['Thumb', handShare(record, [' '])],
  ] as const;
  return (
    <ul class="tiles">
      {sides.map(([name, h]) => (
        <li key={name} class="panel tile">
          <span class="muted">{name}</span>
          <strong>{h.of ? percent(share(h.right, h.of)) : 'No presses'}</strong>
          <span class="muted small">
            {h.of ? `${h.right} of ${h.of} right first time` : 'Set out to fill this in'}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Book() {
  const [tab, setTab] = useState<Tab>('keys');
  useQuietScene();
  // A new tab starts at its top.
  useEffect(() => {
    document.querySelector('.reading-body')?.scrollTo(0, 0);
  }, [tab]);
  useScreenFocus();
  const p = profile.value;
  const { start, warning } = useCheckGuard(p?.learner);
  if (!p) return null;
  const { learner, runs } = p;
  const list = findings(learner, runs);
  // It opens on the keys alone; the other pages come a few isles later.
  const pages = shows(PHASE, learner).bookPages;

  return (
    <ReadingPage
      title="Pattern Book"
      tools={pages && <Tabs tabs={TABS} now={tab} onPick={setTab} label="Pattern Book pages" />}
    >
      {tab === 'keys' && <Keys p={p} list={list} start={start} />}
      {warning}
      {tab === 'pairs' && (
        <>
          <MixupMap record={learner} />
          <MoveMap record={learner} />
        </>
      )}
      {tab === 'time' && (
        <>
          <CleanChart runs={runs} />
          {paceOpen(learner) && <PaceChart points={paceSeries(runs)} />}
          {shows(PHASE, learner).total && <PracticeChart record={learner} />}
        </>
      )}
      {tab === 'hands' && (
        <>
          <HandTiles record={learner} />
          <FingerChart record={learner} />
          <MissChart runs={runs} />
          <p class="muted small">
            The game can't see your fingers. This goes by which key each finger should press.
          </p>
        </>
      )}
    </ReadingPage>
  );
}
