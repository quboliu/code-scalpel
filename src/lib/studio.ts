/* Data layer for Studio (the Doc authoring side of /studio).
   Authors the SAME documents the Articles surface (/doc-collections) reads, so a
   doc written here shows up there. All calls go through the /api/cs/* proxy
   (server attaches the bearer token). Reuses the Articles types. */

import type { DocumentCollection as DocCollection, DocumentItem as DocItem } from '@/lib/api'

export type { DocItem, DocCollection }

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`${res.status} ${url} ${detail.slice(0, 200)}`)
  }
  return res.json() as Promise<T>
}

// ───────── collections ─────────

export async function listCollections(): Promise<DocCollection[]> {
  const d = await json<{ collections: DocCollection[] }>(`/api/cs/document-collections`)
  return d.collections ?? []
}

/** The collection new docs land in: the "default" one, else the first, else create one. */
export async function ensureDefaultCollection(): Promise<DocCollection> {
  const cols = await listCollections()
  const found = cols.find((c) => c.slug === 'default') ?? cols[0]
  if (found) return found
  return json<DocCollection>(`/api/cs/document-collections`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'My documents', slug: 'default' }),
  })
}

// ───────── documents ─────────

/** All of the current user's documents (owner-scoped), newest first — the Studio home feed. */
export async function listMyDocs(): Promise<DocItem[]> {
  const d = await json<{ documents: DocItem[] }>(`/api/cs/documents`)
  const docs = d.documents ?? []
  return docs.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
}

export function getDoc(id: string): Promise<DocItem> {
  return json<DocItem>(`/api/cs/documents/${id}`)
}

/** Create a blank (or seeded) document in the given collection (default if omitted). */
export async function createDoc(input?: { title?: string; markdown?: string; collectionId?: string }): Promise<DocItem> {
  const collectionId = input?.collectionId ?? (await ensureDefaultCollection()).id
  return json<DocItem>(`/api/cs/document-collections/${collectionId}/documents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: input?.title ?? 'Untitled',
      markdown: input?.markdown ?? '',
      content: {},
      tags: [],
    }),
  })
}

export type DocPatch = {
  title?: string
  markdown?: string
  tags?: string[]
  visibility?: 'private' | 'public'
  content?: unknown
  is_archived?: boolean
}

/** Persist edits (used for debounced autosave). Returns the updated document. */
export function saveDoc(id: string, patch: DocPatch): Promise<DocItem> {
  return json<DocItem>(`/api/cs/documents/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  })
}

/** Publish the current revision (clears has_unpublished_changes). */
export function publishDoc(id: string): Promise<DocItem> {
  return json<DocItem>(`/api/cs/documents/${id}/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  })
}

export function deleteDoc(id: string): Promise<void> {
  return json<void>(`/api/cs/documents/${id}`, { method: 'DELETE' })
}
