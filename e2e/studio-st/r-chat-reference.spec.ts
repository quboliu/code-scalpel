/* R 组 · 上下文引用（add to chat / 选区引用）真实 UI 端到端：
   源码视图选中文本 → 浮动「加入对话」pill / ⌘L → AI 面板引用 chip（带行号）→
   发送后引用内容折进 doc-creation goal。矩阵见 COVERAGE.md R 组。 */

import { test, expect, type Page } from '@playwright/test'
import { login as uiLogin } from '../helpers/auth'
import { login as apiLogin, createDraft, deleteNode, setDocumentMarkdown } from './lib/driver'

test.setTimeout(120_000)

let token: string
test.beforeAll(async () => {
  token = await apiLogin()
})

async function openDoc(page: Page, nodeId: string) {
  await page.goto(`/studio?doc=${nodeId}`)
  await expect(page.locator('[data-testid="studio-shell"]')).toBeVisible()
  await expect(page.locator(`[data-testid="studio-tree-node"][data-node-id="${nodeId}"]`)).toHaveAttribute('data-selected', 'true')
}

const MD_FIX = `# 选区引用测试\n第一行说明文本。\n这是第二行目标句子用于选区引用。\n最后一行收尾。\n`
const TARGET_LINE = '这是第二行目标句子用于选区引用'

/** 源码视图里选中含目标文本的整行（CM6：行内点击 → Home → Shift+End）。 */
async function selectSourceLine(page: Page, text: string) {
  const line = page.locator('.cm-line', { hasText: text }).first()
  await expect(line).toBeVisible()
  await line.click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End')
}

test('R-SEL-1 源码选区 → 浮动 pill → 行号引用 chip → 发送 goal 含选中文本', async ({ page }) => {
  const node = await createDraft(token, 'document', { name: 'st-rsel-1' })
  try {
    await setDocumentMarkdown(token, node.ref_id!, MD_FIX)
    await uiLogin(page)
    await openDoc(page, node.id)

    // 源码视图（markdown 默认模式即 source）选中第 3 行 → pill 浮现。
    await selectSourceLine(page, TARGET_LINE)
    const pill = page.getByTestId('studio-add-selection')
    await expect(pill).toBeVisible()
    await pill.click()

    // 引用 chip：名字 = 文件名 · 行号（源码第 3 行）。
    const chip = page.getByTestId('studio-reference-chip')
    await expect(chip).toHaveCount(1)
    await expect(chip).toContainText('st-rsel-1 · L3')

    // 发送：引用必须折进 doc-creation 的 goal（plan 创建请求）。
    let sentGoal: string | null = null
    page.on('request', (req) => {
      if (req.url().includes('/doc-creation/plans') && req.method() === 'POST') {
        const goal = req.postDataJSON()?.goal
        if (typeof goal === 'string') sentGoal = goal
      }
    })
    const composer = page.locator('textarea[placeholder*="Describe the edit"]')
    await composer.fill('按引用处理')
    await page.locator('button[title="Send"]').click()

    await expect.poll(() => sentGoal, { timeout: 30_000 }).not.toBeNull()
    expect(sentGoal!, 'goal 必须携带选中的源码文本').toContain(TARGET_LINE)
    expect(sentGoal!, 'goal 必须携带引用头（文件 · 行号）').toContain('st-rsel-1 · L3')
  } finally {
    await deleteNode(token, node.id)
  }
})

test('R-SEL-2 ⌘L：有选区加选区引用；选区折叠后加整文件引用（原行为回归钉）', async ({ page }) => {
  const node = await createDraft(token, 'document', { name: 'st-rsel-2' })
  try {
    await setDocumentMarkdown(token, node.ref_id!, MD_FIX)
    await uiLogin(page)
    await openDoc(page, node.id)

    // 有活动选区：Ctrl+L 加的是选区引用（带行号）。
    await selectSourceLine(page, TARGET_LINE)
    await page.keyboard.press('Control+l')
    const chips = page.getByTestId('studio-reference-chip')
    await expect(chips).toHaveCount(1)
    await expect(chips.first()).toContainText('st-rsel-2 · L3')

    // 选区折叠（编辑器内单击；点选区下方的行，pill 浮在选区上方不会挡道）：
    // Ctrl+L 回落到整文件引用（名字无行号后缀）。
    await page.locator('.cm-line', { hasText: '最后一行收尾' }).first().click()
    await page.keyboard.press('Control+l')
    await expect(chips).toHaveCount(2)
    await expect(chips.nth(1)).toContainText('st-rsel-2')
    await expect(chips.nth(1)).not.toContainText('· L')
  } finally {
    await deleteNode(token, node.id)
  }
})
