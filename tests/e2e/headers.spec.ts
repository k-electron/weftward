/** The built game, served with render.yaml's headers, on both of the canvas's backends. */
import { chromium } from '@playwright/test';
import { backend, choose, open, playCrossing, setOut, WEBGPU_ARGS, watchErrors } from './driver.ts';
import { expect, test } from './fixtures.ts';
import { plant, playedSave } from './seed.ts';

for (const want of ['webgl', 'webgpu']) {
  test(`draws on ${want} under the live content security policy`, async ({ baseURL }) => {
    const url = baseURL as string;
    const browser = await chromium.launch({ args: want === 'webgpu' ? WEBGPU_ARGS : [] });
    const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
    const errors = watchErrors(page);
    const blocked: string[] = [];
    await page.exposeFunction('cspViolation', (what: string) => blocked.push(what));
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) =>
        (window as unknown as { cspViolation(what: string): void }).cspViolation(
          `${e.violatedDirective} ${e.blockedURI}`,
        ),
      );
    });

    const response = await page.goto(url);
    expect(response?.headers()['content-security-policy']).toContain("default-src 'self'");
    await plant(
      page,
      url,
      playedSave((r) => r.level >= 4),
    );
    await open(page, url);
    await choose(page, /^Continue$/);
    await setOut(page);
    await playCrossing(page, { stopAfter: 1 });
    expect(await backend(page)).toBe(want);

    // A drawn scene is far bigger as a picture than a blank canvas.
    await page.locator('#app').evaluate((el) => (el.style.visibility = 'hidden'));
    const picture = await page.screenshot({ path: test.info().outputPath(`${want}.png`) });
    expect(picture.length).toBeGreaterThan(60_000);
    expect(blocked).toEqual([]);
    expect(errors).toEqual([]);
    await browser.close();
  });
}
