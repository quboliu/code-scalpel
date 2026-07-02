/* In-memory StudioStore — implementation #1 (ADR-0005), used to build the shape.
   Seeded to mirror the .dc.html prototype tree. The real studio_node-backed
   implementation will replace this behind the same StudioStore interface. */

import type { StudioStore, StudioNode, FileType } from './store'
import { coerceDrawioSourceForSave } from './drawioSource'

let seq = 100
const nid = (p: string) => `${p}-${++seq}`
const iso = () => new Date().toISOString()

const SEED: StudioNode[] = [
  { id: 'f-prod', parentId: null, kind: 'folder', name: 'Product design', updatedAt: iso(), sortOrder: 0 },
  { id: 'd-prd', parentId: 'f-prod', kind: 'document', name: 'PRD draft', refId: 'd-prd', visibility: 'private', updatedAt: iso(), sortOrder: 0 },
  { id: 'g-flow', parentId: 'f-prod', kind: 'diagram', engine: 'mermaid', name: 'User flow', refId: 'g-flow', visibility: 'private', updatedAt: iso(), sortOrder: 1 },
  { id: 'f-arch', parentId: null, kind: 'folder', name: 'Architecture', updatedAt: iso(), sortOrder: 1 },
  { id: 'g-arch', parentId: 'f-arch', kind: 'diagram', engine: 'drawio', name: 'System architecture', refId: 'g-arch', visibility: 'private', updatedAt: iso(), sortOrder: 0 },
  { id: 'g-board', parentId: null, kind: 'diagram', engine: 'excalidraw', name: 'Whiteboard sketch', refId: 'g-board', visibility: 'private', updatedAt: iso(), sortOrder: 2 },
  { id: 'f-notes', parentId: null, kind: 'folder', name: 'Notes', updatedAt: iso(), sortOrder: 3 },
  { id: 'd-meeting', parentId: 'f-notes', kind: 'document', name: 'Meeting notes', refId: 'd-meeting', visibility: 'private', updatedAt: iso(), sortOrder: 0 },
]

const CONTENT: Record<string, string> = {
  'd-prd': `# PRD: Co-creation studio\n\n## Background\nBring document and diagram creation together with AI collaboration in a three-pane workspace.\n\n## Goals\n- Manage drafts in the left asset tree\n- Render content by type in the center canvas\n- Collaborate with AI from the right annotation panel\n`,
  'd-meeting': `# Weekly notes\n\n- Finalized the Studio three-pane layout\n- Store drafts through studio_node over documents/diagrams\n- Preserve full annotation context for AI requests\n`,
  'g-flow': `graph TD\n  A[Open Studio] --> B[Select a file]\n  B --> C[Edit on canvas]\n  C --> D[Mark region and send to AI]\n  D --> E[Apply edit]\n  E --> F[Publish]\n`,
  'g-arch': `<mxGraphModel>\n  <root>\n    <!-- System architecture placeholder -->\n  </root>\n</mxGraphModel>\n`,
  'g-board': `{"type":"excalidraw","version":2,"elements":[],"appState":{}}`,
}

const DEFAULT_NAME: Record<string, string> = {
  markdown: 'Untitled document',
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
      name: name ?? DEFAULT_NAME[type] ?? `Untitled ${type}`,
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
