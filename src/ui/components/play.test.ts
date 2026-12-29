import { describe, expect, it } from 'vitest';
import { screen } from '../../app/store.ts';
import { isleToRaise, newRecord } from '../../core/index.ts';
import { PHASE } from '../book/phase.ts';
import { setOut } from './play.ts';

describe('setting out at a shut star gate', () => {
  const record = { ...newRecord(), level: 5, stars: { 1: 1, 2: 1, 3: 1, 4: 1 } };
  const offered = isleToRaise(PHASE, record);

  it('leaves the offered isle to the engine, so the try counts and the offer moves on', () => {
    setOut(record, offered);
    expect(screen.value).toEqual({ name: 'crossing' });
  });

  it('keeps an isle picked by hand', () => {
    setOut(record, offered + 1);
    expect(screen.value).toEqual({ name: 'crossing', practiceLevel: offered + 1 });
  });
});
