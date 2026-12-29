import { describe, expect, it } from 'vitest';
import { newProfile, readSave } from './document.ts';

const fresh = () => newProfile(1000, { reduceMotion: false, highContrast: false });
const stored = (change: (doc: Record<string, unknown>) => void) => {
  const doc = JSON.parse(JSON.stringify(fresh())) as Record<string, unknown>;
  change(doc);
  return doc;
};

describe('readSave', () => {
  it('reads back what was written', () => {
    const doc = fresh();
    doc.learner.level = 4;
    doc.game.dust = 72;
    const read = readSave(JSON.parse(JSON.stringify(doc)));
    expect(read.ok && read.profile).toEqual(doc);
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
      expect(readSave(raw)).toEqual({ ok: false, reason: 'broken' });
    }
  });

  it('leaves a save from a newer version alone', () => {
    expect(readSave(stored((d) => (d.version = 99)))).toEqual({ ok: false, reason: 'newer' });
  });

  it('fills in anything an older save lacks, keeping what it has', () => {
    const read = readSave(
      stored((d) => {
        delete (d.learner as Record<string, unknown>).stars;
        d.settings = { music: 0.1, textSize: 'big' };
      }),
    );
    if (!read.ok) throw new Error(read.reason);
    expect(read.profile.learner.stars).toEqual({});
    expect(read.profile.settings).toEqual({ ...fresh().settings, music: 0.1 });
  });
});
