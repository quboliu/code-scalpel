/* D 组 · 管线边界钉子（UI 驱动，打真实前端 + 真实栈）。
   曾为已知缺陷（🐞）：D-1 跨文件流污染 / D-3 半成品持久化 / D-5 空源码渲染
   请求 / D-6 切文件 busy 锁死——修复后此文件必须常绿。 */

import { test, expect, type Page } from '@playwright/test'
import { login as uiLogin } from '../helpers/auth'
import { login as apiLogin, createDraft, deleteNode, setDiagramSource, getDocumentMarkdown, API } from './lib/driver'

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

const MM_A = `flowchart TD\n    A[甲文件原始节点] --> B[保持不变]\n`
const MM_B = `flowchart TD\n    X[乙文件原始节点] --> Y[不得被污染]\n`

test('D-1/D-6 切文件中断 in-flight 流：乙文件不被旧任务污染，面板即时解锁', async ({ page }) => {
  const a = await createDraft(token, 'diagram', { name: 'st-d1-a', engine: 'mermaid' })
  const b = await createDraft(token, 'diagram', { name: 'st-d1-b', engine: 'mermaid' })
  try {
    await setDiagramSource(token, a.ref_id!, MM_A)
    await setDiagramSource(token, b.ref_id!, MM_B)
    await uiLogin(page)
    await openDoc(page, a.id)

    // 在甲文件发起生成任务
    const composer = page.locator('textarea[placeholder*="Describe the edit"]')
    await composer.fill('把这张图扩充成十个节点的完整审批流程图，节点名都用中文')
    await page.locator('button[title="Send"]').click()

    // 任务在跑（busy 态）时立刻切到乙文件
    await page.waitForTimeout(1200)
    await page.locator(`[data-testid="studio-tree-node"][data-node-id="${b.id}"]`).click()
    await expect(page.locator(`[data-testid="studio-tree-node"][data-node-id="${b.id}"]`)).toHaveAttribute('data-selected', 'true')

    // D-6：切文件后面板必须解锁（composer 可用、无残留 busy 锁）
    await expect(composer).toBeEnabled({ timeout: 5_000 })

    // 给旧任务足够时间「假如没被中断」本会写完的窗口
    await page.waitForTimeout(20_000)

    // D-1：乙文件画布与库里内容都不得被旧任务的产物污染
    const canvasText = await page.locator('[data-testid="studio-shell"]').innerText()
    expect(canvasText).not.toContain('审批')
    const persistedB = await fetch(`${process.env.ST_API_URL || 'http://localhost:8080/api/v1'}/diagrams/${b.ref_id}`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => r.json() as any)
    expect(persistedB.source, '乙文件持久化内容必须保持原样').toBe(MM_B)
  } finally {
    await deleteNode(token, a.id)
    await deleteNode(token, b.id)
  }
})

test('D-3 中断的流不产生半成品持久化：甲文件库里内容保持合法原样', async ({ page }) => {
  const a = await createDraft(token, 'diagram', { name: 'st-d3-a', engine: 'mermaid' })
  const b = await createDraft(token, 'diagram', { name: 'st-d3-b', engine: 'mermaid' })
  try {
    await setDiagramSource(token, a.ref_id!, MM_A)
    await setDiagramSource(token, b.ref_id!, MM_B)
    await uiLogin(page)
    await openDoc(page, a.id)

    const composer = page.locator('textarea[placeholder*="Describe the edit"]')
    await composer.fill('重画为二十个节点的大型流程图')
    await page.locator('button[title="Send"]').click()
    // 在流大概率进行中的时刻切走（中断），旧实现会把 3s 定时器里的半截源码落库
    await page.waitForTimeout(2500)
    await page.locator(`[data-testid="studio-tree-node"][data-node-id="${b.id}"]`).click()
    await page.waitForTimeout(6_000)

    const persistedA = await fetch(`${process.env.ST_API_URL || 'http://localhost:8080/api/v1'}/diagrams/${a.ref_id}`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => r.json() as any)
    // 库内容要么是原始 fixture（流被中断未落库），要么是完整合法 mermaid（final 已落）
    // ——绝不允许是截断的半成品。
    const src: string = persistedA.source
    const looksTruncated = /-->\s*$|\[[^\]]*$/.test(src.trimEnd())
    expect(looksTruncated, `疑似半成品被持久化: ${src.slice(-120)}`).toBe(false)
  } finally {
    await deleteNode(token, a.id)
    await deleteNode(token, b.id)
  }
})

