/** Every spec gets a list of the page's errors, and fails if there are any at the end. */
import { test as base, expect } from '@playwright/test';
import { watchErrors } from './driver.ts';

export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors = watchErrors(page);
      await use(errors);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
