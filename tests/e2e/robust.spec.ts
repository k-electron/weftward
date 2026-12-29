/** What happens when the browser, the window or the player's settings are awkward. */
import type { Page } from '@playwright/test';
import type { Profile } from '../../src/app/profile.ts';
import { choose, onboard, open, pause, read, setOut, testUrl } from './driver.ts';
import { expect, test } from './fixtures.ts';
import { plant, playedSave } from './seed.ts';

const storedKeys = (page: Page): Promise<string[]> =>
  page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const request = indexedDB.open('weftward-save');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const get = request.result.transaction('docs').objectStore('docs').getAllKeys();
          get.onsuccess = () => {
            request.result.close();
            resolve(get.result.map(String));
          };
        };
      }),
  );

/** A home key that is neither wanted nor next. Not one that would read as a moved hand. */
async function typeWrong(page: Page): Promise<void> {
  const { line, cursor } = await read(page);
  const near = (line as string).slice(cursor, cursor + 2);
  await page.keyboard.press([...'fjdk'].find((k) => !near.includes(k)) as string);
}

/** A save at isle 4 or later, then on to its first line, past any charms. */
async function toTheLine(
  page: Page,
  url: string,
  change?: (p: Profile) => void,
  level = 4,
): Promise<void> {
  const save = playedSave((r) => r.level >= level);
  change?.(save);
  // Not the first crossing at this isle, so no new keys hold the charms back until F and J.
  const last = save.runs.at(-1);
  if (last) save.runs.push({ ...last, level: save.learner.level });
  await plant(page, url, save);
  await open(page, url);
  await choose(page, /^Continue$/);
  await setOut(page);
  // A press takes a charm, or puts a card away, once the game has stopped ignoring keys.
  await expect(async () => {
    if ((await read(page)).phase !== 'ready') await page.keyboard.press('Space');
    await page.waitForTimeout(700);
    expect((await read(page)).phase).toBe('ready');
  }).toPass();
}

const typed = (c: string) => (c === ' ' ? 'Space' : c === ';' ? 'Semicolon' : c);

async function typeNext(page: Page, count = 1): Promise<void> {
  for (let i = 0; i < count; i++) {
    const { line, cursor } = await read(page);
    await page.keyboard.press(typed((line as string).charAt(cursor)));
  }
}

test('with site data blocked the game is played, not locked out', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    const refused = () => new DOMException('The request was denied.', 'SecurityError');
    LockManager.prototype.request = () => Promise.reject(refused());
    IDBFactory.prototype.open = () => {
      throw refused();
    };
  });
  await open(page, baseURL as string);
  await expect(page.getByText('This browser will not let us save')).toBeVisible();
  await onboard(page);
});

test('a long line at a large text size takes two rows, and holds still', async ({
  page,
  baseURL,
}) => {
  // The later isles have the long lines.
  await toTheLine(
    page,
    baseURL as string,
    (p) => {
      p.settings.textSize = 1.4;
    },
    9,
  );
  await page.keyboard.press('f');
  await page.keyboard.press('j');
  const rows = page.locator('.typing-line br');
  await expect(rows).toHaveCount(1);
  expect(await rows.evaluate((br) => br.previousElementSibling?.textContent)).toBe(' ');
  const where = () => page.locator('.typing-line').boundingBox();
  const before = await where();
  await typeNext(page, 3);
  expect(await where()).toEqual(before);
  const size = await page
    .locator('.typing-line')
    .evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(size).toBeGreaterThan(55);
});

test('a screen reader hears the line, and one word about a wrong key', async ({
  page,
  baseURL,
}) => {
  await toTheLine(page, baseURL as string);
  await page.keyboard.press('f');
  await page.keyboard.press('j');
  const { line } = await read(page);
  const live = page.locator('.play [aria-live]');
  const group = (line as string).split(' ')[0] as string;
  await expect(live.filter({ hasText: group.replaceAll(';', ' semicolon') })).toHaveCount(1);
  const slip = page.getByText('Not that key.');
  await expect(slip).toHaveCount(0);
  await typeWrong(page);
  await expect(slip).toHaveCount(1);
  const node = await slip.elementHandle();
  await typeWrong(page);
  expect(await node?.evaluate((el) => el.isConnected)).toBe(true);
});

