import type { Page } from '@playwright/test';

export async function login(
    page: Page,
    email = process.env.ST_EMAIL || 'admin@codescalpel.local',
    password = process.env.ST_PASSWORD || 'Admin123456!',
) {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.locator('input[autocomplete="username"], input[type="email"]').first().fill(email);
    await page.locator('input[name="password"], input#password, input[type="password"]').first().fill(password);
    await page.locator('form button[type="submit"]').click();
    await page.waitForURL('**/codesets');
}
