import { describe, expect, it } from 'vitest';
import { newProfile, readSave } from './document.ts';
import { toRunLog } from './runlog.ts';

const fresh = () => newProfile(1000, { reduceMotion: false, highContrast: false });
const stored = (change: (doc: Record<string, unknown>) => void) => {
  const doc = JSON.parse(JSON.stringify(fresh())) as Record<string, unknown>;
  change(doc);
  return doc;
};

const read10 = (raw: unknown) => readSave(raw, 10);

const summary = {
  level: 2,
  isle: 2,
  mode: 'level' as const,
  lines: [],
  texts: [],
  clean: 0.9,
  wpm: 9,
  requirements: [],
  outcome: 'keep going' as const,
  tiedOff: [],
  carried: [],
  changes: [],
  newlyKept: [],
  nextLevel: 2,
  stars: { before: 0, after: 0 },
  gate: null,
};
const goodRun = toRunLog(summary, { at: 5, sitting: 1, weave: 10, dust: 3 });

describe('readSave', () => {
  it('reads back what was written', () => {
    const doc = fresh();
    doc.learner.level = 4;
    doc.game.dust = 72;
    doc.game.isleLine = { 2: 340, 4: 512 };
    doc.game.isleRate = { 2: 9 };
    doc.game.isleHeld = { 4: { 0: 60, 2: 90 } };
    doc.game.lastOpening = ['pin-points'];
    const read = read10(JSON.parse(JSON.stringify(doc)));
    expect(read.ok && read.profile).toEqual(doc);
  });

  it('gives back the dust for charms no longer sold, once', () => {
    const read = read10(
      stored((d) => {
        const game = d.game as Record<string, unknown>;
        game.charmsKnown = ['pin-points', 'neat-ends', 'left-shuttle'];
        game.dust = 5;
      }),
    );
    if (!read.ok) throw new Error(read.reason);
    expect(read.profile.game).toMatchObject({ dust: 145, refund: 140 });
    expect(read.profile.game.charmsKnown).not.toContain('neat-ends');
    const again = read10(JSON.parse(JSON.stringify(read.profile)));
    expect(again.ok && again.profile.game).toMatchObject({ dust: 145, refund: 140 });
  });

  it('still opens a save from when players had names', () => {
    const read = read10(stored((d) => (d.name = 'Robin')));
    expect(read.ok && read.profile).not.toHaveProperty('name');
  });

  it('refuses a damaged document instead of guessing', () => {
    for (const raw of [
      null,
      'nonsense',
      {},
      stored((d) => delete d.learner),
      stored((d) => (d.learner = { keys: {}, level: 99 })),
      stored((d) => (d.game = { dust: 'lots' })),
    ]) {
      expect(read10(raw)).toEqual({ ok: false, reason: 'broken' });
    }
  });

  it('leaves a save from a newer version alone', () => {
    expect(read10(stored((d) => (d.version = 99)))).toEqual({ ok: false, reason: 'newer' });
  });

  it('fills in anything an older save lacks, keeping what it has', () => {
    const read = read10(
      stored((d) => {
        delete (d.learner as Record<string, unknown>).stars;
        d.settings = { music: 0.1, textSize: 'big' };
      }),
    );
    if (!read.ok) throw new Error(read.reason);
    expect(read.profile.learner.stars).toEqual({});
    expect(read.profile.settings).toEqual({ ...fresh().settings, music: 0.1 });
  });

  // Each of these once blanked a screen for good.
  it('repairs what would break a screen, and keeps the rest', () => {
    const read = read10(
      stored((d) => {
        const learner = d.learner as { level: number; keys: Record<string, unknown> };
        learner.level = 2.5;
        learner.keys = { f: { last: [true, 'yes'], solid: true }, q: { last: [] } };
        const game = d.game as Record<string, unknown>;
        game.tips = ['tut-welcome', 5];
        game.town = ['lamp', 'castle'];
        game.worn = { sail: 'gone', hull: 7 };
        d.settings = { textSize: 1e6, master: -4, quality: 'ultra' };
        d.runs = [{ at: 1, keys: {} }, goodRun, { ...goodRun, noticed: 'no' }, null];
      }),
    );
    if (!read.ok) throw new Error(read.reason);
    const { learner, game, settings, runs } = read.profile;
    expect(learner.level).toBe(2);
    expect(Object.keys(learner.keys).sort()).toEqual(Object.keys(fresh().learner.keys).sort());
    expect(learner.keys.f).toMatchObject({ last: [true], solid: true, sittingFirst: [] });
    expect(game.tips).toEqual(['tut-welcome']);
    expect(game.town).toEqual(['lamp']);
    expect(game.worn).toEqual(fresh().game.worn);
    expect(settings).toMatchObject({ textSize: 1.4, master: 0, quality: 'auto', softBeat: true });
    expect(runs).toEqual([goodRun]);
  });
});
