/** Every screen at the common desktop sizes. Pictures are kept for a person to look over. */
import type { Page } from '@playwright/test';
import { choose, onboard, onScreen, open, pause, playCrossing, setOut } from './driver.ts';
import { expect, test } from './fixtures.ts';
import { plant, playedSave } from './seed.ts';

const SIZES = [
  { width: 1024, height: 640 },
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
];

/** What Homerow needs is all on the one screen, with nothing to scroll to. */
const offScreen = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const side = document.querySelector<HTMLElement>('.hr-side');
    const below = side && side.scrollHeight > side.clientHeight + 1 ? ['the left column'] : [];
    return [...document.querySelectorAll<HTMLElement>('.homerow button')]
      .filter((el) => {
        const box = el.getBoundingClientRect();
        return box.bottom > innerHeight || box.right > innerWidth;
      })
      .map((el) => el.textContent || el.getAttribute('aria-label') || '')
      .concat(below);
  });

/** Buttons the F, J and Space legend lies over, counting only the part its scroll box shows. */
const underKeyHint = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const hint = document.querySelector('.key-hint')?.getBoundingClientRect();
    if (!hint) return [];
    return [...document.querySelectorAll<HTMLElement>('button, input')].flatMap((el) => {
      let { left, top, right, bottom } = el.getBoundingClientRect();
      for (let box = el.parentElement; box; box = box.parentElement) {
        if (getComputedStyle(box).overflowY === 'visible') continue;
        const view = box.getBoundingClientRect();
        top = Math.max(top, view.top);
        bottom = Math.min(bottom, view.bottom);
      }
      const over =
        left < hint.right && right > hint.left && top < Math.min(bottom, hint.bottom) - 1;
      return over && bottom > hint.top + 1 ? [el.textContent ?? ''] : [];
    });
  });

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
  expect(await underKeyHint(page), name).toEqual([]);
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
        playedSave((r) => r.level >= 6, 500),
      );
      await open(page, url);
      await visit(page, /^Settings$/, 'settings');
      await visit(page, /^Erase everything$/, 'erase');
      expect(await page.locator('.veil').boundingBox()).toEqual({ x: 0, y: 0, ...viewport });
      await choose(page, /^Keep my progress$/);
      await page.keyboard.press('Escape');
      // The title takes the focus a frame after it appears: moving before then would be undone.
      await expect(page.getByRole('button', { name: 'Continue' })).toBeFocused();
      await visit(page, /^Rule book$/, 'rule-book');
      await page.keyboard.press('Escape');
      await visit(page, /^Continue$/, 'homerow');
      expect(await offScreen(page)).toEqual([]);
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
      await pause(page);
      await look(page, 'paused');
      await visit(page, /^Open the rule book$/, 'rule-book-from-pause');
      // Menu keys are ignored for a moment after a page opens, Esc among them.
      await expect(async () => {
        await page.keyboard.press('Escape');
        await expect(page.locator('.reading-over')).toHaveCount(0, { timeout: 500 });
      }).toPass();
      await choose(page, /^Keep going$/);
      await playCrossing(page, { accuracy: 0.9 });
      // The numbers on the results screen count up for a moment.
      await page.waitForTimeout(1500);
      await look(page, 'results');

      // What is opened from the results goes back to them.
      const headline = await page.locator('.results-head h1').innerText();
      await choose(page, /^Pattern Book$/);
      await onScreen(page, 'book');
      await page.keyboard.press('Escape');
      await onScreen(page, 'results');
      await expect(page.locator('.results-head h1')).toHaveText(headline);
    });
  });
}

test('late in the phase, with dust saved, Homerow still fits the smallest screen', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await plant(
    page,
    baseURL as string,
    playedSave((r) => r.level >= 10, 2350),
  );
  await open(page, baseURL as string);
  await choose(page, /^Continue$/);
  await onScreen(page, 'homerow');
  expect(await offScreen(page)).toEqual([]);
});

test('a second tab is told the game is open elsewhere', async ({ page, context, baseURL }) => {
  await open(page, baseURL as string);
  const second = await context.newPage();
  await second.goto(baseURL as string);
  await expect(second.getByText('Weftward is open in another tab')).toBeVisible();
});
