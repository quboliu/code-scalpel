/* In-memory StudioStore — implementation #1 (ADR-0005), used to build the shape.
   Seeded to mirror the .dc.html prototype tree. The real studio_node-backed
   implementation will replace this behind the same StudioStore interface. */

import type { StudioStore, StudioNode, FileType } from './store'
import { coerceDrawioSourceForSave } from './drawioSource'

let seq = 100
const nid = (p: string) => `${p}-${++seq}`
const iso = () => new Date().toISOString()

const SEED: StudioNode[] = [
  { id: 'f-prod', parentId: null, kind: 'folder', name: '产品设计', updatedAt: iso(), sortOrder: 0 },
  { id: 'd-prd', parentId: 'f-prod', kind: 'document', name: 'PRD 草稿', refId: 'd-prd', visibility: 'private', updatedAt: iso(), sortOrder: 0 },
  { id: 'g-flow', parentId: 'f-prod', kind: 'diagram', engine: 'mermaid', name: '用户流程图', refId: 'g-flow', visibility: 'private', updatedAt: iso(), sortOrder: 1 },
  { id: 'f-arch', parentId: null, kind: 'folder', name: '架构', updatedAt: iso(), sortOrder: 1 },
  { id: 'g-arch', parentId: 'f-arch', kind: 'diagram', engine: 'drawio', name: '系统架构', refId: 'g-arch', visibility: 'private', updatedAt: iso(), sortOrder: 0 },
  { id: 'g-board', parentId: null, kind: 'diagram', engine: 'excalidraw', name: '白板草图', refId: 'g-board', visibility: 'private', updatedAt: iso(), sortOrder: 2 },
  { id: 'f-notes', parentId: null, kind: 'folder', name: '笔记', updatedAt: iso(), sortOrder: 3 },
  { id: 'd-meeting', parentId: 'f-notes', kind: 'document', name: '会议记录', refId: 'd-meeting', visibility: 'private', updatedAt: iso(), sortOrder: 0 },
]

const CONTENT: Record<string, string> = {
  'd-prd': `# PRD：协同创作工作台\n\n## 背景\n把创作（文档 / 图）和 AI 协同放进一个三栏工作台。\n\n## 目标\n- 左侧网盘树管理草稿\n- 中间画布按类型渲染\n- 右侧批注式与 AI 协同\n`,
  'd-meeting': `# 周会记录\n\n- 敲定 Studio 三栏布局\n- 存储走 \`studio_node\` 覆盖 documents/diagrams\n- 批注「给足」上下文策略\n`,
  'g-flow': `graph TD\n  A[打开 Studio] --> B[选择文件]\n  B --> C[在画布上编辑]\n  C --> D[圈选 → 发给 AI]\n  D --> E[一键应用]\n  E --> F[发布]\n`,
  'g-arch': `<mxGraphModel>\n  <root>\n    <!-- 系统架构（drawio 占位）-->\n  </root>\n</mxGraphModel>\n`,
  'g-board': `{"type":"excalidraw","version":2,"elements":[],"appState":{}}`,
}

const DEFAULT_NAME: Record<string, string> = {
  markdown: '未命名文档',
}

class MockStudioStore implements StudioStore {
  private nodes: StudioNode[] = SEED.map((n) => ({ ...n }))
  private content: Record<string, string> = { ...CONTENT }

  async tree(): Promise<StudioNode[]> {
    return this.nodes.map((n) => ({ ...n }))
  }

  async createFolder(parentId: string | null, name: string): Promise<StudioNode> {
    const node: StudioNode = { id: nid('f'), parentId, kind: 'folder', name, updatedAt: iso(), sortOrder: 0 }
    this.nodes.push(node)
    return { ...node }
  }

  async createDraft(parentId: string | null, type: FileType, name?: string): Promise<StudioNode> {
    const id = nid(type === 'markdown' ? 'd' : 'g')
    const node: StudioNode = {
      id,
      parentId,
      kind: type === 'markdown' ? 'document' : 'diagram',
      engine: type === 'markdown' ? undefined : type,
      name: name ?? DEFAULT_NAME[type] ?? `未命名 ${type}`,
      refId: id,
      visibility: 'private',
      updatedAt: iso(),
      sortOrder: 0,
    }
    this.nodes.push(node)
    this.content[id] = ''
    return { ...node }
  }

  async rename(id: string, name: string): Promise<StudioNode> {
    const n = this.nodes.find((x) => x.id === id)
    if (!n) throw new Error('node not found')
    n.name = name
    n.updatedAt = iso()
    return { ...n }
  }

  async move(id: string, newParentId: string | null): Promise<void> {
    const n = this.nodes.find((x) => x.id === id)
    if (n) n.parentId = newParentId
  }

  async remove(id: string, _deleteRef?: boolean): Promise<void> {
    const doomed = new Set<string>([id])
    let grew = true
    while (grew) {
      grew = false
      for (const n of this.nodes) {
        if (n.parentId && doomed.has(n.parentId) && !doomed.has(n.id)) {
          doomed.add(n.id)
          grew = true
        }
      }
    }
    this.nodes = this.nodes.filter((n) => !doomed.has(n.id))
    for (const d of doomed) delete this.content[d]
  }

  async getContent(node: StudioNode): Promise<string> {
    return this.content[node.refId ?? node.id] ?? ''
  }

  async saveContent(node: StudioNode, content: string): Promise<void> {
    this.content[node.refId ?? node.id] = node.engine === 'drawio' ? coerceDrawioSourceForSave(content) : content
    const n = this.nodes.find((x) => x.id === node.id)
    if (n) n.updatedAt = iso()
  }

  async publish(node: StudioNode): Promise<void> {
    const n = this.nodes.find((x) => x.id === node.id)
    if (n) n.visibility = 'public'
  }

  async unpublish(node: StudioNode): Promise<void> {
    const n = this.nodes.find((x) => x.id === node.id)
    if (n) n.visibility = 'private'
  }
}

export const mockStore: StudioStore = new MockStudioStore()
