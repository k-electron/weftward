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
  const log = await playCrossing(page, { accuracy: 0.9 });
  expect(log.said.join(' ')).toMatch(/Thread and tension.*The pull/);

  expect(log.run).toMatchObject({ level: 1, mode: 'level' });
  expect(log.lines).toBeGreaterThanOrEqual(5);
  await expect(page.locator('.results-head h1')).toHaveText(log.headline as string);
  const profile = await saved(page);
  expect(profile).toMatchObject({ onboarded: true });
  expect(profile.runs).toHaveLength(1);

  // What is opened from the results goes back to them.
  await choose(page, /^Pattern Book$/);
  await onScreen(page, 'book');
  await page.keyboard.press('Escape');
  await onScreen(page, 'results');
  await expect(page.locator('.results-head h1')).toHaveText(log.headline as string);
});

test('typing on after pausing does not work the menu', async ({ page, baseURL }) => {
  await open(page, baseURL as string);
  await onboard(page);
  await playCrossing(page, { stopAfter: 1 });
  await page.keyboard.press('Escape');
  await page.keyboard.type('jfj jjf ', { delay: 150 });
  // Nothing was picked, so there was nothing for a Space to choose.
  await expect(page.locator('.pause button:focus')).toHaveCount(0);
  expect((await read(page)).phase).toBe('paused');
  await expect(page.locator('.reading-over')).toHaveCount(0);

  await pause(page);
  await choose(page, /^Leave for Homerow$/);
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
  const dustShown = Number(await page.locator('.hud-purse dd').last().innerText());
  expect(dustShown).toBeGreaterThan(0);

  await page.goto(testUrl(url));
  const mid = await saved(page);
  expect(mid.game.dust).toBe(dustShown);
  expect(mid.learner.keys.f?.judged).toBeGreaterThan(0);

  await setOut(page);
  const log = await playCrossing(page);
  const after = await saved(page);
  // Only this crossing's dust is added: what was banked before the reload isn't counted twice.
  expect(after.game.dust).toBe(dustShown + (log.run?.dust ?? 0));
  expect(after.game.dustEver).toBe(after.game.dust);

  await page.goto(testUrl(url));
  await setOut(page);
  expect(await saved(page)).toEqual(expect.objectContaining({ runs: after.runs }));
  expect((await saved(page)).game.dust).toBe(after.game.dust);
});

test('leaving a crossing banks its dust once', async ({ page, baseURL }) => {
  await open(page, baseURL as string);
  await onboard(page);
  await playCrossing(page, { stopAfter: 3 });
  const dustShown = Number(await page.locator('.hud-purse dd').last().innerText());
  await leaveCrossing(page);
  await expect.poll(async () => (await saved(page)).game.dust).toBe(dustShown);
});
