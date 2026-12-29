import type { Profile } from '../../src/app/profile.ts';
import { ISLES } from '../../src/content/isles.ts';
import {
  choose,
  leaveCrossing,
  newSitting,
  open,
  playCrossing,
  read,
  savedProfile,
  setOut,
} from './driver.ts';
import { expect, test } from './fixtures.ts';
import { plant, playedSave } from './seed.ts';

const saved = savedProfile<Profile>;

test('a charm can be bought, and is then owned', async ({ page, baseURL }) => {
  const url = baseURL as string;
  const save = playedSave((r) => r.level >= 3, 2000);
  await plant(page, url, save);
  await open(page, url);
  await choose(page, /^Continue$/);
  await choose(page, /^Market$/);

  const ware = page.locator('.ware-sale').first();
  const name = await ware.locator('.ware-name').innerText();
  await choose(page, new RegExp(`^${name}`));
  await expect(page.getByText('Press again to buy')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.locator('.market-said')).toHaveText(`${name} is yours.`);
  await expect(page.locator('.ware', { hasText: name })).toContainText('In your draft');

  const { game } = await saved(page);
  expect(game.charmsKnown).toHaveLength(save.game.charmsKnown.length + 1);
  expect(game.dust).toBeLessThan(2000);
});

test('the last level stays closed until a new sitting', async ({ page, baseURL }) => {
  const url = baseURL as string;
  const last = ISLES.at(-1) as (typeof ISLES)[number];
  await plant(
    page,
    url,
    playedSave((r) => r.level === last.level && !r.checkPassed),
  );
  await open(page, url);
  await choose(page, /^Continue$/);
  await expect(page.getByText(`${last.name} only comes out after a rest`)).toBeVisible();

  await setOut(page);
  await expect(page.locator('.guardian-knots h2')).not.toHaveText(`${last.guardian.name}'s knots`);
  await leaveCrossing(page);

  await newSitting(page);
  // Homerow reads the clock as it draws.
  await choose(page, /^Market$/);
  await page.keyboard.press('Escape');
  await choose(page, new RegExp(`^Set out to ${last.name}$`));
  await expect(page.locator('.guardian-knots h2')).toHaveText(`${last.guardian.name}'s knots`);
});

test('the last crossing of the phase ends it', async ({ page, baseURL }) => {
  const url = baseURL as string;
  const runs = playedSave((r) => r.phaseDone).runs.length;
  await plant(
    page,
    url,
    playedSave((_, n) => n === runs - 1),
  );
  await open(page, url);
  // The save is one crossing short, and that crossing is the check, which wants a new sitting.
  await newSitting(page);
  await choose(page, /^Continue$/);
  await setOut(page);
  const log = await playCrossing(page);

  expect(log.run).toMatchObject({ outcome: 'phase done', mode: 'level' });
  await expect(page.locator('.results-head h1')).toHaveText('The edge of the sky holds');
  await choose(page, /^Homerow$/);
  await expect(page.getByText('Phase 1 is done')).toBeVisible();
  expect((await read(page)).screen).toBe('homerow');
});
