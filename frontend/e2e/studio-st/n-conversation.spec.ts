/* N 组 · 会话持久化与恢复（方案 C：会话一等实体 + 文件锚定）。
   N-1 打 API 读端点（回归钉子）；N-2/3/4 走真实 UI：一次 LLM 生成后串联验证
   「切走切回恢复 → 新会话 → 历史切回 → 刷新恢复」，控制真实 LLM 成本。
   安全边界：D-1/D-6 由 d-pipeline.spec.ts 钉住，本组不得使其退化。 */

import { test, expect, type Page } from '@playwright/test'
import { login as uiLogin } from '../helpers/auth'
import { login as apiLogin, createDraft, deleteNode, setDiagramSource, runDrawTask, API } from './lib/driver'

test.setTimeout(420_000)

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
const MM_FIX = `flowchart TD\n    A[接收请求] --> B[业务处理]\n    B --> C[返回结果]\n`

test('N-1 API 读端点：两轮同会话后 list 含会话、replay 消息完整', async () => {
  const node = await createDraft(token, 'diagram', { name: 'st-n1', engine: 'mermaid' })
  const convId = crypto.randomUUID()
  try {
    const r1 = await runDrawTask(token, {
      engine: 'mermaid',
      message: '画一个两步流程图：提交 → 完成',
      conversation_id: convId,
      diagram_set_id: node.ref_id!,
    })
    expect(r1.finalSource, '第一轮必须产出 source.final').not.toBe('')
    const r2 = await runDrawTask(token, {
      engine: 'mermaid',
      message: '在提交和完成之间加一个审核节点',
      source: r1.finalSource,
      conversation_id: convId,
      diagram_set_id: node.ref_id!,
    })
    expect(r2.finalSource, '第二轮必须产出 source.final').not.toBe('')

    // list：按 diagram_set_id 过滤能找到该会话
    const listRes = await fetch(`${API}/draw-agent/conversations?diagram_set_id=${node.ref_id}&limit=20`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    expect(listRes.status).toBe(200)
    const list = (await listRes.json()) as { conversations: { id: string; title: string }[] }
    const head = list.conversations.find((c) => c.id === convId)
    expect(head, 'list 端点必须包含刚才的会话').toBeTruthy()
    expect(head!.title, '标题应回填自首条用户消息').not.toBe('')

    // replay：消息树完整回放，首条 role=user，content 是块数组
    const getRes = await fetch(`${API}/draw-agent/conversations/${convId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    expect(getRes.status).toBe(200)
    const replay = (await getRes.json()) as { messages: { role: string; content: unknown }[] }
    expect(replay.messages.length, '两轮至少 4 条消息（user/assistant + tool 轨迹）').toBeGreaterThanOrEqual(4)
    expect(replay.messages[0].role).toBe('user')
    expect(Array.isArray(replay.messages[0].content), 'content 必须是 ContentBlock 数组').toBe(true)
  } finally {
    await deleteNode(token, node.id)
  }
})

test('N-2/3/4 UI 串联：切走切回恢复 → 新会话 → 历史切回 → 刷新恢复', async ({ page }) => {
  const nodeA = await createDraft(token, 'diagram', { name: 'st-n2-a', engine: 'mermaid' })
  const nodeB = await createDraft(token, 'diagram', { name: 'st-n2-b', engine: 'mermaid' })
  const instruction = '把 业务处理 节点改名为 订单处理'
  try {
    await setDiagramSource(token, nodeA.ref_id!, MM_FIX)
    await setDiagramSource(token, nodeB.ref_id!, MM_FIX)
    await uiLogin(page)
    await openDoc(page, nodeA.id)

    // 一轮真实生成（唯一的 LLM 等待点）
    await page.locator(composerSel).fill(instruction)
    await page.locator('button[title="Send"]').click()
    await expect(page.getByText(instruction).first()).toBeVisible()
    await expect(page.locator('[data-testid="canvas-updated-ok"]').first()).toBeVisible({ timeout: 240_000 })

    // N-2：切到 B（历史清空）再切回 A（历史恢复，含用户原话与绿标）
    await openDoc(page, nodeB.id)
    await expect(page.getByText(instruction)).toHaveCount(0)
    await openDoc(page, nodeA.id)
    await expect(page.getByText(instruction).first()).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('[data-testid="canvas-updated-ok"]').first()).toBeVisible()

    // N-3：新会话 → 聊天清空；历史面板可见旧会话并切回
    await page.locator('[data-testid="conv-history-btn"]').click()
    await expect(page.locator('[data-testid="conv-history-panel"]')).toBeVisible()
    await page.locator('[data-testid="conv-new-btn"]').click()
    await expect(page.getByText(instruction)).toHaveCount(0)
    await page.locator('[data-testid="conv-history-btn"]').click()
    const item = page.locator('[data-testid="conv-history-item"]').first()
    await expect(item).toBeVisible()
    await item.locator('button').first().click()
    await expect(page.getByText(instruction).first()).toBeVisible({ timeout: 30_000 })

    // N-4：刷新页面 → 历史自动恢复（服务端真源）
    await page.reload()
    await expect(page.locator('[data-testid="studio-shell"]')).toBeVisible()
    await expect(page.getByText(instruction).first()).toBeVisible({ timeout: 30_000 })
  } finally {
    await deleteNode(token, nodeA.id)
    await deleteNode(token, nodeB.id)
  }
})
