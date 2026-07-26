/* P18 /module-disabled 端到端契约（F-GLOBAL-1 T2-B）。
   本 spec 只定义测试，不启动/停止/杀死任何进程或服务；两条用例可分别 grep：
     禁用态（外部以 NEXT_PUBLIC_DISABLED_MODULES=market 在隔离 :3108 启动）：
       E2E_BASE_URL=http://localhost:3108 npx playwright test e2e/module-disabled.spec.ts --grep @module-disabled
     启用态（模块正常启用的隔离 :3109）：
       E2E_BASE_URL=http://localhost:3109 npx playwright test e2e/module-disabled.spec.ts --grep @module-enabled
   tag 为纯 ASCII：@module-disabled / @module-enabled。 */

import { test, expect } from '@playwright/test'
import { login } from './helpers/auth'

test.setTimeout(60_000)

test('@module-disabled 禁用态：地址栏保持 /market，展示通知与安全链接', async ({ page }) => {
  await login(page)

  // middleware 是 rewrite 而非 redirect：地址栏必须保持 /market
  await page.goto('/market')
  expect(new URL(page.url()).pathname).toBe('/market')

  // 禁用通知可见，且整页 h1 唯一
  await expect(page.getByTestId('module-disabled-notice')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)

  // 原请求路径展示归一后的 /market；「重试访问」指向安全 from
  await expect(page.getByTestId('module-disabled-from')).toContainText('/market')
  await expect(page.locator('a[href="/market"]').first()).toBeVisible()
  // 主 CTA → /codesets；次链接 → /
  await expect(page.locator('a[href="/codesets"]').first()).toBeVisible()
  await expect(page.locator('a[href="/"]').first()).toBeVisible()

  // 安全契约：四族恶意 from（外站 https、协议相对 //、反斜杠 /\、伪协议 javascript:）
  // 逐个验证：显示与重试目标都归一回退 /codesets，且攻击者原文不出现在通知 DOM。
  // 不能只断言 href 不含 "attacker" —— javascript: 一族并不含该词。
  const maliciousFromValues = [
    'https://attacker.example/pwned',
    '//attacker.example',
    '/\\attacker.example',
    'javascript:alert(document.domain)',
  ]
  for (const from of maliciousFromValues) {
    await page.goto(`/module-disabled?module=market&from=${encodeURIComponent(from)}`)
    await expect(page.getByTestId('module-disabled-notice')).toBeVisible()
    await expect(page.getByTestId('module-disabled-from')).toContainText('/codesets')
    // 主 CTA 与重试链接都必须收敛到安全落点，不能只验证展示文本。
    await expect(page.getByTestId('module-disabled-notice').locator('a[href="/codesets"]')).toHaveCount(2)
    await expect(page.getByTestId('module-disabled-notice')).not.toContainText(from)
    await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0)
  }
})

test('@module-enabled 启用态：/market 渲染真实 Market 页面，无禁用通知', async ({ page }) => {
  await login(page)
  await page.goto('/market')
  expect(new URL(page.url()).pathname).toBe('/market')

  // 不出现禁用通知；真实 Market 页的 hero 大搜索框可见
  await expect(page.getByTestId('module-disabled-notice')).toHaveCount(0)
  await expect(page.getByRole('searchbox')).toBeVisible()
})
