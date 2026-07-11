/* Golden Path 回归钉子（task 202607110846）：全新账号走「注册 → 空态 → 新建
   codeset 弹窗 → 上传 ZIP → 自动分析 → 状态推进」。钉住的历史断点：
   ① 详情页无上传入口（前端上传链路整体缺失）；
   ② 详情端点 analysis_status 恒为 none（未聚合 job 元数据），分析完成后 UI 卡死在上传态。
   打真实栈（rust worker 对 mini-redis ~20s），不依赖 LLM。 */

import path from 'node:path'
import { test, expect } from '@playwright/test'

test.setTimeout(180_000)

const ZIP = path.join(__dirname, 'fixtures/mini-redis-0.3.0.zip')

test('新账号注册 → 建 codeset → 上传 ZIP → 分析完成解锁 Profile 入口', async ({ page }) => {
    const email = `st-gp-${Date.now()}@codescalpel.local`

    // 注册（自动登录跳 /codesets）
    await page.goto('/register')
    await page.locator('form input[placeholder="Username"]').fill('ST Golden Path')
    await page.locator('form input[type="email"]').fill(email)
    for (const pw of await page.locator('form input[type="password"]').all()) {
        await pw.fill('GoldenPath123!')
    }
    await page.locator('form button[type="submit"]').click()
    await expect(page).toHaveURL(/\/codesets/, { timeout: 20_000 })

    // 新建 codeset（弹窗）
    await page.getByTestId('new-codeset-button').click()
    const dialog = page.getByTestId('new-codeset-dialog')
    await expect(dialog).toBeVisible()
    await dialog.locator('input').first().fill(`st-gp-${Date.now()}`)
    await dialog.locator('select').selectOption('rust')
    await dialog.locator('button[type="submit"]').click()
    await expect(page).toHaveURL(/\/codesets\/[0-9a-f-]{36}/, { timeout: 20_000 })

    // 断点①钉子：上传引导卡必须存在
    const card = page.getByTestId('source-upload-card')
    await expect(card).toBeVisible()

    // 上传 ZIP → 自动触发分析 → 进度态
    await card.locator('input[type="file"]').setInputFiles(ZIP)
    await expect(page.getByText(/Analyzing source code|正在分析源码/)).toBeVisible({ timeout: 30_000 })

    // 断点②钉子：analysis_status 必须推进（analyzed 后 UI 切出上传/进度态，Profile 入口解锁）
    await expect(page.getByText(/Generate Profile|生成 Profile/)).toBeVisible({ timeout: 120_000 })
    await expect(page.getByTestId('source-upload-card')).toHaveCount(0)
})
