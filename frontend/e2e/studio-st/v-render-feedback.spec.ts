/* V 组 · 渲染反馈闭环（行动-反馈）：AI 面板对画布渲染态不再盲飞。
   钉住的真缺陷：excalidraw 画布 NaN 崩空白时 AI 坚称「图已经画上了」并让用户
   刷新页面——AI 只见源码不见渲染态。矩阵见 COVERAGE.md V 组。 */

import { test, expect, type Page } from '@playwright/test'
import { login as uiLogin } from '../helpers/auth'
import { login as apiLogin, createDraft, deleteNode, setDiagramSource } from './lib/driver'

test.setTimeout(240_000)

let token: string
test.beforeAll(async () => {
  token = await apiLogin()
})

async function openDoc(page: Page, nodeId: string) {
  await page.goto(`/studio?doc=${nodeId}`)
  await expect(page.locator('[data-testid="studio-shell"]')).toBeVisible()
  await expect(page.locator(`[data-testid="studio-tree-node"][data-node-id="${nodeId}"]`)).toHaveAttribute('data-selected', 'true')
}

const composerSel = 'textarea[placeholder*="Describe the edit"]'
const BROKEN_MM = `graph TD\n  A[开始 --> B{判断\n  C[[[[悬空`

test('V-1 坏语法画布 + 用户发问 → 请求注入渲染失败状态（确定性，无 LLM 等待）', async ({ page }) => {
  const node = await createDraft(token, 'diagram', { name: 'st-v1-status', engine: 'mermaid' })
  try {
    await setDiagramSource(token, node.ref_id!, BROKEN_MM)
    await uiLogin(page)
    await openDoc(page, node.id)

    let sentMessage: string | null = null
    page.on('request', (req) => {
      if (req.url().includes('/draw-agent/chat') && req.method() === 'POST') {
        sentMessage = req.postDataJSON()?.message ?? null
      }
    })

    await page.locator(composerSel).fill('图渲染正常吗？')
    await page.locator('button[title="Send"]').click()

    await expect.poll(() => sentMessage, { timeout: 20_000 }).not.toBeNull()
    expect(sentMessage!, '发问必须携带画布渲染状态').toContain('[Canvas render status]')
    expect(sentMessage!, '坏语法必须注入 FAILED 与引擎错误').toContain('FAILED')
  } finally {
    await deleteNode(token, node.id)
  }
})

test('V-2 真实生成合法图 → 绿标「已更新画布 · 渲染校验通过」（诚实宣称通过路径）', async ({ page }) => {
  const node = await createDraft(token, 'diagram', { name: 'st-v2-honest', engine: 'mermaid' })
  try {
    await uiLogin(page)
    await openDoc(page, node.id)

    await page.locator(composerSel).fill('画一个三步的用户登录流程图')
    await page.locator('button[title="Send"]').click()

    // 真实 LLM 生成；绿标必须带「渲染校验通过」，且不得出现失败标记
    await expect(page.getByTestId('canvas-updated-ok').last()).toBeVisible({ timeout: 180_000 })
    await expect(page.getByTestId('canvas-updated-ok').last()).toContainText(/渲染校验通过|render check passed/)
    await expect(page.getByTestId('canvas-updated-failed')).toHaveCount(0)
  } finally {
    await deleteNode(token, node.id)
  }
})
