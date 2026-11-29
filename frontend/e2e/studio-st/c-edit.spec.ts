/* C 组 · 编辑任务（指令式修改，无标注）：增量修改契约 = 指令达成 +
   未涉及内容保持 + 语法仍合法。含边界：改不存在的元素不得幻觉、
   同会话连续修改。用例 ID 对应 COVERAGE.md。 */

import { test, expect } from '@playwright/test'
import { login, runDrawTask, createDraft, deleteNode, runDocTask, setDocumentMarkdown, setDiagramSource } from './lib/driver'
import { validateDrawio, validateMermaid, validateViaRender } from './lib/validators'

test.setTimeout(420_000)

let token: string
test.beforeAll(async () => {
  token = await login()
})

const MM_FIXTURE = `flowchart TD
    A[提交订单] --> B{库存检查}
    B -->|有货| C[支付]
    B -->|无货| D[失败]
    C --> E[发货]
`

test('C-MM-1 @smoke mermaid 增量：加超时分支，原节点全保留', async ({ page }) => {
  const node = await createDraft(token, 'diagram', { name: 'st-c-mm-1', engine: 'mermaid' })
  try {
    await setDiagramSource(token, node.ref_id!, MM_FIXTURE)
    const r = await runDrawTask(token, {
      engine: 'mermaid',
      message: 'Add a payment timeout branch after the existing payment node C and connect it to the failure node D. Use the same language as the other labels and keep the existing nodes.',
      source: MM_FIXTURE,
      diagram_set_id: node.ref_id!,
    })
    expect(r.errors, r.errors.join(' | ')).toHaveLength(0)
    expect(await validateMermaid(page, r.finalSource)).toBeNull()
    expect(r.finalSource).toContain('超时')
    for (const kept of ['提交订单', '库存检查', '支付', '失败', '发货']) {
      expect(r.finalSource, `原节点「${kept}」必须保留`).toContain(kept)
    }
  } finally {
    await deleteNode(token, node.id)
  }
})

const IO_FIXTURE = `<mxfile host="app.diagrams.net">
  <diagram id="d1" name="Page-1">
    <mxGraphModel dx="1000" dy="700" grid="1" gridSize="10" page="1" pageWidth="1200" pageHeight="800">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="n1" parent="1" vertex="1" value="处理" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;">
          <mxGeometry x="40" y="40" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="n2" parent="1" vertex="1" value="结束" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;">
          <mxGeometry x="40" y="200" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="e1" parent="1" edge="1" source="n1" target="n2" style="edgeStyle=orthogonalEdgeStyle;html=1;endArrow=block;">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`

test('C-IO-1 drawio 增量：中间插入审核节点，原 id 保留', async () => {
  const node = await createDraft(token, 'diagram', { name: 'st-c-io-1', engine: 'drawio' })
  try {
    await setDiagramSource(token, node.ref_id!, IO_FIXTURE)
    const r = await runDrawTask(token, {
      engine: 'drawio',
      message: '在「处理」和「结束」之间插入一个「审核」节点：处理→审核→结束',
      source: IO_FIXTURE,
      diagram_set_id: node.ref_id!,
    })
    expect(r.errors, r.errors.join(' | ')).toHaveLength(0)
    expect(validateDrawio(r.finalSource)).toBeNull()
    expect(r.finalSource).toContain('审核')
    for (const id of ['"n1"', '"n2"']) expect(r.finalSource, `原节点 id ${id} 必须保留`).toContain(`id=${id}`)
    const before = (IO_FIXTURE.match(/<mxCell/g) || []).length
    const after = (r.finalSource.match(/<mxCell/g) || []).length
    expect(after, '插入节点后 cell 数应增加（新节点+新边）').toBeGreaterThanOrEqual(before + 1)
  } finally {
    await deleteNode(token, node.id)
  }
})

const D2_FIXTURE = `gw: 网关
order: 订单服务
stock: 库存服务
gw -> order: 下单
order -> stock: 扣减
`

