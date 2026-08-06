/* The storage-agnostic Creation-capability contract (ADR-0005).
   The whole Studio UI talks to this interface only — never to tables/endpoints
   directly. `mockStore` is implementation #1 (in-memory, for building the shape);
   the real `studio_node`-backed implementation drops in behind the same interface,
   so switching stores later is a swap here, not a UI rewrite. */

export type StudioNodeKind = 'folder' | 'document' | 'diagram'

export type DiagramEngine =
  | 'mermaid'
  | 'd2'
  | 'markmap'
  | 'graphviz'
  | 'plantuml'
  | 'excalidraw'
  | 'drawio'

/** A node in the per-user workspace tree. A folder, or a reference to a draft
    document / diagram (the draft itself lives in documents / diagram_sets). */
export type StudioNode = {
  id: string
  parentId: string | null
  kind: StudioNodeKind
  name: string
  refId?: string // documents.id | diagram_sets.id
  engine?: DiagramEngine // diagram nodes only
  visibility?: 'private' | 'public'
  updatedAt: string
  sortOrder: number
  /** codeset space 模式（task 202607050629）：节点对应的 space 路径（同时即 id）。 */
  spacePath?: string
  /** codeset space 模式：后端 file_kind；csv / image / svg / unknown 驱动专用查看器。 */
  spaceFileKind?: string
}

/** The concrete file type of a leaf node (drives which editor the Canvas mounts). */
export type FileType = 'markdown' | DiagramEngine

/** Which editor family — and therefore which mode set — a file type uses. */
export type EditorFamily = 'markdown' | 'dsl' | 'visual'

export function fileTypeOf(node: StudioNode): FileType {
  if (node.kind === 'document') return 'markdown'
  return node.engine ?? 'mermaid'
}

export function familyOf(t: FileType): EditorFamily {
  if (t === 'markdown') return 'markdown'
  if (t === 'excalidraw' || t === 'drawio') return 'visual'
  return 'dsl'
}

/** Mode toggles per editor family (the prototype's 源码/Live/阅读 vs 编辑/预览). */
export const MODES: Record<EditorFamily, { id: string; label: string; zh: string }[]> = {
  markdown: [
    { id: 'source', label: 'Source', zh: '源码' },
    { id: 'live', label: 'Live', zh: 'Live' },
    { id: 'reading', label: 'Reading', zh: '阅读' },
  ],
  dsl: [
    { id: 'source', label: 'Source', zh: '源码' },
    { id: 'preview', label: 'Preview', zh: '预览' },
  ],
  visual: [
    { id: 'edit', label: 'Edit', zh: '编辑' },
    { id: 'preview', label: 'Preview', zh: '预览' },
  ],
}

/** The Creation-capability storage contract. Studio (user scope) and a codeset's
    Space (project scope) are two implementations of this same interface. */
export interface StudioStore {
  /** Whole owned tree as a flat list; the UI assembles the hierarchy. */
  tree(): Promise<StudioNode[]>

  createFolder(parentId: string | null, name: string): Promise<StudioNode>
  /** Create a draft (documents/diagrams row) + its tree node. */
  createDraft(parentId: string | null, type: FileType, name?: string): Promise<StudioNode>
  rename(id: string, name: string): Promise<StudioNode>
  move(id: string, newParentId: string | null): Promise<void>
  remove(id: string, deleteRef?: boolean): Promise<void>

  /** Leaf content (delegates to documents/diagrams source under the real impl). */
  getContent(node: StudioNode): Promise<string>
  saveContent(node: StudioNode, content: string): Promise<void>

  publish(node: StudioNode): Promise<void>
  unpublish(node: StudioNode): Promise<void>
}

/** Engine label + accent dot, mirrored from lib/diagrams.ts so the tree reads the same. */
export const ENGINE_LABEL: Record<FileType, string> = {
  markdown: 'Markdown',
  mermaid: 'Mermaid',
  d2: 'D2',
  markmap: 'Markmap',
  graphviz: 'Graphviz',
  plantuml: 'PlantUML',
  excalidraw: 'Excalidraw',
  drawio: 'Draw.io',
}

export const ENGINE_COLOR: Record<FileType, string> = {
  markdown: '#2563eb',
  mermaid: '#ff3670',
  d2: '#6a5cff',
  markmap: '#3aab74',
  graphviz: '#2e7dd1',
  plantuml: '#d6a32f',
  excalidraw: '#6965db',
  drawio: '#f0833a',
}

/** File extension per type — shown (dimmed) after the file name in the asset tree so a
    leaf reads like a real file (未命名drawio.drawio), and reused wherever a suffix helps. */
export const ENGINE_EXT: Record<FileType, string> = {
  markdown: 'md',
  mermaid: 'mmd',
  d2: 'd2',
  markmap: 'mm',
  graphviz: 'dot',
  plantuml: 'puml',
  excalidraw: 'excalidraw',
  drawio: 'drawio',
}
