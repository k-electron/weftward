import type { Page } from '@playwright/test';
import type { Profile } from '../../src/app/profile.ts';
import { ISLES } from '../../src/content/isles.ts';
import { LAST_PAGE } from '../../src/content/pages.ts';
import {
  choose,
  leaveCrossing,
  newSitting,
  onScreen,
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
  await expect(page.locator('.ware', { hasText: name })).toContainText('In the mix');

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
  await expect(page.getByText(`${last.name}’s check comes first thing`)).toBeVisible();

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

/** A save one crossing short of the end of the phase, played to where that crossing leaves you. */
async function endThePhase(page: Page, url: string): Promise<Profile> {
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
  await playCrossing(page);
  await onScreen(page, 'finale');
  return saved(page);
}

test('the last crossing of the phase ends it', async ({ page, baseURL }) => {
  const done = await endThePhase(page, baseURL as string);
  expect(done.runs.at(-1)).toMatchObject({ outcome: 'phase done', mode: 'level' });
  expect(done.game.pages).toContain(LAST_PAGE.id);

  // A press left over from typing neither skips the finale nor shows how to.
  const hint = page.locator('.finale-on');
  await page.keyboard.press('Space');
  await expect(hint).toHaveCount(0);
  await page.waitForTimeout(3100);
  await page.keyboard.press('Space');
  await expect(hint).toHaveText('Space: go on');
  const story = page.locator('.last-page h1');
  await expect(story).toHaveCount(0);
  await page.waitForTimeout(600);
  await page.keyboard.press('Space');
  await expect(story).toHaveText(LAST_PAGE.title);

  // Nor does one pressed as the page opens put it away.
  await page.keyboard.press('Space');
  await page.waitForTimeout(1100);
  await expect(story).toBeVisible();
  await page.keyboard.press('Space');

  await expect(page.locator('.results-head h1')).toHaveText('The edge of the sky holds');
  const card = page.locator('.results-card');
  if (await card.isVisible()) await choose(page, /^Got it$/);
  await choose(page, /^Homerow$/);
  await expect(page.getByRole('heading', { name: 'Phase 1 is done' })).toBeVisible();

  // It can be watched again, and leaves the way it came.
  await choose(page, /^Settings$/);
  await choose(page, /^Watch the sky mend again$/);
  await onScreen(page, 'finale');
  await page.keyboard.press('Escape');
  await onScreen(page, 'settings');
});

test('a reload during the finale loses nothing', async ({ page, baseURL }) => {
  const before = await endThePhase(page, baseURL as string);
  await page.reload();
  await onScreen(page, 'title');
  await choose(page, /^Continue$/);
  await expect(page.getByRole('heading', { name: 'Phase 1 is done' })).toBeVisible();
  expect((await read(page)).screen).toBe('homerow');

  const after = await saved(page);
  expect(after.learner.phaseDone).toBe(true);
  expect(after.runs).toHaveLength(before.runs.length);
  expect(after.game.pages).toContain(LAST_PAGE.id);
});
