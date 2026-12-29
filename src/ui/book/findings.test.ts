import { describe, expect, it } from 'vitest';
import { newRecord } from '../../core/index.ts';
import { ALL } from '../../core/layout.ts';
import type { KeyRecord, LearnerRecord } from '../../core/types.ts';
import { findings, hasEvidence } from './findings.ts';
import { SKILL_LEVEL } from './phase.ts';

/** A key with `right` of its last 20 clean; every miss was `hit`. */
function key(right: number, hit = 'g', extra: Partial<KeyRecord> = {}): KeyRecord {
  const last = Array.from({ length: 20 }, (_, i) => i < right);
  return {
    last,
    solid: right >= 17,
    slipped: false,
    kept: false,
    solidSitting: null,
    sittingFirst: [],
    clean: 320,
    judged: 350,
    wrong: last.map((ok) => (ok ? null : hit)),
    times: Array(20).fill(400),
    ...extra,
  };
}

function learner(
  keys: Record<string, KeyRecord> = {},
  extra: Partial<LearnerRecord> = {},
): LearnerRecord {
  return {
    ...newRecord(),
    level: 6,
    keys: { ...Object.fromEntries(ALL.map((k) => [k, key(20)])), ...keys },
    ...extra,
  };
}

const ids = (record: LearnerRecord) => findings(record, []).map((f) => f.id);

describe('findings', () => {
  it('says nothing until there is enough to go on', () => {
    const early = learner();
    early.keys = { f: key(5, 'd', { judged: 12 }) };
    expect(hasEvidence(early)).toBe(false);
    expect(findings(early, [])).toEqual([]);
  });

  it('is quiet when every key is holding', () => {
    expect(ids(learner())).toEqual([]);
  });

  it('puts a slipped key above a weak one, and both above a mix-up', () => {
    const record = learner({
      s: key(12, 'd'),
      a: key(10, 'q', { slipped: true, solid: false }),
      l: key(17, 'k'),
    });
    expect(ids(record)).toEqual(['key:a', 'key:s', 'mixup:l/k']);
  });

  it('gives a weak key one card, not a second one for what was hit instead', () => {
    const list = findings(learner({ s: key(12, 'd') }), []);
    expect(list.map((f) => f.id)).toEqual(['key:s']);
    expect(list[0]?.evidence).toContain('D 8 times');
  });

  it('names the direction of a mix-up', () => {
    const [found] = findings(learner({ d: key(17, 's') }), []);
    expect(found?.id).toBe('mixup:d/s');
    expect(found?.evidence).toContain('asked for D, you pressed S 3 times');
  });

  it('leaves out a mix-up with a key no line has asked for yet', () => {
    const unmet = key(0, 'g', { last: [], wrong: [], judged: 0 });
    expect(ids(learner({ f: key(17, 'a'), a: unmet }, { level: 1 }))).toEqual([]);
  });

  it('calls the thumb a thumb', () => {
    const [found] = findings(learner({ ' ': key(12, 'f') }), []);
    expect(found?.why).toContain('use your thumb each time');
  });

  it('drops a mix-up once it has been passed since', () => {
    const passed = Array(10).fill(true);
    expect(ids(learner({ d: key(17, 's') }, { mixups: { 'd/s': passed } }))).toEqual([]);
  });

  it('lists no more than three', () => {
    const weak = Object.fromEntries(['a', 's', 'd', 'k', 'l'].map((k) => [k, key(9)]));
    expect(findings(learner(weak), [])).toHaveLength(3);
  });

  it('reports slow noticing and a weak same-hand move', () => {
    const record = learner(
      {},
      {
        noticed: [true, false, false, true, false, false, true, false, true, false],
        moves: { 's>d': [false, false, false, true, false, true, false, false] },
      },
    );
    expect(ids(record)).toEqual(['noticed', 'move:s>d']);
  });

  it('never sends a learner to a level they have not reached', () => {
    const record = learner(
      { d: key(17, 's') },
      { level: 3, moves: { 's>d': Array(8).fill(false) } },
    );
    const list = findings(record, []);
    expect(list.length).toBeGreaterThan(0);
    for (const f of list) expect(f.level).toBeLessThanOrEqual(3);
  });

  it('keeps quiet about finding time until a level asks for evenness', () => {
    const slow = { k: key(20, 'g', { times: Array(20).fill(900) }) };
    expect(ids(learner(slow, { level: SKILL_LEVEL.even - 1 }))).toEqual([]);
    expect(ids(learner(slow, { level: SKILL_LEVEL.even }))).toEqual(['slow:k']);
  });

  it('puts owed practice first once the check is passed', () => {
    const record = learner(
      { ';': key(20, 'g', { clean: 260 }), s: key(12, 'd') },
      { level: 10, checkPassed: true },
    );
    expect(ids(record)[0]).toBe('total:;');
  });
});