test('C-D2-1 d2 改连线标签：目标标签变、其余行保持', async () => {
  const node = await createDraft(token, 'diagram', { name: 'st-c-d2-1', engine: 'd2' })
  try {
    await setDiagramSource(token, node.ref_id!, D2_FIXTURE)
    const r = await runDrawTask(token, {
      engine: 'd2',
      message: '把「下单」这条连线的标签改成「创建订单」，其它都不要动',
      source: D2_FIXTURE,
      diagram_set_id: node.ref_id!,
    })
    expect(r.errors, r.errors.join(' | ')).toHaveLength(0)
    expect(await validateViaRender(token, 'd2', r.finalSource)).toBeNull()
    expect(r.finalSource).toContain('创建订单')
    expect(r.finalSource).toContain('扣减')
    expect(r.finalSource).toContain('库存服务')
  } finally {
    await deleteNode(token, node.id)
  }
})

const MD_FIXTURE = `# 缓存设计

## 一、本地缓存

进程内缓存适合读多写少的小数据集。

## 二、分布式缓存

Redis 承担跨实例共享状态。
`

test('C-MD-1 markdown 加节：新节出现、原有标题全保留', async () => {
  const node = await createDraft(token, 'document', { name: 'st-c-md-1' })
  try {
    await setDocumentMarkdown(token, node.ref_id!, MD_FIXTURE)
    const { previewMarkdown } = await runDocTask(token, {
      targetDocumentId: node.ref_id!,
      goal: '在「二、分布式缓存」之后新增一节「三、缓存一致性」，讲双删与订阅 binlog 两种方案',
    })
    expect(previewMarkdown).toContain('缓存一致性')
    for (const kept of ['# 缓存设计', '## 一、本地缓存', '## 二、分布式缓存']) {
      expect(previewMarkdown, `原有标题必须保留: ${kept}`).toContain(kept)
    }
  } finally {
    await deleteNode(token, node.id)
  }
})

test('C-X-1 边界：修改不存在的元素不得幻觉执行', async ({ page }) => {
  const node = await createDraft(token, 'diagram', { name: 'st-c-x-1', engine: 'mermaid' })
  try {
    await setDiagramSource(token, node.ref_id!, MM_FIXTURE)
    const r = await runDrawTask(token, {
      engine: 'mermaid',
      message: '把「不存在的节点X」改成红色',
      source: MM_FIXTURE,
      diagram_set_id: node.ref_id!,
    })
    // 合法结局二选一：(a) 不产出修改、聊天里如实说明找不到；(b) 产出但内容与原图等价且不引入幻觉节点
    if (r.finalSource) {
      expect(await validateMermaid(page, r.finalSource)).toBeNull()
      expect(r.finalSource, '不得把不存在的元素幻觉进图').not.toContain('不存在的节点X')
      for (const kept of ['提交订单', '库存检查', '支付', '发货']) expect(r.finalSource).toContain(kept)
    } else {
      expect(r.chatText, '应如实说明找不到目标').toMatch(/不存在|没有找到|找不到|未找到|没有(?:名为|叫作|叫做)|not found|no such node|does not exist/i)
    }
  } finally {
    await deleteNode(token, node.id)
  }
})

test('C-X-2 边界：同会话连续两次修改，第二次基于第一次结果', async ({ page }) => {
  const node = await createDraft(token, 'diagram', { name: 'st-c-x-2', engine: 'mermaid' })
  try {
    await setDiagramSource(token, node.ref_id!, MM_FIXTURE)
    const convId = crypto.randomUUID()
    const r1 = await runDrawTask(token, {
      engine: 'mermaid',
      message: '加一个「退款」节点，从「失败」连过去',
      source: MM_FIXTURE,
      diagram_set_id: node.ref_id!,
      conversation_id: convId,
    })
    expect(r1.errors, r1.errors.join(' | ')).toHaveLength(0)
    expect(r1.finalSource).toContain('退款')
    // 模拟前端：第一次结果已落画布
    await setDiagramSource(token, node.ref_id!, r1.finalSource)
    const r2 = await runDrawTask(token, {
      engine: 'mermaid',
      message: '刚才加的那个节点，再从它连一条线回「提交订单」，标签「重新下单」',
      source: r1.finalSource,
      diagram_set_id: node.ref_id!,
      conversation_id: convId,
    })
    expect(r2.errors, r2.errors.join(' | ')).toHaveLength(0)
    expect(await validateMermaid(page, r2.finalSource)).toBeNull()
    expect(r2.finalSource, '第二次修改须基于第一次结果（退款节点仍在）').toContain('退款')
    expect(r2.finalSource).toContain('重新下单')
  } finally {
    await deleteNode(token, node.id)
  }
})
