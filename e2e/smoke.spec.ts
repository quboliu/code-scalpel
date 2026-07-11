import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers/auth';

const mainNav = (page: Page) => page.locator('nav[aria-label="Main"]');

function urlMatcher(pathname: string) {
    const escaped = pathname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`${escaped}(?:$|[/?#])`);
}

test.describe('首页加载', () => {
    test('访问首页后能看到产品标题和入口 CTA', async ({ page }) => {
        // 测试意图：确认公开首页可加载，品牌标题、页面 title 和进入应用的核心入口存在。
        await page.goto('/');

        await expect(page).toHaveTitle(/Code Scalpel/);
        await expect(page.getByText('Code Scalpel').first()).toBeVisible();
        await expect(page.locator('a[href="/login?redirect=/codesets"], a[href="/codesets"]').first()).toBeVisible();
    });
});

test.describe('登录流程', () => {
    test('使用默认管理员账号登录后进入 Codesets 工作区', async ({ page }) => {
        // 测试意图：覆盖真实登录表单填写、提交，以及登录成功后的 dashboard 跳转。
        await login(page);

        await expect(page).toHaveURL(/\/codesets(?:$|[?#])/);
        await expect(mainNav(page)).toBeVisible();
    });
});

test.describe('Codeset 列表页', () => {
    test('登录后访问 Codesets 列表并看到列表页核心区域', async ({ page }) => {
        // 测试意图：确认鉴权后的 Codesets 列表页能渲染标题、创建入口，并且没有进入错误态。
        await login(page);
        await page.goto('/codesets');

        await expect(page.getByRole('heading', { name: /Code|代码|Codesets/i }).first()).toBeVisible();
        await expect(page.getByTestId('new-codeset-button')).toBeVisible();
        await expect(page.locator('body')).not.toContainText(/Failed to load projects|加载 Codeset 失败/);
    });
});

test.describe('创建 Codeset', () => {
    test('从列表页打开新建弹窗并填写基础表单', async ({ page }) => {
        // 测试意图：覆盖创建入口、弹窗加载和关键字段填写；冒烟测试不提交，避免污染后端数据。
        await login(page);
        await page.goto('/codesets');
        await page.getByTestId('new-codeset-button').click();

        const dialog = page.getByTestId('new-codeset-dialog');
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole('heading', { name: /Create a New Analysis Project|创建新的分析项目/ })).toBeVisible();

        const projectName = `e2e-smoke-${Date.now()}`;
        await dialog.getByLabel(/Project Name|项目名称/).fill(projectName);
        await dialog.getByLabel(/Description|描述/).fill('Playwright e2e smoke test draft.');

        await expect(dialog.getByLabel(/Project Name|项目名称/)).toHaveValue(projectName);
        await expect(dialog.getByRole('button', { name: /Create Project|创建项目/ })).toBeVisible();
    });

    test('直达 /codesets/new 重定向到列表页并自动打开新建弹窗', async ({ page }) => {
        // 测试意图：钉住路由兼容——旧直达 URL 与 Cody 导航动作（to: /codesets/new）仍以弹窗形式工作。
        await login(page);
        await page.goto('/codesets/new');

        await expect(page).toHaveURL(/\/codesets(?:$|[?#])/);
        await expect(page.getByTestId('new-codeset-dialog')).toBeVisible();
    });
});

test.describe('导航', () => {
    test('点击 dashboard 主导航链接后 URL 能正确切换', async ({ page }) => {
        // 测试意图：当前 dashboard 使用顶部主导航；这里覆盖用户可见的核心导航链路切换。
        await login(page);

        const navItems = [
            '/codesets',
            '/doc-collections',
            '/diagram-sets',
            '/tack',
            '/tasks',
            '/market',
            '/studio',
        ];

        for (const href of navItems) {
            await mainNav(page).locator(`a[href="${href}"]`).click();
            await expect(page).toHaveURL(urlMatcher(href));
            await expect(mainNav(page)).toBeVisible();
        }
    });
});
