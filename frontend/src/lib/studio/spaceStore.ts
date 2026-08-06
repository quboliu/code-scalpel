/* codeset project-space 版 StudioStore（ADR-0005 实现 #3，task 202607050629）。
   节点 id = space 路径（项目内唯一）；层级由路径推导。写回走 PUT /content 并带
   base_revision_id 乐观并发——revision id 在 getContent / 写操作响应中缓存，
   缓存缺失时保存直接 fail-closed（宁可报错也不允许无 OCC 盲写，防 0 字节覆盖
   一类的数据丢失事故重演）。 */

import { api, type SpaceContentResponse, type SpaceNode } from '@/lib/api'
import type { DiagramEngine, FileType, StudioNode, StudioStore } from './store'
import { ENGINE_EXT } from './store'
import { coerceDrawioSourceForSave } from './drawioSource'

const ENGINE_KINDS: Record<string, DiagramEngine> = {
  mermaid: 'mermaid',
  d2: 'd2',
  graphviz: 'graphviz',
  drawio: 'drawio',
  excalidraw: 'excalidraw',
}

// 后端 file_kind 未覆盖的引擎按扩展名兜底（plantuml/markmap 在 space 里是 unknown）。
const EXT_ENGINES: Record<string, DiagramEngine> = {
  mmd: 'mermaid',
  mermaid: 'mermaid',
  d2: 'd2',
  dot: 'graphviz',
  gv: 'graphviz',
  puml: 'plantuml',
  plantuml: 'plantuml',
  mm: 'markmap',
  markmap: 'markmap',
  excalidraw: 'excalidraw',
  drawio: 'drawio',
}

function parentPathOf(p: string): string | null {
  const idx = p.lastIndexOf('/')
  return idx <= 0 ? null : p.slice(0, idx)
}

function extOf(name: string): string {
  const idx = name.lastIndexOf('.')
  return idx < 0 ? '' : name.slice(idx + 1).toLowerCase()
}

function mapSpaceNode(node: SpaceNode, sortOrder: number): StudioNode {
  const base = {
    id: node.path,
    parentId: parentPathOf(node.path),
    name: node.name,
    updatedAt: '',
    sortOrder,
    spacePath: node.path,
    spaceFileKind: node.file_kind,
  }
  if (node.type === 'directory') {
    return { ...base, kind: 'folder' }
  }
  const kind = node.file_kind ?? 'unknown'
  const engine = ENGINE_KINDS[kind] ?? (kind === 'unknown' ? EXT_ENGINES[extOf(node.name)] : undefined)
  if (engine) {
    return { ...base, kind: 'diagram', engine, spaceFileKind: undefined }
  }
  // markdown 走 document；csv / image / svg / unknown 保留 spaceFileKind，
  // CanvasPane 据此挂专用查看/编辑器。
  return { ...base, kind: 'document', spaceFileKind: kind === 'markdown' ? undefined : kind }
}

function flattenTree(root: SpaceNode | undefined): StudioNode[] {
  const out: StudioNode[] = []
  const walk = (node: SpaceNode, index: number) => {
    if (node.path) out.push(mapSpaceNode(node, index))
    node.children?.forEach((child, i) => walk(child, i))
  }
  if (root) walk(root, 0)
  return out
}

export class SpaceStudioStore implements StudioStore {
  private revisions = new Map<string, string>()

  constructor(readonly projectId: string) {}

  private seed(response: SpaceContentResponse | undefined) {
    const path = response?.item?.path
    const rev = response?.revision?.id ?? response?.item?.current_revision_id
    if (path && rev) this.revisions.set(path, rev)
  }

  async tree(): Promise<StudioNode[]> {
    const d = await api.space.tree(this.projectId)
    return flattenTree(d.root)
  }

  async createFolder(parentId: string | null, name: string): Promise<StudioNode> {
    const path = parentId ? `${parentId}/${name}` : name
    const res = await api.space.mkdir(this.projectId, path)
    return mapSpaceNode({ name, path: res.item?.path ?? path, type: 'directory' }, 0)
  }

  async createDraft(parentId: string | null, type: FileType, name?: string): Promise<StudioNode> {
    const base = (name || `Untitled ${type}`).trim()
    const filename = extOf(base) ? base : `${base}.${ENGINE_EXT[type]}`
    const path = parentId ? `${parentId}/${filename}` : filename
    const res = await api.space.createItem(this.projectId, { path, item_type: 'file', content: '' })
    this.seed(res)
    return mapSpaceNode(
      { name: res.item?.name ?? filename, path: res.item?.path ?? path, type: 'file', file_kind: res.item?.file_kind },
      0,
    )
  }

  async rename(id: string, name: string): Promise<StudioNode> {
    const parent = parentPathOf(id)
    const toPath = parent ? `${parent}/${name}` : name
    const res = await api.space.rename(this.projectId, id, toPath)
    this.dropCachedSubtree(id)
    const item = res.item
    return mapSpaceNode(
      { name: item?.name ?? name, path: item?.path ?? toPath, type: item?.item_type ?? 'file', file_kind: item?.file_kind },
      0,
    )
  }

  async move(id: string, newParentId: string | null): Promise<void> {
    const name = id.slice(id.lastIndexOf('/') + 1)
    const toPath = newParentId ? `${newParentId}/${name}` : name
    await api.space.rename(this.projectId, id, toPath)
    this.dropCachedSubtree(id)
  }

  async remove(id: string): Promise<void> {
    await api.space.delete(this.projectId, id)
    this.dropCachedSubtree(id)
  }

  async getContent(node: StudioNode): Promise<string> {
    const path = node.spacePath ?? node.id
    const res = await api.space.content(this.projectId, path)
    this.seed(res)
    return res.content ?? ''
  }

  async saveContent(node: StudioNode, content: string): Promise<void> {
    const path = node.spacePath ?? node.id
    const base = this.revisions.get(path)
    if (!base) {
      // fail-closed：内容尚未从服务端水合就发生保存 → 拒绝盲写。
      throw new Error(`space file ${path} is not hydrated yet; refusing a blind write`)
    }
    const payload = node.engine === 'drawio' ? coerceDrawioSourceForSave(content) : content
    const res = await api.space.updateContent(this.projectId, path, {
      content: payload,
      base_revision_id: base,
      change_summary: 'Studio 编辑',
    })
    this.seed(res)
  }

  /** M3 space 页上传入口（不在 StudioStore 接口内，调用方感知具体类型）。 */
  async uploadFile(file: File, parentPath: string | null): Promise<void> {
    const path = parentPath ? `${parentPath}/${file.name}` : file.name
    const res = await api.space.upload(this.projectId, file, path)
    this.seed(res)
  }

  // space 侧没有独立发布位（visibility 归项目管），保持无操作。
  async publish(): Promise<void> {}
  async unpublish(): Promise<void> {}

  private dropCachedSubtree(path: string) {
    for (const key of Array.from(this.revisions.keys())) {
      if (key === path || key.startsWith(`${path}/`)) this.revisions.delete(key)
    }
  }
}

const cache = new Map<string, SpaceStudioStore>()

export function getSpaceStudioStore(projectId: string): SpaceStudioStore {
  let store = cache.get(projectId)
  if (!store) {
    store = new SpaceStudioStore(projectId)
    cache.set(projectId, store)
  }
  return store
}
