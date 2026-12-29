/** The Pattern Book: what to work on next, and the record behind it. */
import { useEffect, useState } from 'preact/hooks';
import type { Profile } from '../../app/profile.ts';
import { audio, go, profile } from '../../app/store.ts';
import { isleFor } from '../../content/isles.ts';
import { strandFor } from '../../content/strands.ts';
import { HOME, LEFT, RIGHT } from '../../core/layout.ts';
import type { Key, LearnerRecord } from '../../core/types.ts';
import {
  BARS,
  findingRatio,
  handShare,
  keyName,
  keyStat,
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
import { introLevel, SKILL_LEVEL } from '../book/phase.ts';
import { MarkShape } from '../components/MarkShape.tsx';
import { Meter } from '../components/Meter.tsx';
import { setOut } from '../components/play.ts';
import { ReadingPage } from '../components/ReadingPage.tsx';
import { Tabs } from '../components/Tabs.tsx';
import { useQuietScene } from '../components/useScene.ts';
import { useScreenFocus } from '../components/useScreenFocus.ts';
import '../styles/screens.css';

const TABS = [
  { id: 'keys', label: 'Next and keys' },
  { id: 'pairs', label: 'Mix-ups and moves' },
  { id: 'time', label: 'Over time' },
  { id: 'hands', label: 'Hands' },
] as const;

type Tab = (typeof TABS)[number]['id'];

function FindingCard({
  finding,
  record,
  lead,
}: {
  finding: Finding;
  record: LearnerRecord;
  lead: boolean;
}) {
  const isle = isleFor(finding.level)?.name ?? `isle ${finding.level}`;
  return (
    <li class={`panel finding ${lead ? 'finding-lead' : ''}`}>
      <h3>{finding.title}</h3>
      <p class="finding-evidence">{finding.evidence}</p>
      <p class="muted">{finding.why}</p>
      <button
        type="button"
        class={`btn ${lead ? 'btn-primary' : ''}`}
        data-nav
        onClick={() => setOut(record, finding.level)}
      >
        Practise at {isle}
      </button>
    </li>
  );
}

function Next({ record, list }: { record: LearnerRecord; list: Finding[] }) {
  if (!hasEvidence(record)) {
    const left = ENOUGH_PRESSES - judgedPresses(record);
    return (
      <div class="panel empty">
        <p>
          <strong>Not enough to go on yet.</strong> After about {left} more presses, this page will
          point to the one thing most worth your time.
        </p>
        <button
          type="button"
          class="btn btn-primary"
          data-nav
          onClick={() => go({ name: 'homerow' })}
        >
          Back to Homerow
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
        <FindingCard key={f.id} finding={f} record={record} lead={i === 0} />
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
  const name = keyId === ' ' ? 'Space' : keyName(keyId);
  return (
    <section class="panel detail" aria-label={`${name} in detail`} aria-live="polite">
      <header>
        <h3>
          {name} <MarkShape mark={stat.mark} label />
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
            <h4>
              Last {stat.of}: {stat.right} right first time
            </h4>
            <Strip verdicts={stat.strip} name={name} />
          </div>
          <dl class="facts">
            <dt>Pressed instead</dt>
            <dd>
              {stat.hits.length
                ? stat.hits.map((h) => `${keyName(h.key)} ×${h.count}`).join(', ')
                : 'Nothing lately'}
            </dd>
            {/* Nothing about time until a level asks for evenness. */}
            {(p.learner.level >= SKILL_LEVEL.even || p.learner.phaseDone) && (
              <>
                <dt>Time to find it</dt>
                <dd>{timeWords(p.learner, keyId)}</dd>
              </>
            )}
            <dt>Clean presses</dt>
            <dd>
              {stat.total} of {BARS.total}
              <Meter have={stat.total} need={BARS.total} />
            </dd>
          </dl>
          <div>
            <h4>Sitting by sitting</h4>
            <KeyTrend runs={p.runs} keyId={keyId} />
          </div>
        </>
      )}
      {strand && <p class="tip-line">{strand.tip}</p>}
    </section>
  );
}

function Keys({ p, list }: { p: Profile; list: Finding[] }) {
  const [picked, setPicked] = useState<Key>(list.find((f) => f.keys.length)?.keys[0] ?? 'f');
  const [asTable, setAsTable] = useState(false);
  const stats = [...HOME, ' '].map((k) => keyStat(p.learner, k));

  const cap = (key: Key) => {
    const s = keyStat(p.learner, key);
    const name = keyName(key);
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
        <span class="cap-letter">{name}</span>
        <MarkShape mark={s.mark} />
        <span class="cap-score">{s.of ? `${s.right}/${s.of}` : 'not yet'}</span>
        <span class="sr-only">{s.total} clean presses</span>
        <Meter have={s.total} need={BARS.total} />
      </button>
    );
  };

  return (
    <>
      <section>
        <h2 class="section-title">Work on this next</h2>
        <Next record={p.learner} list={list} />
      </section>
      <section class="keys-grid">
        <div class="panel board">
          <header>
            <h2 class="section-title">Your home row</h2>
            <p class="muted">
              Choose a key to look closer. Each shows its last {BARS.of} presses, and a bar towards{' '}
              {BARS.total} clean ones.
            </p>
          </header>
          <div>
            {asTable ? (
              <DataTable
                head={['Key', 'State', `Right of last ${BARS.of}`, 'Clean presses']}
                rows={stats.map((s) => [
                  keyName(s.key),
                  s.mark,
                  s.of ? `${s.right} of ${s.of}` : '-',
                  s.total,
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
          </div>
          <p class="muted small">
            Solid is {BARS.solid} of the last {BARS.of}, and a solid key stays solid until it drops
            to {BARS.slipped}. Kept means it held up in a later sitting.
          </p>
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
  if (!p) return null;
  const { learner, runs } = p;
  const list = findings(learner, runs);

  return (
    <ReadingPage
      title="Pattern Book"
      tools={<Tabs tabs={TABS} now={tab} onPick={setTab} label="Pattern Book pages" />}
    >
      {tab === 'keys' && <Keys p={p} list={list} />}
      {tab === 'pairs' && (
        <>
          <MixupMap record={learner} />
          <MoveMap record={learner} />
        </>
      )}
      {tab === 'time' && (
        <>
          <CleanChart runs={runs} />
          {paceOpen(learner) ? (
            <PaceChart points={paceSeries(runs)} />
          ) : (
            <p class="panel quiet-note">
              Pace is not shown yet. Clean letters come first, and pace joins at{' '}
              {isleFor(SKILL_LEVEL.pace)?.name}, isle {SKILL_LEVEL.pace}.
            </p>
          )}
          <PracticeChart record={learner} />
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
