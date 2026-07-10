/* F 批 · 标注层真实 UI 端到端：圈选 → 语义捕获 → 发送 → 上画布。
   覆盖 B-UI-1（捕获链全程）、B-IO-3+D-4（无 target 拒绝且保留标注）、
   D-2（先打字后标注不丢标注）、C-QA-2（转图表入口按文件类型收敛）。 */

import { test, expect, type Page } from '@playwright/test'
import { login as uiLogin } from '../helpers/auth'
import { login as apiLogin, createDraft, deleteNode, setDiagramSource, setDocumentMarkdown, API } from './lib/driver'

test.setTimeout(300_000)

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

async function marqueeOver(page: Page, box: { x: number; y: number; width: number; height: number }, pad = 12) {
  await page.getByRole('button', { name: 'Marquee' }).click()
  await page.mouse.move(box.x - pad, box.y - pad)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width + pad, box.y + box.height + pad, { steps: 8 })
  await page.mouse.up()
}

const MM_FIX = `flowchart TD\n    A[接收请求] --> B[业务处理]\n    B --> C[返回结果]\n`

test('B-UI-1 真实圈选端到端：mermaid 预览圈选节点 → 捕获 selected_text → 发送 → 画布改名', async ({ page }) => {
  const node = await createDraft(token, 'diagram', { name: 'st-bui-1', engine: 'mermaid' })
  try {
    await setDiagramSource(token, node.ref_id!, MM_FIX)
    await uiLogin(page)
    await openDoc(page, node.id)
    await page.getByRole('button', { name: /Preview|预览/ }).first().click()
    const target = page.locator('svg').getByText('业务处理').first()
    await expect(target).toBeVisible({ timeout: 15_000 })
    const box = (await target.boundingBox())!

    let sentAnnotations: any[] | null = null
    page.on('request', (req) => {
      if (req.url().includes('/draw-agent/chat') && req.method() === 'POST') {
        sentAnnotations = req.postDataJSON()?.annotations ?? null
      }
    })

    await marqueeOver(page, box)
    const note = page.locator('textarea[placeholder*="Add a note"]')
    await expect(note).toBeVisible()
    await note.fill('把这个节点改名为「订单处理」')
    await page.getByRole('button', { name: 'Send to AI' }).click()

    const composer = page.locator(composerSel)
    await composer.fill('按标注执行')
    await page.locator('button[title="Send"]').click()

    // 捕获链断言：请求里必须带上标注，且语义捕获到了被圈选的节点文本
    await expect.poll(() => sentAnnotations, { timeout: 15_000 }).not.toBeNull()
    expect(JSON.stringify(sentAnnotations), '标注捕获必须含选中节点文本').toContain('业务处理')

    // 结果断言：画布内容持久化后包含新名字（ai-final 落库）
    await expect
      .poll(
        async () => {
          const d = (await fetch(`${API}/diagrams/${node.ref_id}`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json())) as any
          return d.source as string
        },
        { timeout: 150_000, intervals: [3000] },
      )
      .toContain('订单处理')
  } finally {
    await deleteNode(token, node.id)
  }
})

const IO_FIX = `<mxfile host="app.diagrams.net">
  <diagram id="d1" name="Page-1">
    <mxGraphModel dx="1000" dy="700" grid="1" gridSize="10" page="1" pageWidth="1200" pageHeight="800">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="n1" parent="1" vertex="1" value="唯一节点" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;">
          <mxGeometry x="40" y="40" width="140" height="54" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`

test('B-IO-3/D-4 drawio 空白区域圈选：明确拒绝文案，且标注保留可重试', async ({ page }) => {
  const node = await createDraft(token, 'diagram', { name: 'st-bio-3', engine: 'drawio' })
  try {
    await setDiagramSource(token, node.ref_id!, IO_FIX)
    await uiLogin(page)
    await openDoc(page, node.id)
    // 等 drawio embed iframe 完成握手
    await page.waitForTimeout(8_000)

    const shell = (await page.locator('[data-testid="studio-shell"]').boundingBox())!
    // 画布右下角远离唯一节点的空白区域
    await marqueeOver(page, { x: shell.x + shell.width * 0.45, y: shell.y + shell.height * 0.6, width: 120, height: 80 }, 0)
    const note = page.locator('textarea[placeholder*="Add a note"]')
    await expect(note).toBeVisible()
    await note.fill('这块区域改一改')
    await page.getByRole('button', { name: 'Send to AI' }).click()

    const composer = page.locator(composerSel)
    await composer.fill('按标注执行')
    await page.locator('button[title="Send"]').click()

    // B-IO-3：不发请求，直接给出明确拒绝文案
    await expect(page.getByText('No node was captured', { exact: false })).toBeVisible({ timeout: 10_000 })
    // D-4：拒绝后标注必须保留（overlay 上仍有标记图形），用户可直接重试
    const marks = await page.locator('[data-testid="studio-shell"] svg rect, [data-testid="studio-shell"] svg path').count()
    expect(marks, '拒绝后标注不得被清空').toBeGreaterThan(0)
  } finally {
    await deleteNode(token, node.id)
  }
})

test('D-2 先打字后标注再发送：标注必须进请求（陈旧闭包钉子）', async ({ page }) => {
  const node = await createDraft(token, 'diagram', { name: 'st-d2', engine: 'mermaid' })
  try {
    await setDiagramSource(token, node.ref_id!, MM_FIX)
    await uiLogin(page)
    await openDoc(page, node.id)
    await page.getByRole('button', { name: /Preview|预览/ }).first().click()
    const target = page.locator('svg').getByText('返回结果').first()
    await expect(target).toBeVisible({ timeout: 15_000 })

    // 关键顺序：先在 composer 打字 —— 旧实现的陈旧闭包在此刻定格
    const composer = page.locator(composerSel)
    await composer.fill('把圈选的节点改成红色')

    // 再画标注
    const box = (await target.boundingBox())!
    await marqueeOver(page, box)
    const note = page.locator('textarea[placeholder*="Add a note"]')
    await expect(note).toBeVisible()
    await page.getByRole('button', { name: 'Send to AI' }).click()

    let sentAnnotations: any[] | null = null
    page.on('request', (req) => {
      if (req.url().includes('/draw-agent/chat') && req.method() === 'POST') {
        sentAnnotations = req.postDataJSON()?.annotations ?? null
      }
    })
    await page.locator('button[title="Send"]').click()
    await expect.poll(() => sentAnnotations, { timeout: 15_000 }).not.toBeNull()
    expect((sentAnnotations ?? []).length, '先打字后标注：标注不得丢失').toBeGreaterThan(0)
  } finally {
    await deleteNode(token, node.id)
  }
})

test('C-QA-2 转图表入口收敛：markdown 可见可用，图类文件不可见', async ({ page }) => {
  const doc = await createDraft(token, 'document', { name: 'st-cqa-2' })
  const dio = await createDraft(token, 'diagram', { name: 'st-cqa-2-dio', engine: 'drawio' })
  try {
    await setDocumentMarkdown(token, doc.ref_id!, '# 订单流程\n\n先创建订单，然后支付，最后发货。')
    await uiLogin(page)
    await openDoc(page, doc.id)
    await expect(page.getByRole('button', { name: /^(Diagram|转图表)$/ })).toBeVisible()

    await openDoc(page, dio.id)
    await expect(page.getByRole('button', { name: /^(Diagram|转图表)$/ })).toHaveCount(0)
  } finally {
    await deleteNode(token, doc.id)
    await deleteNode(token, dio.id)
  }
})
