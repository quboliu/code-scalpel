/* B 组 · 批注修改任务：标注（几何 + 语义 target + 评论）驱动修改。
   核心契约：目标改了、非目标逐字不变；drawio 精确 cell 样式类改动必须走
   cell_patches 确定性直改。用例 ID 对应 COVERAGE.md。 */

import { test, expect } from '@playwright/test'
import {
  login,
  runDrawTask,
  createDraft,
  deleteNode,
  runDocTask,
  setDocumentMarkdown,
  setDiagramSource,
} from './lib/driver'
import { validateDrawio, validateExcalidraw, validateMermaid } from './lib/validators'

test.setTimeout(420_000)

let token: string
test.beforeAll(async () => {
  token = await login()
})

/* ---------- fixtures ---------- */

const DRAWIO_FIXTURE = `<mxfile host="app.diagrams.net">
  <diagram id="d1" name="Page-1">
    <mxGraphModel dx="1000" dy="700" grid="1" gridSize="10" page="1" pageWidth="1200" pageHeight="800">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="n1" parent="1" vertex="1" value="开始" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;">
          <mxGeometry x="40" y="40" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="n2" parent="1" vertex="1" value="处理" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;">
          <mxGeometry x="40" y="174" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="n3" parent="1" vertex="1" value="结束" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;">
          <mxGeometry x="40" y="308" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="e1" parent="1" edge="1" source="n1" target="n2" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
        <mxCell id="e2" parent="1" edge="1" source="n2" target="n3" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`

function cellTag(source: string, id: string): string {
  const m = new RegExp(`<mxCell[^>]*\\bid="${id}"[^>]*>`).exec(source)
  return m ? m[0] : ''
}

const MD_FIXTURE = `# 部署手册

## 准备工作

在开始之前需要准备好服务器与域名。这个流程被运维团队执行了很多年。

## 部署步骤

首先拉取镜像，然后启动容器，最后验证健康检查。

## 回滚

出现故障时使用上一个镜像标签重新部署。
`

/* ---------- B-IO：drawio 批注 ---------- */

