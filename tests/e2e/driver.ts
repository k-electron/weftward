/**
 * A player for browser tests and playtests. It drives the real game with real key presses; the
 * `?test` hook is only read, apart from the clock offset that starts a new sitting.
 *
 *   node tests/e2e/driver.ts --url http://127.0.0.1:4317 --out <dir> --crossings 3 --accuracy 0.9 --shots
 *
 * More: --delay ms, --lag presses, --weak k:0.5, --charm 1|name, --stop-after lines, --seed n,
 * --new-sitting (before each later crossing), --viewport 1280x720, --webgpu, --animate.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium, type Page } from '@playwright/test';
import type { RunLog } from '../../src/app/profile.ts';
import { HOME, KEYS } from '../../src/core/layout.ts';
import { createRng } from '../../src/core/rng.ts';

export const WEBGPU_ARGS = [
  '--enable-unsafe-webgpu',
  '--enable-features=Vulkan,DefaultANGLEVulkan,VulkanFromANGLE',
  '--use-angle=swiftshader',
  '--use-vulkan=swiftshader',
  '--use-webgpu-adapter=swiftshader',
  '--enable-unsafe-swiftshader',
];

export interface PlayOptions {
  /** Chance a letter is typed right first time. */
  accuracy?: number;
  /** Milliseconds between presses. */
  delay?: number;
  /** After a wrong key, how many further letters are typed before going back to it. */
  lag?: number;
  /** One key typed worse than the rest. */
  weak?: { key: string; accuracy: number };
  /** Which card to take from a draft: its place from 0, or part of its name. */
  charm?: number | string;
  /** Return once this many lines are woven, with the crossing still under way. */
  stopAfter?: number;
  seed?: number;
  /** Called when a line has just been finished. */
  onLine?: (woven: number) => Promise<void>;
}

export interface CrossingLog {
  /** Lines finished during this call. */
  lines: number;
  texts: string[];
  presses: number;
  misses: number;
  /** Tutorial cards, Bobbin and messages that were on screen. */
  said: string[];
  drafts: { cards: string[]; took: string }[];
  /** Null when the crossing was left running. */
  run: Pick<RunLog, 'level' | 'mode' | 'outcome' | 'clean' | 'dust' | 'weave'> | null;
  headline: string | null;
  seconds: number;
}

export interface State {
  screen: string;
  phase: string | null;
  line: string | null;
  cursor: number;
}

interface Hook extends State {
  backend: string;
  offset: number;
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** A little more than the quiet the game waits for before a menu or card takes keys. */
const settle = () => sleep(700);

export const read = (page: Page): Promise<State> =>
  page.evaluate(() => {
    const h = (window as unknown as { __weftward: State }).__weftward;
    return { screen: h.screen, phase: h.phase, line: h.line, cursor: h.cursor ?? 0 };
  });

export async function onScreen(page: Page, screen: string): Promise<void> {
  await page.waitForFunction(
    (name) => (window as unknown as { __weftward?: State }).__weftward?.screen === name,
    screen,
  );
}

/** Waits until the crossing on screen is listening for keys. */
export async function inCrossing(page: Page): Promise<void> {
  await page.waitForFunction(
    () => (window as unknown as { __weftward?: State }).__weftward?.phase != null,
  );
}

/** Pauses, and waits until the menu listens. */
export async function pause(page: Page): Promise<void> {
  const paused = page.getByRole('heading', { name: 'Paused' });
  // A draft ignores menu keys briefly, so the first Esc may not be taken.
  for (let i = 0; i < 20 && !(await paused.isVisible()); i++) {
    await page.keyboard.press('Escape');
    await sleep(150);
  }
  await settle();
}

/** Pauses and leaves for Homerow, from a line or from a draft. */
export async function leaveCrossing(page: Page): Promise<void> {
  await pause(page);
  await choose(page, /^Leave for home$/);
  await page.keyboard.press('Space');
  await onScreen(page, 'homerow');
}

/** Collects page errors, console errors and failed requests from now on. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`page: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  page.on('requestfailed', (r) => errors.push(`request: ${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`);
  });
  return errors;
}

export const testUrl = (url: string, still = true): string =>
  `${url.replace(/\/$/, '')}/?test${still ? '&still' : ''}`;

/** Loads the game and waits for the title and the canvas. */
export async function open(page: Page, url: string, still = true): Promise<void> {
  await page.goto(testUrl(url, still));
  await onScreen(page, 'title');
  await page
    .waitForFunction(
      () => (window as unknown as { __weftward: Hook }).__weftward.backend !== 'none',
      null,
      { timeout: 15_000 },
    )
    .catch(() => {});
}

export const backend = (page: Page): Promise<string> =>
  page.evaluate(() => (window as unknown as { __weftward: Hook }).__weftward.backend);

/** Moves the clock the game reads, so the next crossing opens a new sitting. */
export async function newSitting(page: Page, hours = 5): Promise<void> {
  await page.evaluate((ms) => {
    (window as unknown as { __weftward: Hook }).__weftward.offset += ms;
  }, hours * 3_600_000);
}

const focused = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return '';
    return (el.getAttribute('aria-label') ?? el.textContent ?? '').trim();
  });

