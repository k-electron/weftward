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
import { PHASE, plant, playedSave } from './seed.ts';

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

test('dust is explained before anything is bought', async ({ page, baseURL }) => {
  const url = baseURL as string;
  const save = playedSave((r) => r.level >= 2, 2000);
  save.game.tips = save.game.tips.filter((id) => id !== 'tut-dust');
  await plant(page, url, save);
  await open(page, url);
  await choose(page, /^Continue$/);
  await choose(page, /^Market$/);

  await expect(page.locator('.results-card')).toContainText('Spending dust');
  // No charms are dealt yet, so none are for sale.
  await expect(page.getByRole('tab', { name: 'Charmwright' })).toHaveCount(0);
  await choose(page, /^Got it$/);
  await expect(page.locator('.results-card')).toHaveCount(0);
});

test('an isle on the big map can be asked about', async ({ page, baseURL }) => {
  const url = baseURL as string;
  await plant(
    page,
    url,
    playedSave((r) => r.level >= 2),
  );
  await open(page, url);
  await choose(page, /^Continue$/);
  const card = page.locator('.isle-card h2');
  const here = await card.innerText();

  const far = ISLES[8] as (typeof ISLES)[number];
  await page.locator(`.map-isles [data-isle="${far.level}"]`).click();
  await expect(card).toHaveText(far.name);
  await expect(page.locator('.isle-card')).toContainText(`mend ${ISLES[7]?.name}, isle 8`);
  // Looking is all it did: the way on is unchanged.
  await expect(page.getByRole('button', { name: `Set out to ${here}` })).toBeVisible();

  await page.locator('.map-isles [data-isle="1"]').click();
  await expect(card).toHaveText(ISLES[0]?.name as string);
  await expect(page.getByRole('button', { name: `Practise at ${ISLES[0]?.name}` })).toBeVisible();
});