test('D-5 空 d2 文件预览不发渲染请求（显式空态，无 502 噪音）', async ({ page }) => {
  const node = await createDraft(token, 'diagram', { name: 'st-d5', engine: 'd2' })
  try {
    const renderCalls: string[] = []
    page.on('request', (req) => {
      if (req.url().includes('/render/')) renderCalls.push(`${req.method()} ${req.url()}`)
    })
    await uiLogin(page)
    await openDoc(page, node.id)
    // 新建 d2 默认空源码；切到 Preview 视图
    await page.getByRole('button', { name: /Preview|预览/ }).first().click()
    await expect(page.locator('[data-testid="render-preview-empty"]')).toBeVisible()
    await page.waitForTimeout(1500)
    expect(renderCalls, '空源码不得发起渲染请求').toHaveLength(0)
  } finally {
    await deleteNode(token, node.id)
  }
})

/* D-7 · 新建 excalidraw 内容污染（2026-07-12 用户报告）。
   链路：打开有内容的 A → 切到空文件 B（board 挂载竞态带着 A 场景 + 空内容
   外部更新被跳过）→ 用户画一笔 → 自动保存把 A 的场景写进 B。
   断言 DOM 无关：直接查 B 落库 source 不得含 A 的标记元素。 */
const D7_MARKER = 'D7-POLLUTION-MARKER'
const D7_SCENE = JSON.stringify({
  type: 'excalidraw',
  version: 2,
  source: 'studio',
  elements: [
    { id: 'd7t1', type: 'text', x: 60, y: 40, width: 300, height: 30, text: D7_MARKER, fontSize: 20 },
    { id: 'd7r1', type: 'rectangle', x: 60, y: 100, width: 200, height: 80 },
  ],
})

test('D-7 新建空 excalidraw 不得继承上一文件场景（用户操作后落库内容必须干净）', async ({ page }) => {
  const nodeA = await createDraft(token, 'diagram', { name: 'st-d7-src', engine: 'excalidraw' })
  const nodeB = await createDraft(token, 'diagram', { name: 'st-d7-new', engine: 'excalidraw' })
  try {
    await setDiagramSource(token, nodeA.ref_id!, D7_SCENE)
    await uiLogin(page)
    // 打开 A（画布装载其场景），再切到空文件 B
    await page.goto(`/studio?doc=${nodeA.id}`)
    await expect(page.locator('[data-testid="studio-shell"]')).toBeVisible()
    await page.waitForTimeout(2500)
    await page.locator(`[data-testid="studio-tree-node"][data-node-id="${nodeB.id}"]`).click()
    await expect(page.locator(`[data-testid="studio-tree-node"][data-node-id="${nodeB.id}"]`)).toHaveAttribute('data-selected', 'true')
    await page.waitForTimeout(1500)
    // 模拟用户在新画布上画一笔（触发 onChange → 自动保存链）
    const shell = (await page.locator('[data-testid="studio-shell"]').boundingBox())!
    const cx = shell.x + shell.width * 0.55
    const cy = shell.y + shell.height * 0.5
    await page.keyboard.press('r')
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    await page.mouse.move(cx + 120, cy + 80, { steps: 6 })
    await page.mouse.up()
    // 等自动保存窗口（800ms debounce + 网络）
    await page.waitForTimeout(3500)
    // 症状级断言：B 落库内容绝不含 A 的标记元素；A 自身完好
    const resB = await fetch(`${API}/diagrams/${nodeB.ref_id}`, { headers: { Authorization: `Bearer ${token}` } })
    const bSource = String(((await resB.json()) as { source?: string }).source ?? '')
    expect(bSource, 'B 的落库内容不得包含 A 的场景标记（新建文件内容污染）').not.toContain(D7_MARKER)
    const resA = await fetch(`${API}/diagrams/${nodeA.ref_id}`, { headers: { Authorization: `Bearer ${token}` } })
    const aSource = String(((await resA.json()) as { source?: string }).source ?? '')
    expect(aSource, 'A 自身内容保持完好').toContain(D7_MARKER)
  } finally {
    await deleteNode(token, nodeA.id)
    await deleteNode(token, nodeB.id)
  }
})