/** Presses Space on the focused control. False if it did nothing: menu keys may be held off. */
async function spaceClicks(page: Page): Promise<boolean> {
  const flag = await page.evaluateHandle(() => {
    const seen = { clicked: false };
    // On the document: the control itself may be redrawn between here and the press.
    document.addEventListener('click', () => (seen.clicked = true), { capture: true, once: true });
    return seen;
  });
  await page.keyboard.press('Space');
  return flag.evaluate((seen) => seen.clicked);
}

/** Steps to a control with J, as a player would, and chooses it with Space. */
export async function choose(page: Page, name: RegExp): Promise<void> {
  const seen = new Set<string>();
  let stuck = 0;
  for (let i = 0; i < 150; i++) {
    const at = await focused(page);
    if (name.test(at)) {
      if (await spaceClicks(page)) return;
      await sleep(80);
      continue;
    }
    seen.add(at);
    await page.keyboard.press('KeyJ');
    // Menu keys are ignored for a moment after some screens open, and in the pause menu until no key
    // has been pressed for a while: then stop pressing, as a player would.
    stuck = (await focused(page)) === at ? stuck + 1 : 0;
    if (stuck > 0) await sleep(stuck % 4 === 0 ? 700 : 60);
  }
  throw new Error(`No control like ${name} by keyboard. Reached: ${[...seen].join(' | ')}`);
}

/** Presses until the screen changes: the first presses may land while menu keys are held off. */
async function spaceTo(page: Page, screen: string): Promise<void> {
  for (let i = 0; i < 60 && (await read(page)).screen !== screen; i++) {
    await page.keyboard.press('Space');
    await sleep(80);
  }
  await onScreen(page, screen);
}

/** Title to the first crossing: Begin, Next, F J Space, Next, Start typing. */
export async function onboard(page: Page): Promise<void> {
  await choose(page, /^Begin$/);
  await onScreen(page, 'onboarding');
  await page.locator('button.btn-primary:focus').waitFor();
  await choose(page, /^Next$/);
  await page.locator('.onboard-hands').waitFor();
  // The screen starts listening a moment after it is drawn. Until then F only moves the focus,
  // so it is safe to press again; J and Space wait until F has been ticked off.
  const ticked = page.locator('.onboard-hands .key.done');
  for (let i = 0; i < 50 && (await ticked.count()) === 0; i++) {
    await sleep(100);
    await page.keyboard.press('KeyF');
  }
  for (const code of ['KeyJ', 'Space']) await page.keyboard.press(code);
  await page.getByText('That is home').waitFor();
  await choose(page, /^Next$/);
  await choose(page, /^Start typing$/);
  await inCrossing(page);
}

/** From the title, results or Homerow to a crossing, by the suggested button. */
export async function setOut(page: Page): Promise<void> {
  const { screen } = await read(page);
  if (screen === 'crossing') return;
  if (screen === 'title') await spaceTo(page, 'homerow');
  // The end of the phase: a player presses through it to the results.
  for (let i = 0; i < 30 && (await read(page)).screen === 'finale'; i++) {
    await page.keyboard.press('Space');
    await settle();
  }
  if ((await read(page)).screen === 'results') {
    await choose(page, /^(Next crossing|Home|Finish for today|Choose an isle)$/);
    await page.waitForFunction(
      () => (window as unknown as { __weftward: State }).__weftward.screen !== 'results',
    );
  }
  if ((await read(page)).screen === 'homerow') await choose(page, /^(Set out|Practise|Win stars)/);
  await inCrossing(page);
}

