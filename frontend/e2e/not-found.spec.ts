import { expect, test } from '@playwright/test';

const HYDRATION_PATTERN =
  /hydrat|did not match|Text content does not match|Minified React error #4(18|19|23)/i;

test('global 404 renders recovery UI without hydration mismatch', async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (error) => pageErrors.push(String(error)));

  const response = await page.goto('/no-such-page');
  expect(response?.status()).toBe(404);

  await expect(page.getByTestId('app-not-found')).toBeVisible();
  await expect(page.getByTestId('app-not-found-path')).toHaveText('/no-such-page');
  await expect(page.getByTestId('app-not-found-codesets')).toHaveAttribute('href', '/codesets');
  await expect(page.getByTestId('app-not-found-home')).toHaveAttribute('href', '/');

  // fail-closed: 任何 hydration 痕迹或未捕获异常都让用例失败
  const hydrationErrors = [...consoleErrors, ...pageErrors].filter((entry) =>
    HYDRATION_PATTERN.test(entry),
  );
  expect(hydrationErrors, `hydration mismatch detected:\n${hydrationErrors.join('\n')}`).toEqual([]);
  expect(pageErrors, `uncaught page errors:\n${pageErrors.join('\n')}`).toEqual([]);
});