test('while the last level waits, stopping is the main choice', async ({ page, baseURL }) => {
  const url = baseURL as string;
  const last = ISLES.at(-1) as (typeof ISLES)[number];
  await plant(
    page,
    url,
    playedSave((r) => r.level === last.level && !r.checkPassed),
  );
  await open(page, url);
  await choose(page, /^Continue$/);
  await expect(page.getByRole('button', { name: 'Goodbye for now' })).toBeFocused();
  await choose(page, /^Goodbye for now$/);
  await expect(page.getByText(`${last.name}’s check opens at`)).toBeVisible();
  await choose(page, /^Continue$/);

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

test('a page left open offers the check once the rest is over', async ({ page, baseURL }) => {
  const url = baseURL as string;
  const last = ISLES.at(-1) as (typeof ISLES)[number];
  const save = playedSave((r) => r.level === last.level && !r.checkPassed);
  save.learner.lastPressAt = Date.now() - PHASE.sittingGapHours * 3_600_000 + 8000;
  await plant(page, url, save);
  await open(page, url);
  await choose(page, /^Continue$/);
  await expect(page.getByRole('button', { name: 'Goodbye for now' })).toBeVisible();
  await expect(page.getByRole('button', { name: `Set out to ${last.name}` })).toBeVisible({
    timeout: 15_000,
  });
});

test('a guardian beaten in practice is announced', async ({ page, baseURL }) => {
  const url = baseURL as string;
  const adrift = ISLES[6] as (typeof ISLES)[number];
  const save = playedSave((r) => r.level >= 9);
  // Travelled on from: not passed, one star.
  save.learner.passed = save.learner.passed.filter((level) => level !== adrift.level);
  save.learner.stars[adrift.level] = 1;
  await plant(page, url, save);
  await open(page, url);
  await choose(page, /^Continue$/);
  await choose(page, new RegExp(`^Isle ${adrift.level},`));
  await choose(page, new RegExp(`^Practise at ${adrift.name}$`));
  await playCrossing(page);
  await expect(page.locator('.results-head h1')).toHaveText(`${adrift.guardian.name} has gone`);
});

/** A save one crossing short of the end of the phase, played to where that crossing leaves you. */
async function endThePhase(page: Page, url: string): Promise<Profile> {
  await plant(page, url, beforeTheCheck());
  await open(page, url);
  // The save is one crossing short, and that crossing is the check, which wants a new sitting.
  await newSitting(page);
  await choose(page, /^Continue$/);
  await setOut(page);
  await playCrossing(page);
  await onScreen(page, 'finale');
  return saved(page);
}

/** One crossing short of passing the check, with every key's practice already in. */
function beforeTheCheck(): Profile {
  const runs = playedSave((r) => r.checkPassed).runs.length;
  const save = playedSave((_, n) => n === runs - 1);
  for (const key of Object.values(save.learner.keys)) {
    key.clean = Math.max(key.clean, PHASE.total.presses);
  }
  return save;
}

/** Presses on as a player would: past the finale and its page, to the results. */
async function throughTheFinale(page: Page): Promise<void> {
  await expect(async () => {
    await page.keyboard.press('Space');
    await page.waitForTimeout(700);
    expect((await read(page)).screen).toBe('results');
  }).toPass();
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
  await choose(page, /^Home$/);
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

const FINAL = ISLES.at(-1) as (typeof ISLES)[number];
const BEFORE = ISLES.at(-2) as (typeof ISLES)[number];

/** The HUD names this isle, its guardian holding the knots. */
async function expectCrossing(page: Page, isle: typeof FINAL): Promise<void> {
  await expect(page.locator('.isle-name')).toHaveText(isle.name);
  await expect(page.locator('.guardian-knots h2')).toHaveText(`${isle.guardian.name}'s knots`);
}

test('passing the check with practice still owed leads to more of the last isle', async ({
  page,
  baseURL,
}) => {
  const url = baseURL as string;
  const save = beforeTheCheck();
  (save.learner.keys.s as { clean: number }).clean = 100;
  await plant(page, url, save);
  await open(page, url);
  await newSitting(page);
  await choose(page, /^Continue$/);
  await setOut(page);
  await playCrossing(page);

  await onScreen(page, 'results');
  await expect(page.locator('.results-head h1')).toHaveText('You passed the check');
  await expect(page.locator('.results-head')).toContainText(`${FINAL.name} · isle ${FINAL.level}`);
  await expect(page.locator('.results-head')).toContainText(`${FINAL.guardian.name} stays until`);

  await choose(page, /^Next crossing$/);
  await expectCrossing(page, FINAL);
  // What is still owed shows on the keys: a thread under each, filling with its clean presses.
  await expect(page.locator('.guardian-knots [data-key="s"] .spool-total')).toBeVisible();
  await leaveCrossing(page);

  // Homerow offers the same crossing, and it is not taken as a replay picked by hand.
  await expect(page.locator('.isle-card')).toContainText(FINAL.guardian.title);
  await choose(page, new RegExp(`^Practise at ${FINAL.name}$`));
  await expectCrossing(page, FINAL);
});

for (const picked of [FINAL, BEFORE]) {
  test(`practice at ${picked.name} that fills the total sends off the last guardian`, async ({
    page,
    baseURL,
  }) => {
    const url = baseURL as string;
    // Passed the check, and one press short on S.
    const save = playedSave((r) => r.phaseDone);
    save.learner.phaseDone = false;
    (save.learner.keys.s as { clean: number }).clean = 299;
    await plant(page, url, save);
    await open(page, url);
    await choose(page, /^Continue$/);
    if (picked !== FINAL) await choose(page, new RegExp(`^Isle ${picked.level},`));
    await choose(page, new RegExp(`^Practise at ${picked.name}$`));
    await expect(page.locator('.isle-name')).toHaveText(picked.name);

    let leaving = false;
    await playCrossing(page, {
      onLine: async () => {
        if ((await read(page)).phase !== 'ending') return;
        await expectCrossing(page, FINAL);
        await expect(page.locator('.guardian-knots p')).toHaveText('The guardian is leaving.');
        leaving = true;
      },
    });
    expect(leaving).toBe(true);
    await onScreen(page, 'finale');
    expect((await saved(page)).runs.at(-1)).toMatchObject({
      level: picked.level,
      mode: 'practice',
      outcome: 'phase done',
    });

    await throughTheFinale(page);
    await expect(page.locator('.results-head h1')).toHaveText('The edge of the sky holds');
    await expect(page.locator('.results-head')).toContainText(`${picked.name} · isle`);
  });
}
