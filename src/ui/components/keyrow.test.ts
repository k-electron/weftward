import { describe, expect, it } from 'vitest';
import { newRecord } from '../../core/index.ts';
import { legendFor, rises, riseWords, spools } from './keyrow.ts';

const tries = (right: number, of = 20) => Array.from({ length: of }, (_, i) => i >= of - right);

function keys(set: Record<string, object>) {
  const record = newRecord();
  for (const [key, change] of Object.entries(set))
    Object.assign(record.keys[key] as object, change);
  return record.keys;
}

const spool = (all: ReturnType<typeof spools>, key: string) => all.find((s) => s.key === key);

describe('the picture of the nine keys', () => {
  it('fills as letters count, and turns solid on the letter that earns it', () => {
    const at = keys({ f: { last: tries(16) } });
    expect(spool(spools(at, { level: 1 }), 'f')).toMatchObject({ right: 16, solid: false });
    const after = spools(at, { level: 1, pending: { f: [true] } });
    expect(spool(after, 'f')).toMatchObject({ fill: 1, solid: true });
  });

  it('keeps a solid key full through a bad patch, until it slips', () => {
    const at = keys({ f: { last: tries(12), solid: true, kept: true } });
    expect(spool(spools(at, { level: 1 }), 'f')).toMatchObject({ fill: 1, solid: true });
    const slipped = spools(at, {
      level: 1,
      pending: { f: [false, false, false, false, false, false, false, false, false] },
    });
    expect(spool(slipped, 'f')).toMatchObject({ solid: false, kept: false });
  });

  it('says how far a key has come, like for like, and praises none that wants care', () => {
    const before = keys({
      l: { last: tries(15) },
      k: { last: tries(3, 3) },
      j: { last: tries(12), solid: true },
    });
    const after = keys({
      l: { last: tries(19), solid: true },
      // K had fewer tries before, and J is still under the bar.
      k: { last: tries(19), solid: true },
      j: { last: tries(15), solid: true },
    });
    expect(rises(before, after).map(riseWords)).toEqual(['L: 19 of 20 right now, up from 15.']);
  });

  it('explains each mark when it is first on screen, and once only', () => {
    const fresh = spools(keys({}), { level: 1 });
    expect(legendFor(fresh, []).map((m) => m.id)).toEqual(['seen-keys']);
    const held = spools(keys({ f: { last: tries(19), solid: true, kept: true } }), { level: 1 });
    expect(legendFor(held, ['seen-keys']).map((m) => m.id)).toEqual(['seen-solid', 'seen-kept']);
  });
});