test('B-IO-1 @smoke drawio 框选 cell 改颜色：必须走 cell_patches，非目标 cell 逐字节不变', async () => {
  const node = await createDraft(token, 'diagram', { name: 'st-b-io-1', engine: 'drawio' })
  try {
    await setDiagramSource(token, node.ref_id!, DRAWIO_FIXTURE)
    const r = await runDrawTask(token, {
      engine: 'drawio',
      message: 'Give the selected node a red fill and a dark red border.',
      source: DRAWIO_FIXTURE,
      diagram_set_id: node.ref_id!,
      annotations: [
        {
          kind: 'marquee',
          region: { x: 0.02, y: 0.2, w: 0.15, h: 0.1 },
          comment: 'Change the selected node to red.',
          targets: [{ cell_id: 'n2', cell_kind: 'vertex', confidence: 0.95 }],
        },
      ],
    })
    expect(r.errors, r.errors.join(' | ')).toHaveLength(0)
    expect(r.finalSource).not.toBe('')
    expect(validateDrawio(r.finalSource)).toBeNull()
    // 确定性直改契约：样式类精确 cell 修改必须走 cell_patches
    expect(JSON.stringify(r.toolResults) + JSON.stringify(r.toolCalls), '必须走 cell_patches 确定性直改').toContain('cell_patches')
    // 目标 cell 变红
    const n2 = cellTag(r.finalSource, 'n2')
    expect(n2, 'n2 应被改色').toMatch(/fillColor=#(f8cecc|ff[0-9a-f]{4}|e[0-9a-f]{5})/i)
    // 非目标 cell 逐字节不变
    for (const id of ['n1', 'n3', 'e1', 'e2']) {
      expect(cellTag(r.finalSource, id), `非目标 cell ${id} 必须逐字节不变`).toBe(cellTag(DRAWIO_FIXTURE, id))
    }
  } finally {
    await deleteNode(token, node.id)
  }
})

test('B-IO-2 drawio 批注改文字：value 换、geometry 与样式不动', async () => {
  const node = await createDraft(token, 'diagram', { name: 'st-b-io-2', engine: 'drawio' })
  try {
    await setDiagramSource(token, node.ref_id!, DRAWIO_FIXTURE)
    const r = await runDrawTask(token, {
      engine: 'drawio',
      message: '把我选中的节点文字改成「审批中」',
      source: DRAWIO_FIXTURE,
      diagram_set_id: node.ref_id!,
      annotations: [
        {
          kind: 'cursor',
          region: { x: 0.03, y: 0.21, w: 0.12, h: 0.07 },
          comment: '文字改成「审批中」',
          targets: [{ cell_id: 'n2', cell_kind: 'vertex', confidence: 1 }],
        },
      ],
    })
    expect(r.errors, r.errors.join(' | ')).toHaveLength(0)
    expect(validateDrawio(r.finalSource)).toBeNull()
    const n2 = cellTag(r.finalSource, 'n2')
    expect(n2).toContain('审批中')
    expect(n2, '样式不应被顺手改动').toContain('fillColor=#d5e8d4')
    expect(r.finalSource, '几何必须原样保留').toContain('<mxGeometry x="40" y="174" width="140" height="54" as="geometry"/>')
  } finally {
    await deleteNode(token, node.id)
  }
})

/* ---------- B-EX：excalidraw element_patches ---------- */

const EXCALIDRAW_FIXTURE = JSON.stringify({
  type: 'excalidraw',
  elements: [
    { type: 'rectangle', id: 'r1', x: 100, y: 40, width: 160, height: 60, label: { text: '输入' }, backgroundColor: '#b2f2bb' },
    { type: 'rectangle', id: 'r2', x: 100, y: 180, width: 160, height: 60, label: { text: '计算' }, backgroundColor: '#a5d8ff' },
    { type: 'arrow', id: 'a1', x: 180, y: 110, start: { id: 'r1' }, end: { id: 'r2' } },
  ],
})

test('B-EX-1 excalidraw 批注改背景色：element_patches 且未涉元素不变', async () => {
  const node = await createDraft(token, 'diagram', { name: 'st-b-ex-1', engine: 'excalidraw' })
  try {
    await setDiagramSource(token, node.ref_id!, EXCALIDRAW_FIXTURE)
    const r = await runDrawTask(token, {
      engine: 'excalidraw',
      message: '把我选中的「计算」节点背景改成橙色',
      source: EXCALIDRAW_FIXTURE,
      diagram_set_id: node.ref_id!,
      annotations: [
        {
          kind: 'marquee',
          region: { x: 0.1, y: 0.4, w: 0.2, h: 0.15 },
          comment: '背景改橙色',
          targets: [{ cell_id: 'r2', cell_kind: 'rectangle', confidence: 1 }],
        },
      ],
    })
    expect(r.errors, r.errors.join(' | ')).toHaveLength(0)
    expect(validateExcalidraw(r.finalSource)).toBeNull()
    const doc = JSON.parse(r.finalSource)
    const r2 = doc.elements.find((e: any) => e.id === 'r2')
    expect(r2?.backgroundColor, 'r2 背景应变化').not.toBe('#a5d8ff')
    const r1 = doc.elements.find((e: any) => e.id === 'r1')
    expect(r1?.backgroundColor, '未涉元素 r1 不得变化').toBe('#b2f2bb')
    expect(doc.elements.length, '元素数不得塌缩').toBeGreaterThanOrEqual(3)
  } finally {
    await deleteNode(token, node.id)
  }
})

/* ---------- B-DSL：mermaid 文本标注 ---------- */

const MERMAID_FIXTURE = `flowchart TD
    A[接收请求] --> B{参数校验}
    B -->|通过| C[业务处理]
    B -->|失败| D[返回错误]
    C --> E[写入数据库]
`

test('B-DSL-1 mermaid 选中节点文本改名：目标改名、节点总数不变', async ({ page }) => {
  const node = await createDraft(token, 'diagram', { name: 'st-b-dsl-1', engine: 'mermaid' })
  try {
    await setDiagramSource(token, node.ref_id!, MERMAID_FIXTURE)
    const r = await runDrawTask(token, {
      engine: 'mermaid',
      message: '把我选中的「业务处理」节点改名为「订单处理」',
      source: MERMAID_FIXTURE,
      diagram_set_id: node.ref_id!,
      annotations: [
        { kind: 'cursor', region: { x: 0.5, y: 0.5, w: 0.1, h: 0.05 }, comment: '改名为「订单处理」', selected_text: '业务处理' },
      ],
    })
    expect(r.errors, r.errors.join(' | ')).toHaveLength(0)
    expect(await validateMermaid(page, r.finalSource)).toBeNull()
    expect(r.finalSource).toContain('订单处理')
    expect(r.finalSource).not.toContain('业务处理')
    for (const kept of ['接收请求', '参数校验', '返回错误', '写入数据库']) {
      expect(r.finalSource, `未涉及节点「${kept}」必须保留`).toContain(kept)
    }
  } finally {
    await deleteNode(token, node.id)
  }
})

/* ---------- B-MD：markdown 选区精修 ---------- */

test('B-MD-1 markdown 选区替换：选区变、其余全文逐字未变', async () => {
  const node = await createDraft(token, 'document', { name: 'st-b-md-1' })
  try {
    await setDocumentMarkdown(token, node.ref_id!, MD_FIXTURE)
    const selected = '这个流程被运维团队执行了很多年。'
    const { previewMarkdown } = await runDocTask(token, {
      targetDocumentId: node.ref_id!,
      goal: '把这句话改写为主动、具体的表述，提到「运维团队按月演练」',
      operationIntent: 'replace_range',
      selectionAnchor: {
        type: 'text_context_v1',
        selected_text: selected,
        prefix: '在开始之前需要准备好服务器与域名。',
        suffix: '\n\n## 部署步骤',
      },
    })
    expect(previewMarkdown).not.toContain(selected)
    expect(previewMarkdown).toContain('运维团队')
    // 非选区内容逐字保留
    for (const kept of ['# 部署手册', '## 准备工作', '## 部署步骤', '首先拉取镜像，然后启动容器，最后验证健康检查。', '## 回滚', '出现故障时使用上一个镜像标签重新部署。']) {
      expect(previewMarkdown, `非选区内容必须逐字保留: ${kept.slice(0, 20)}`).toContain(kept)
    }
  } finally {
    await deleteNode(token, node.id)
  }
})

test('B-MD-2 markdown 仅批注无显式指令（comment 驱动）', async () => {
  const node = await createDraft(token, 'document', { name: 'st-b-md-2' })
  try {
    await setDocumentMarkdown(token, node.ref_id!, MD_FIXTURE)
    const { previewMarkdown } = await runDocTask(token, {
      targetDocumentId: node.ref_id!,
      goal: '批注：回滚一节太单薄，补充回滚触发条件和数据回滚注意事项',
    })
    expect(previewMarkdown).toContain('## 回滚')
    expect(previewMarkdown.length, '回滚节应被扩充').toBeGreaterThan(MD_FIXTURE.length)
    expect(previewMarkdown, '未涉及章节保留').toContain('## 准备工作')
  } finally {
    await deleteNode(token, node.id)
  }
})
