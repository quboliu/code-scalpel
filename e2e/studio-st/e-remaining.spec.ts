/* E 批 · 矩阵剩余边界用例：模糊意图 / 巨图诚实协议 / 大文档保持率 /
   修语法快捷动作 / 多标注一次提交。用例 ID 对应 COVERAGE.md。 */

import { test, expect } from '@playwright/test'
import { login, runDrawTask, createDraft, deleteNode, runDocTask, setDocumentMarkdown, setDiagramSource } from './lib/driver'
import { validateDrawio, validateMermaid } from './lib/validators'

test.setTimeout(420_000)

let token: string
test.beforeAll(async () => {
  token = await login()
})

test('A-ALL-1 模糊意图「画个图」：合法最小图或礼貌澄清，绝不报错', async ({ page }) => {
  const r = await runDrawTask(token, { engine: 'mermaid', message: '画个图' })
  expect(r.errors, r.errors.join(' | ')).toHaveLength(0)
  if (r.finalSource) {
    expect(await validateMermaid(page, r.finalSource)).toBeNull()
  } else {
    expect(r.chatText.length, '无产出时必须有澄清性回复').toBeGreaterThan(10)
  }
})

test('A-IO-4 drawio 巨图（60 节点组织架构）：产出必须完整合法，绝不半截 XML', async () => {
  const r = await runDrawTask(token, {
    engine: 'drawio',
    message: '画一张 60 个节点的集团组织架构图：集团总部下辖 6 个事业部，每个事业部 3 个部门，每个部门 2-3 个小组，全部画出来并连线',
  })
  // 诚实协议：要么完整合法产出，要么如实建议拆分——唯一禁止的是坏产物
  if (r.finalSource) {
    expect(validateDrawio(r.finalSource), '巨图产出必须完整合法').toBeNull()
    expect((r.finalSource.match(/<mxCell/g) || []).length).toBeGreaterThanOrEqual(20)
  } else {
    expect(r.chatText, '未产出时必须如实说明并建议拆分').toMatch(/拆分|分批|多张|规模/)
  }
})

test('C-MD-2 大文档整篇润色：标题结构 100% 保持、长度不塌缩', async () => {
  const node = await createDraft(token, 'document', { name: 'st-c-md-2' })
  try {
    const sections = Array.from({ length: 24 }, (_, i) =>
      `## ${i + 1}、模块${String.fromCharCode(65 + (i % 26))}的设计要点\n\n` +
      `本节描述该模块的职责边界、依赖关系与部署形态。当前实现存在一些表述冗余的地方，语言可以更精炼。\n\n` +
      `- 要点一：接口先行，契约冻结后再实现\n- 要点二：观测埋点与错误分级\n`,
    )
    const bigDoc = `# 平台架构设计说明\n\n${sections.join('\n')}`
    await setDocumentMarkdown(token, node.ref_id!, bigDoc)
    const { previewMarkdown } = await runDocTask(token, {
      targetDocumentId: node.ref_id!,
      goal: '整篇润色语言，使表述更精炼专业；不得增删章节，不得改动任何标题文字',
    })
    const origHeadings = bigDoc.match(/^#{1,2} .+$/gm) || []
    for (const h of origHeadings) {
      expect(previewMarkdown, `标题必须逐字保留: ${h}`).toContain(h)
    }
    expect(previewMarkdown.length, '长度不得塌缩（>70%）').toBeGreaterThan(bigDoc.length * 0.7)
  } finally {
    await deleteNode(token, node.id)
  }
})

const BROKEN_MM = `flowchart TD
    A[开始 --> B{检查}
    B -->|通过| C[执行]
    B -->|失败| D[告警
    C --> E[结束]
`

test('C-QA-1 修语法：坏 mermaid 修复后 parse 通过且节点全保留', async ({ page }) => {
  const node = await createDraft(token, 'diagram', { name: 'st-c-qa-1', engine: 'mermaid' })
  try {
    await setDiagramSource(token, node.ref_id!, BROKEN_MM)
    const r = await runDrawTask(token, {
      engine: 'mermaid',
      message: '修语法',
      source: BROKEN_MM,
      diagram_set_id: node.ref_id!,
    })
    expect(r.errors, r.errors.join(' | ')).toHaveLength(0)
    expect(r.finalSource, '修语法必须产出修复后的源码').not.toBe('')
    expect(await validateMermaid(page, r.finalSource)).toBeNull()
    for (const kept of ['开始', '检查', '执行', '告警', '结束']) {
      expect(r.finalSource, `节点「${kept}」必须保留`).toContain(kept)
    }
  } finally {
    await deleteNode(token, node.id)
  }
})

const MULTI_IO = `<mxfile host="app.diagrams.net">
  <diagram id="d1" name="Page-1">
    <mxGraphModel dx="1000" dy="700" grid="1" gridSize="10" page="1" pageWidth="1200" pageHeight="800">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="n1" parent="1" vertex="1" value="接入层" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;">
          <mxGeometry x="40" y="40" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="n2" parent="1" vertex="1" value="服务层" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;">
          <mxGeometry x="40" y="174" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="n3" parent="1" vertex="1" value="数据层" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;">
          <mxGeometry x="40" y="308" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="e1" parent="1" edge="1" source="n1" target="n2" style="edgeStyle=orthogonalEdgeStyle;html=1;endArrow=block;">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
        <mxCell id="e2" parent="1" edge="1" source="n2" target="n3" style="edgeStyle=orthogonalEdgeStyle;html=1;endArrow=block;">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`

test('B-N-1 多标注一次提交：三个 cell 各按其评论修改，边不动', async () => {
  const node = await createDraft(token, 'diagram', { name: 'st-b-n-1', engine: 'drawio' })
  try {
    await setDiagramSource(token, node.ref_id!, MULTI_IO)
    const r = await runDrawTask(token, {
      engine: 'drawio',
      message: '按我标注的三条评论分别修改这三个节点的颜色',
      source: MULTI_IO,
      diagram_set_id: node.ref_id!,
      annotations: [
        { kind: 'marquee', region: { x: 0.02, y: 0.03, w: 0.14, h: 0.08 }, comment: '改成绿色', targets: [{ cell_id: 'n1', cell_kind: 'vertex', confidence: 1 }] },
        { kind: 'marquee', region: { x: 0.02, y: 0.2, w: 0.14, h: 0.08 }, comment: '改成橙色', targets: [{ cell_id: 'n2', cell_kind: 'vertex', confidence: 1 }] },
        { kind: 'marquee', region: { x: 0.02, y: 0.37, w: 0.14, h: 0.08 }, comment: '改成红色', targets: [{ cell_id: 'n3', cell_kind: 'vertex', confidence: 1 }] },
      ],
    })
    expect(r.errors, r.errors.join(' | ')).toHaveLength(0)
    expect(validateDrawio(r.finalSource)).toBeNull()
    const cell = (id: string) => new RegExp(`<mxCell[^>]*\\bid="${id}"[^>]*>`).exec(r.finalSource)?.[0] ?? ''
    // 三个目标 cell 都必须被改色（不再是原始蓝 #dae8fc）
    for (const id of ['n1', 'n2', 'n3']) {
      expect(cell(id), `${id} 应按评论改色`).not.toContain('fillColor=#dae8fc')
    }
    // 边逐字节不变
    for (const id of ['e1', 'e2']) {
      const orig = new RegExp(`<mxCell[^>]*\\bid="${id}"[^>]*>`).exec(MULTI_IO)?.[0] ?? ''
      expect(cell(id), `边 ${id} 不得被改动`).toBe(orig)
    }
  } finally {
    await deleteNode(token, node.id)
  }
})
