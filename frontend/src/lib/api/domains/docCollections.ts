import { fetchApi } from '../_client'
import type { DocumentCollection, DocumentItem, DocumentTagCount } from '../types'

export const docCollectionsApi = {
    list: () =>
        fetchApi<{ collections: DocumentCollection[]; total: number }>(`/document-collections`),

    get: (id: string) => fetchApi<DocumentCollection>(`/document-collections/${id}`),

    create: (data: { name: string; slug?: string; icon?: string; description?: string }) =>
        fetchApi<DocumentCollection>(`/document-collections`, {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    update: (id: string, data: { name?: string; icon?: string; description?: string }) =>
        fetchApi<DocumentCollection>(`/document-collections/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data),
        }),

    delete: (id: string) =>
        fetchApi<void>(`/document-collections/${id}`, { method: 'DELETE' }),

    listDocuments: (collectionId: string, params?: { tag?: string }) => {
        const qs = params?.tag ? `?tag=${encodeURIComponent(params.tag)}` : ''
        return fetchApi<{ documents: DocumentItem[]; total: number }>(
            `/document-collections/${collectionId}/documents${qs}`
        )
    },

    listTags: (collectionId: string) =>
        fetchApi<{ tags: DocumentTagCount[]; total: number }>(
            `/document-collections/${collectionId}/tags`
        ),

    createDocument: (collectionId: string, data: { title: string; content?: unknown; parent_id?: string; tags?: string[] }) =>
        fetchApi<DocumentItem>(`/document-collections/${collectionId}/documents`, {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    // Task 202605240500-doc-collections-pr2: tag CRUD
    updateTag: (
        collectionId: string,
        name: string,
        data: { new_name?: string; color?: string; description?: string; namespace?: 'user' | 'auto' },
    ) =>
        fetchApi<DocumentTagCount>(
            `/document-collections/${collectionId}/tags/${encodeURIComponent(name)}`,
            { method: 'PATCH', body: JSON.stringify(data) },
        ),

    deleteTag: (collectionId: string, name: string) =>
        fetchApi<void>(
            `/document-collections/${collectionId}/tags/${encodeURIComponent(name)}`,
            { method: 'DELETE' },
        ),

    mergeTags: (collectionId: string, data: { from: string; to: string }) =>
        fetchApi<void>(`/document-collections/${collectionId}/tags/merge`, {
            method: 'POST',
            body: JSON.stringify(data),
        }),
}
