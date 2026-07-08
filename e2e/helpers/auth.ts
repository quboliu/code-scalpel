import type { Page } from '@playwright/test';

export async function login(
    page: Page,
    email = 'admin@codescalpel.local',
    password = 'Admin123456!',
) {
    await page.goto('/login');
    await page.locator('input[name="email"], input#email, input[type="email"]').first().fill(email);
    await page.locator('input[name="password"], input#password, input[type="password"]').first().fill(password);
    await page.locator('form button[type="submit"]').click();
    await page.waitForURL('**/codesets');
}