test('with motion reduced a wrong key still shows red', async ({ page, baseURL }) => {
  await toTheLine(page, baseURL as string, (p) => {
    p.settings.reduceMotion = true;
  });
  await page.keyboard.press('f');
  await page.keyboard.press('j');
  await typeWrong(page);
  await page.waitForTimeout(250);
  const colour = () =>
    page.locator('.ch.now').evaluate((el) => getComputedStyle(el, '::before').backgroundColor);
  expect(await colour()).toBe('rgb(239, 144, 121)');
  await expect.poll(colour).toBe('rgb(230, 181, 73)');
});

test('a small window draws in, and a tiny one waits without losing the crossing', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await toTheLine(page, baseURL as string);
  await expect(page.locator('.guardian-knots')).toBeHidden();
  await expect(page.locator('.corner')).toBeHidden();
  const ready = await page.locator('.ready h2').boundingBox();
  const purse = await page
    .locator('.hud-purse, .hud-middle')
    .evaluateAll((all) => Math.max(...all.map((el) => el.getBoundingClientRect().bottom)));
  expect(ready?.y).toBeGreaterThan(purse);

  await page.keyboard.press('f');
  await page.keyboard.press('j');
  await typeNext(page);
  const at = await read(page);
  await page.setViewportSize({ width: 500, height: 300 });
  await expect(page.getByText('Please make the window bigger')).toBeVisible();
  await page.keyboard.press('KeyG');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  await page.waitForTimeout(700);
  await page.keyboard.press('Escape');
  expect(await read(page)).toEqual(at);
});

test('a message sits at the top, and the pause menu puts it away', async ({ page, baseURL }) => {
  await toTheLine(page, baseURL as string);
  await page.evaluate(() =>
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', key: 'q' })),
  );
  await page.keyboard.press('f');
  await page.keyboard.press('j');
  const notice = page.locator('.notice');
  const box = await notice.boundingBox();
  const line = await page.locator('.typing-line').boundingBox();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThan(line?.y ?? 0);
  await pause(page);
  await choose(page, /^Close the message$/);
  await expect(notice).toHaveCount(0);
});

