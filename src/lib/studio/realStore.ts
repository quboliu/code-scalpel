/* studio_node-backed StudioStore (ADR-0005, implementation #2). Calls the backend via
   the /api/cs/* proxy (server attaches the bearer token). Tree ops hit the new
   /studio/* endpoints; content read/write/publish reuse the existing documents/diagrams
   endpoints. Selected by getStudioStore() when NEXT_PUBLIC_STUDIO_REAL=1 and the
   feat/studio-nodes backend is live. */

import type { StudioStore, StudioNode, FileType } from './store'
import { coerceDrawioSourceForSave } from './drawioSource'

type ApiNode = {
  id: string
  owner_id: string
  parent_id: string | null
  kind: 'folder' | 'document' | 'diagram'
  name: string
  ref_id: string | null
  engine: string | null
  sort_order: number
  created_at: string
  updated_at: string
}

function mapNode(n: ApiNode): StudioNode {
  return {
    id: n.id,
    parentId: n.parent_id,
    kind: n.kind,
    name: n.name,
    refId: n.ref_id ?? undefined,
    engine: (n.engine || undefined) as StudioNode['engine'],
    updatedAt: n.updated_at,
    sortOrder: n.sort_order,
  }
}

function headersWithCurrentSession(initHeaders?: HeadersInit): Headers {
  const headers = new Headers(initHeaders)
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const token = typeof window !== 'undefined' ? window.localStorage.getItem('token') : null
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`)
  return headers
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const { headers: initHeaders, ...restInit } = init ?? {}
  const res = await fetch(url, {
    cache: 'no-store',
    ...restInit,
    headers: headersWithCurrentSession(initHeaders),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`${res.status} ${url} ${detail.slice(0, 200)}`)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

class RealStudioStore implements StudioStore {
  async tree(): Promise<StudioNode[]> {
    const d = await api<{ nodes: ApiNode[] }>(`/api/cs/studio/nodes`)
    return (d.nodes ?? []).map(mapNode)
  }

  async createFolder(parentId: string | null, name: string): Promise<StudioNode> {
    return mapNode(
      await api<ApiNode>(`/api/cs/studio/folders`, {
        method: 'POST',
        body: JSON.stringify({ parent_id: parentId, name }),
      }),
    )
  }

  async createDraft(parentId: string | null, type: FileType, name?: string): Promise<StudioNode> {
    const kind = type === 'markdown' ? 'document' : 'diagram'
    const body: Record<string, unknown> = { parent_id: parentId, kind, name }
    if (kind === 'diagram') body.engine = type
    return mapNode(await api<ApiNode>(`/api/cs/studio/drafts`, { method: 'POST', body: JSON.stringify(body) }))
  }

  async rename(id: string, name: string): Promise<StudioNode> {
    return mapNode(
      await api<ApiNode>(`/api/cs/studio/nodes/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
    )
  }

  async move(id: string, newParentId: string | null): Promise<void> {
    await api(`/api/cs/studio/nodes/${id}`, { method: 'PATCH', body: JSON.stringify({ parent_id: newParentId }) })
  }

  async remove(id: string, deleteRef?: boolean): Promise<void> {
    await api(`/api/cs/studio/nodes/${id}?delete_ref=${deleteRef ? 'true' : 'false'}`, { method: 'DELETE' })
  }

  async getContent(node: StudioNode): Promise<string> {
    if (!node.refId) return ''
    if (node.kind === 'document') {
      const d = await api<{ markdown?: string }>(`/api/cs/documents/${node.refId}`)
      return d.markdown ?? ''
    }
    const d = await api<{ source?: string }>(`/api/cs/diagrams/${node.refId}`)
    return d.source ?? ''
  }

  async saveContent(node: StudioNode, content: string): Promise<void> {
    if (!node.refId) return
    if (node.kind === 'document') {
      await api(`/api/cs/documents/${node.refId}`, { method: 'PATCH', body: JSON.stringify({ markdown: content }) })
    } else {
      const source = node.engine === 'drawio' ? coerceDrawioSourceForSave(content) : content
      await api(`/api/cs/diagrams/${node.refId}`, { method: 'PATCH', body: JSON.stringify({ source }) })
    }
  }

  async publish(node: StudioNode): Promise<void> {
    if (!node.refId) return
    const base = node.kind === 'document' ? 'documents' : 'diagrams'
    await api(`/api/cs/${base}/${node.refId}/publish`, { method: 'POST', body: '{}' })
  }

  async unpublish(node: StudioNode): Promise<void> {
    if (!node.refId) return
    const base = node.kind === 'document' ? 'documents' : 'diagrams'
    await api(`/api/cs/${base}/${node.refId}/unpublish`, { method: 'POST', body: '{}' })
  }
}

export const realStore: StudioStore = new RealStudioStore()
