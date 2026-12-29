/** Every screen at a small and a large desktop size. Pictures are kept for a person to look over. */
import type { Page } from '@playwright/test';
import { choose, onboard, open, playCrossing, setOut } from './driver.ts';
import { expect, test } from './fixtures.ts';
import { plant, playedSave } from './seed.ts';

const SIZES = [
  { width: 1024, height: 640 },
  { width: 1440, height: 900 },
];

async function look(page: Page, name: string): Promise<void> {
  const layout = await page.evaluate(() => {
    const more = document.querySelector<HTMLElement>('.more-below:not([hidden])');
    const box = more?.previousElementSibling?.getBoundingClientRect();
    const button = more?.getBoundingClientRect();
    return {
      sideways: document.documentElement.scrollWidth > innerWidth,
      covered: Boolean(box && button && button.top < box.bottom - 1),
      offPage: Boolean(button && button.bottom > innerHeight),
    };
  });
  expect(layout, name).toEqual({ sideways: false, covered: false, offPage: false });
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
}

async function visit(page: Page, button: RegExp, name: string): Promise<void> {
  await choose(page, button);
  await look(page, name);
}

for (const viewport of SIZES) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test('every screen opens cleanly', async ({ page, baseURL }) => {
      const url = baseURL as string;
      await open(page, url);
      await look(page, 'title');
      await onboard(page);
      await look(page, 'first-crossing');

      await plant(
        page,
        url,
        playedSave((r) => r.level >= 4, 500),
      );
      await open(page, url);
      await visit(page, /^Settings$/, 'settings');
      await page.keyboard.press('Escape');
      await visit(page, /^Almanac$/, 'almanac');
      await page.keyboard.press('Escape');
      await visit(page, /^Continue$/, 'homerow');
      await visit(page, /^Market$/, 'market-charms');
      await visit(page, /^Town$/, 'market-town');
      await visit(page, /^Shipyard$/, 'market-shipyard');
      await page.keyboard.press('Escape');
      await choose(page, /^Pattern Book$/);
      const tabs = await page.locator('.tabs .tab').allInnerTexts();
      for (const tab of tabs) await visit(page, new RegExp(`^${tab}$`), `book-${tab}`);
      await page.keyboard.press('Escape');

      await setOut(page);
      await look(page, 'draft');
      await playCrossing(page, { stopAfter: 1, accuracy: 0.9 });
      await look(page, 'crossing');
      await page.keyboard.press('Escape');
      await page.getByRole('heading', { name: 'Paused' }).waitFor();
      await look(page, 'paused');
      await visit(page, /^Open the almanac$/, 'almanac-from-pause');
      await page.keyboard.press('Escape');
      await choose(page, /^Keep going$/);
      await playCrossing(page, { accuracy: 0.9 });
      // The numbers on the results screen count up for a moment.
      await page.waitForTimeout(1500);
      await look(page, 'results');
    });
  });
}

test('a second tab is told the game is open elsewhere', async ({ page, context, baseURL }) => {
  await open(page, baseURL as string);
  const second = await context.newPage();
  await second.goto(baseURL as string);
  await expect(second.getByText('Weftward is open in another tab')).toBeVisible();
});