test('Tab stays in the pause menu', async ({ page, baseURL }) => {
  await toTheLine(page, baseURL as string);
  await pause(page);
  for (let i = 0; i < 7; i++) {
    await page.keyboard.press(i < 5 ? 'Tab' : 'Shift+Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('.pause'))).toBe(true);
  }
});

test('the other-tab screen has its button ready', async ({ page, context, baseURL }) => {
  await open(page, baseURL as string);
  const second = await context.newPage();
  await second.goto(baseURL as string);
  const takeOver = second.getByRole('button', { name: 'Play here instead' });
  await expect(takeOver).toBeFocused();
  // Only a lock taken from a tab that held it counts as "elsewhere".
  await second.waitForTimeout(700);
  await second.keyboard.press('Space');
  await expect(takeOver).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Play here instead' })).toBeFocused();
});

test('a second import keeps the first save, and Erase leaves nothing', async ({
  page,
  baseURL,
}) => {
  const url = baseURL as string;
  const mine = playedSave((r) => r.level >= 4);
  await plant(page, url, mine);
  await open(page, url);
  await choose(page, /^Settings$/);
  for (const level of [2, 3]) {
    await page.locator('input[type=file]').setInputFiles({
      name: 'other.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(playedSave((r) => r.level >= level))),
    });
    await expect(page.locator('.said')).toHaveText('Imported your save.');
  }
  await expect(page.getByText(`${mine.game.crossings} crossings`)).toBeVisible();

  await choose(page, /^Undo import$/);
  await expect(page.getByRole('alertdialog')).toContainText(`${mine.game.crossings} crossings`);
  await page.waitForTimeout(400);
  await choose(page, /^Undo import$/);
  await expect(page.locator('.said')).toHaveText('Your old save is back.');
  await expect(page.getByRole('button', { name: 'Import a save' })).toBeFocused();
  expect(await storedKeys(page)).not.toContain('before-import');
  expect(await storedKeys(page)).toContain('damaged');

  await choose(page, /^Erase everything$/);
  await page.waitForTimeout(400);
  await choose(page, /^Erase everything$/);
  await expect.poll(() => storedKeys(page)).toEqual(['profile']);
});

test('a save from a newer version is never erased, and Erase says why', async ({
  page,
  baseURL,
}) => {
  const url = baseURL as string;
  await plant(page, url, { ...playedSave((r) => r.level >= 2), version: 99 });
  await open(page, url);
  await choose(page, /^Settings$/);
  await choose(page, /^Erase everything$/);
  await page.waitForTimeout(400);
  await choose(page, /^Erase everything$/);
  await expect(page.locator('.said')).toContainText('newer Weftward');
  expect(await storedKeys(page)).toEqual(['profile']);
});

test('a reload at the charms deals the same ones', async ({ page, baseURL }) => {
  const url = baseURL as string;
  await plant(
    page,
    url,
    playedSave((r) => r.level >= 4),
  );
  const deal = async () => {
    await open(page, url);
    await choose(page, /^Continue$/);
    await setOut(page);
    // The isle's new keys are shown first, and F and J bring the charms.
    await page.keyboard.press('f');
    await page.keyboard.press('j');
    await expect(page.locator('.charm-card')).not.toHaveCount(0);
    return page.locator('.charm-card strong').allInnerTexts();
  };
  const first = await deal();
  expect(await deal()).toEqual(first);
});

test('a picture lost three times is said, and the game plays on', async ({ page, baseURL }) => {
  await toTheLine(page, baseURL as string);
  const backend = () =>
    page.evaluate(
      () => (window as unknown as { __weftward: { backend: string } }).__weftward.backend,
    );
  expect(await backend()).toBe('webgl');
  for (let n = 0; n < 3; n++) {
    await expect.poll(backend).toBe('webgl');
    await page
      .locator('#stage canvas')
      .evaluate((c) => c.dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
  }
  await expect(page.getByText('The picture stopped working.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload' })).toBeVisible();
  await page.keyboard.press('f');
  await page.keyboard.press('j');
  await typeNext(page);
  expect((await read(page)).cursor).toBe(1);
});

test('a slow line shows the loom being threaded', async ({ page, baseURL }) => {
  let arrive = () => {};
  const held = new Promise<void>((done) => {
    arrive = done;
  });
  await page.route('**/assets/index-*.js', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(testUrl(baseURL as string), { waitUntil: 'commit' });
  await expect(page.getByText('Threading the loom')).toBeVisible();
  arrive();
  await expect(page.getByRole('button', { name: 'Begin' })).toBeVisible();
  await expect(page.getByText('Threading the loom')).toBeHidden();
});

test('a move made straight after the pause is heeded, so Space takes the card meant', async ({
  page,
  baseURL,
}) => {
  await plant(
    page,
    baseURL as string,
    playedSave((r) => r.level >= 4),
  );
  await open(page, baseURL as string);
  await choose(page, /^Continue$/);
  await setOut(page);
  await page.keyboard.press('f');
  await page.keyboard.press('j');
  const cards = page.locator('.draft-cards button');
  await expect(cards.first()).toBeFocused();
  await pause(page);
  await page.keyboard.press('Escape');
  await page.keyboard.press('j');
  await expect(cards.nth(1)).toBeFocused();
});