/** The saved profile, read straight from the browser's store. */
export const savedProfile = <T = Record<string, unknown>>(page: Page): Promise<T> =>
  page.evaluate(
    () =>
      new Promise<unknown>((resolve, reject) => {
        const request = indexedDB.open('weftward-save');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const get = db.transaction('docs').objectStore('docs').get('profile');
          get.onerror = () => reject(get.error);
          get.onsuccess = () => {
            db.close();
            resolve(get.result);
          };
        };
      }),
  ) as Promise<T>;

async function note(page: Page, said: string[]): Promise<void> {
  const texts = await page.locator('.play .corner, .play .lesson, .play .message').allInnerTexts();
  for (const text of texts) {
    const flat = text.replace(/\s+/g, ' ').trim();
    if (flat && !said.includes(flat)) said.push(flat);
  }
}

async function takeCharm(
  page: Page,
  want: number | string,
): Promise<{ cards: string[]; took: string }> {
  const cards = await page.locator('.charm-card strong').allInnerTexts();
  const found =
    typeof want === 'number'
      ? Math.min(want, cards.length - 1)
      : Math.max(
          0,
          cards.findIndex((c) => c.toLowerCase().includes(want.toLowerCase())),
        );
  // The draft ignores menu keys briefly, so a typed line can't choose by accident.
  await sleep(650);
  for (let i = 0; i < found; i++) await page.keyboard.press('KeyJ');
  await page.keyboard.press('Space');
  await page.waitForFunction(
    () => (window as unknown as { __weftward: State }).__weftward.phase !== 'draft',
  );
  return { cards, took: cards[found] ?? '' };
}

const code = (key: string): string => KEYS[key]?.code ?? key;

