import type { Profile } from '../../src/app/profile.ts';
import {
  choose,
  leaveCrossing,
  onboard,
  onScreen,
  open,
  pause,
  playCrossing,
  read,
  type State,
  savedProfile,
  setOut,
  testUrl,
} from './driver.ts';
import { expect, test } from './fixtures.ts';

const saved = savedProfile<Profile>;

test('a new player gets from the title to results by keyboard alone', async ({ page, baseURL }) => {
  await open(page, baseURL as string);
  await onboard(page);
  // Words the cards have not explained yet stay off the screen.
  await expect(page.locator('.hud-knots .isle-name')).toBeVisible();
  await expect(page.locator('.hud-purse, .score, .guardian-knots')).toHaveCount(0);
  // Loose enough that one crossing doesn't mend the first isle.
  const log = await playCrossing(page, { accuracy: 0.7 });
  expect(log.said.join(' ')).toMatch(/Weave, your score/);

  expect(log.run).toMatchObject({ level: 1, mode: 'level' });
  expect(log.lines).toBeGreaterThanOrEqual(5);
  await expect(page.locator('.results-head h1')).toHaveText(log.headline as string);
  const profile = await saved(page);
  expect(profile).toMatchObject({ onboarded: true });
  expect(profile.runs).toHaveLength(1);

  // One new thing at a time: no dust, stars or charms to read about yet.
  await expect(page.getByRole('button', { name: /^(Market|Pattern Book)$/ })).toHaveCount(0);
  await expect(page.locator('.results-stars, .dust')).toHaveCount(0);
  await choose(page, /^Home$/);
  await onScreen(page, 'homerow');
  await expect(page.locator('.stars, .dust-line, .keyrow-stretch')).toHaveCount(0);
  expect(log.drafts).toEqual([]);
});

test('typing on after pausing does not work the menu', async ({ page, baseURL }) => {
  await open(page, baseURL as string);
  await onboard(page);
  await playCrossing(page, { stopAfter: 1 });
  await page.keyboard.press('Escape');
  await page.keyboard.type('jfj jjf ', { delay: 150 });
  // Typed on, the spaces chose nothing.
  expect((await read(page)).phase).toBe('paused');
  await expect(page.locator('.reading-over')).toHaveCount(0);

  // After a moment's rest Space does what the legend says.
  await pause(page);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await read(page)).phase).not.toBe('paused');

  // The mouse can pause too.
  await page.locator('.pause-hint').click();
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  await page.waitForTimeout(700);
  await choose(page, /^Leave for home$/);
  expect((await read(page)).screen).toBe('crossing');
  await expect(page.getByRole('button', { name: 'Press again to leave' })).toBeFocused();
});

test('a miss waits for the right key, and typing on takes you back', async ({ page, baseURL }) => {
  await open(page, baseURL as string);
  await onboard(page);
  await page.keyboard.press('KeyF');
  await page.keyboard.press('KeyJ');
  await expect.poll(async () => (await read(page)).phase).toBe('typing');
  const line = (await read(page)).line as string;

  await page.keyboard.press('KeyK');
  await expect(page.locator('.ch.now.missed')).toBeVisible();
  expect((await read(page)).cursor).toBe(0);

  // Carry on as if the first letter had gone in. Before long the screen steps in.
  const message = page.locator('.play .message');
  let typed = 0;
  for (const letter of line.slice(1, 8)) {
    await page.keyboard.press(letter === ' ' ? 'Space' : letter);
    typed++;
    if ((await message.innerText()).startsWith('Back to the')) break;
  }
  await expect(message).toContainText('Back to the');
  expect((await read(page)).cursor).toBeLessThan(typed);
  await expect(page.locator('.ch.now')).toHaveClass(/missed/);
});

test('the save survives a reload, mid-crossing and after results', async ({ page, baseURL }) => {
  const url = baseURL as string;
  await open(page, url);
  await onboard(page);
  await playCrossing(page, { stopAfter: 3 });
  const banked = (await saved(page)).game.dust;
  expect(banked).toBeGreaterThan(0);

  await page.goto(testUrl(url));
  const mid = await saved(page);
  expect(mid.game.dust).toBe(banked);
  expect(mid.learner.keys.f?.judged).toBeGreaterThan(0);

  // Homerow says once what became of the crossing that was under way.
  await choose(page, /^Continue$/);
  await expect(page.getByText('Your last crossing was cut short.')).toBeVisible();

  await setOut(page);
  const log = await playCrossing(page);
  const after = await saved(page);
  // Only this crossing's dust is added: what was banked before the reload isn't counted twice.
  expect(after.game.dust).toBe(banked + (log.run?.dust ?? 0));

  await page.goto(testUrl(url));
  await setOut(page);
  expect(await saved(page)).toEqual(expect.objectContaining({ runs: after.runs }));
  expect((await saved(page)).game.dust).toBe(after.game.dust);
});

test('any key cuts the reckoning short, and does nothing else', async ({ page, baseURL }) => {
  await open(page, baseURL as string);
  await onboard(page);
  const reckoning = page.locator('.reckoning');
  await Promise.all([
    playCrossing(page),
    (async () => {
      await reckoning.waitFor({ timeout: 90_000 });
      // Space would take the results' main button if it counted there too.
      await page.keyboard.press('Space');
      // Well inside the time it would have stayed up by itself.
      await expect(page.locator('.results-head')).toBeVisible({ timeout: 1200 });
    })(),
  ]);
  await expect(reckoning).toHaveCount(0);
  await page.waitForTimeout(1200);
  await expect(page.locator('.results-head')).toBeVisible();
});

test('typing on past the last line skips nothing and starts nothing', async ({ page, baseURL }) => {
  await open(page, baseURL as string);
  await onboard(page);
  const tap = async () => {
    await page.keyboard.press('Space');
    await page.waitForTimeout(150);
  };
  const reckoning = page.locator('.reckoning');
  await Promise.all([
    playCrossing(page),
    (async () => {
      await page.waitForFunction(
        () => (window as unknown as { __weftward?: State }).__weftward?.phase === 'ending',
        null,
        { timeout: 90_000, polling: 50 },
      );
      for (let i = 0; i < 100 && !(await reckoning.isVisible()); i++) await tap();
      for (let i = 0; i < 5; i++) await tap();
      await expect(reckoning).toBeVisible();
      // Left to run its course, it gives way to the results, where the typing is still ignored.
      for (let i = 0; i < 20; i++) await tap();
    })(),
  ]);
  expect((await read(page)).screen).toBe('results');
  await page.waitForTimeout(700);
  await page.keyboard.press('Space');
  await onScreen(page, 'crossing');
});

test('leaving a crossing banks its dust once', async ({ page, baseURL }) => {
  await open(page, baseURL as string);
  await onboard(page);
  await playCrossing(page, { stopAfter: 3 });
  const banked = (await saved(page)).game.dust;
  await leaveCrossing(page);
  await expect(page.getByText('cut short')).toHaveCount(0);
  await expect.poll(async () => (await saved(page)).game.dust).toBe(banked);
});