/** Plays the crossing on screen until it ends, or until `stopAfter` lines are woven. */
export async function playCrossing(page: Page, options: PlayOptions = {}): Promise<CrossingLog> {
  const { accuracy = 1, delay = 0, lag = 0, weak, charm = 0, stopAfter } = options;
  const rng = createRng(options.seed ?? 1);
  const began = Date.now();
  const log: CrossingLog = {
    lines: 0,
    texts: [],
    presses: 0,
    misses: 0,
    said: [],
    drafts: [],
    run: null,
    headline: null,
    seconds: 0,
  };
  const press = async (key: string) => {
    await page.keyboard.press(code(key));
    log.presses++;
    if (delay) await sleep(delay);
  };
  const start = await read(page);
  let counted = start.line !== null && start.cursor >= start.line.length;
  /** The letter already missed once, so it is typed right the next time. */
  let spoiled = '';

  for (;;) {
    const state = await read(page);
    if (state.screen !== 'crossing') break;
    const line = state.line ?? '';
    const finished = line !== '' && state.cursor >= line.length;
    // The last line of a crossing is finished while the sky is already closing.
    if (finished && !counted) {
      counted = true;
      log.lines++;
      log.texts.push(line);
      await note(page, log.said);
      await options.onLine?.(log.lines);
    }
    if (stopAfter !== undefined && log.lines >= stopAfter) break;
    if (finished && state.phase === 'typing') {
      await page.waitForFunction((done) => {
        const h = (window as unknown as { __weftward: State }).__weftward;
        return h.phase !== 'typing' || h.line !== done || h.cursor < done.length;
      }, line);
      continue;
    }
    if (state.phase === 'ready') {
      await note(page, log.said);
      await press('f');
      await press('j');
    } else if (state.phase === 'draft') {
      log.drafts.push(await takeCharm(page, charm));
    } else if (state.phase === 'card') {
      await note(page, log.said);
      await settle();
      await page.keyboard.press('Space');
      await sleep(50);
    } else if (state.phase === 'paused') {
      await settle();
      await page.keyboard.press('Escape');
    } else if (state.phase === 'typing') {
      counted = false;
      const want = line.charAt(state.cursor);
      const chance = weak?.key === want ? weak.accuracy : accuracy;
      const here = `${log.lines}:${state.cursor}`;
      if (spoiled === here || rng.next() < chance) {
        await press(want);
        continue;
      }
      spoiled = here;
      log.misses++;
      const next = line.charAt(state.cursor + 1);
      await press(rng.pick(HOME.filter((k) => k !== want && k !== next)));
      for (let i = 1; i <= lag && state.cursor + i < line.length; i++) {
        await press(line.charAt(state.cursor + i));
      }
      await note(page, log.said);
    } else {
      // The last line is in and the sky is closing.
      await sleep(100);
    }
  }

  if ((await read(page)).screen === 'results') {
    const headline = page.locator('.results-head h1');
    await headline.waitFor();
    log.headline = await headline.innerText();
    // A card may sit over the results. A player reads it and puts it away, so this does too.
    const card = page.locator('.results-card');
    if (await card.isVisible()) {
      log.said.push((await card.innerText()).replace(/\s+/g, ' ').trim());
      await settle();
      // The one card that offers somewhere to go is turned down, to stay on the results.
      if (await card.getByRole('button', { name: 'Not now' }).isVisible()) {
        await choose(page, /^Not now$/);
      } else await page.keyboard.press('Space');
      await card.waitFor({ state: 'detached' });
    }
    const runs = (await savedProfile<{ runs: RunLog[] }>(page)).runs;
    const last = runs.at(-1);
    if (last) {
      const { level, mode, outcome, clean, dust, weave } = last;
      log.run = { level, mode, outcome, clean: Math.round(clean * 1000) / 1000, dust, weave };
    }
  }
  log.seconds = Math.round((Date.now() - began) / 100) / 10;
  return log;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      url: { type: 'string', default: 'http://127.0.0.1:4317' },
      out: { type: 'string' },
      crossings: { type: 'string', default: '1' },
      accuracy: { type: 'string', default: '0.95' },
      delay: { type: 'string', default: '0' },
      lag: { type: 'string', default: '0' },
      weak: { type: 'string' },
      charm: { type: 'string', default: '0' },
      'stop-after': { type: 'string' },
      seed: { type: 'string', default: '1' },
      viewport: { type: 'string', default: '1280x720' },
      shots: { type: 'boolean', default: false },
      animate: { type: 'boolean', default: false },
      webgpu: { type: 'boolean', default: false },
      'new-sitting': { type: 'boolean', default: false },
    },
  });
  const [width = 1280, height = 720] = values.viewport.split('x').map(Number);
  const [weakKey, weakAccuracy] = (values.weak ?? '').split(':');
  if (values.out) mkdirSync(values.out, { recursive: true });
  const shots = values.shots ? values.out : undefined;

  const browser = await chromium.launch({ args: values.webgpu ? WEBGPU_ARGS : [] });
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = watchErrors(page);
  const lines: string[] = [];
  const say = (entry: object) => {
    lines.push(JSON.stringify(entry));
    console.log(lines.at(-1));
  };
  const shot = async (name: string) => {
    if (shots) await page.screenshot({ path: `${shots}/${name}.png` });
  };
  let failed: unknown;
  try {
    // Screenshots need the picture to move on; without them it is held almost still.
    await open(page, values.url, !(values.animate || values.shots));
    say({ backend: await backend(page), viewport: values.viewport });
    await shot('title');
    await onboard(page);
    for (let n = 1; n <= Number(values.crossings); n++) {
      if (n > 1) {
        if (values['new-sitting']) await newSitting(page);
        await setOut(page);
      }
      await shot(`c${n}-start`);
      const before = errors.length;
      const log = await playCrossing(page, {
        accuracy: Number(values.accuracy),
        delay: Number(values.delay),
        lag: Number(values.lag),
        ...(weakKey ? { weak: { key: weakKey, accuracy: Number(weakAccuracy ?? 0.5) } } : {}),
        charm: /^\d+$/.test(values.charm) ? Number(values.charm) : values.charm,
        ...(values['stop-after'] ? { stopAfter: Number(values['stop-after']) } : {}),
        seed: Number(values.seed) + n,
        onLine: async (woven) => {
          if (woven === 2) await shot(`c${n}-pull`);
        },
      });
      // The numbers on the results screen count up for a moment.
      if (shots && log.run) await sleep(1500);
      await shot(log.run ? `c${n}-results` : `c${n}-stopped`);
      say({ crossing: n, ...log, errors: errors.slice(before) });
      if (!log.run) break;
    }
  } catch (error) {
    failed = error;
    await shot('failure');
  }
  say({ errors });
  if (values.out) writeFileSync(`${values.out}/log.jsonl`, `${lines.join('\n')}\n`);
  await browser.close();
  if (failed) throw failed;
  if (errors.length) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
