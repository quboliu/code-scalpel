import { fetchApi } from '../_client'
import type { DocumentExtractionWorkflow, DocumentItem, DocumentParadigmBinding, DocumentPreviewMetadata, DocumentPublishState } from '../types'

export const documentsApi = {
    get: (id: string) => fetchApi<DocumentItem>(`/documents/${id}`),

    preview: (id: string) => fetchApi<DocumentPreviewMetadata>(`/documents/${id}/preview`),

    publish: (id: string, data?: { expected_revision_id?: string }) =>
        fetchApi<DocumentPublishState>(`/documents/${id}/publish`, {
            method: 'POST',
            body: JSON.stringify(data ?? {}),
        }),

    unpublish: (id: string) =>
        fetchApi<DocumentPublishState>(`/documents/${id}/unpublish`, {
            method: 'POST',
        }),

    update: (id: string, data: { title?: string; content?: unknown; markdown?: string; icon?: string; is_archived?: boolean; tags?: string[]; framework?: string; attachments?: Record<string, unknown> }) =>
        fetchApi<DocumentItem>(`/documents/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data),
        }),

    delete: (id: string) =>
        fetchApi<void>(`/documents/${id}`, { method: 'DELETE' }),

    runExtraction: (id: string, type: 'structure' | 'format' | 'reasoning') =>
        fetchApi<DocumentItem>(`/documents/${id}/extract`, {
            method: 'POST',
            body: JSON.stringify({ type }),
        }),

    listExtractionWorkflows: () =>
        fetchApi<{ workflows: DocumentExtractionWorkflow[]; total: number }>(`/document-extraction-workflows`),

    // Task 202605240500-doc-collections-pr2: pin / unpin
    pin: (id: string, isPinned: boolean) =>
        fetchApi<DocumentItem>(`/documents/${id}/pin`, {
            method: 'POST',
            body: JSON.stringify({ is_pinned: isPinned }),
        }),

    // Task 202605240500-doc-collections-pr2 PR2c: AI auto-tag
    // 返回最终合并后的 tags 数组（含 user + 新增 auto namespace）
    runAutoTag: (id: string) =>
        fetchApi<{ tags: string[] }>(`/documents/${id}/auto-tag`, {
            method: 'POST',
        }),

    // 公共文章库（仅已发布）：Market / Article 视图可复用的 public 查询。
    listPublic: (params?: { q?: string; page?: number; page_size?: number }) => {
        const qs = new URLSearchParams()
        if (params?.q) qs.set('q', params.q)
        if (params?.page) qs.set('page', String(params.page))
        if (params?.page_size) qs.set('page_size', String(params.page_size))
        const query = qs.toString() ? `?${qs.toString()}` : ''
        return fetchApi<{ documents: DocumentItem[]; total: number; page: number; page_size: number }>(
            `/public/documents${query}`,
        )
    },

    // Market fork：对 public document 生成私有 fork 副本，存入 default collection。
    // 返回新副本完整信息（DocumentItem）。非 public 资产 → 404。
    // TODO(market): reference 借用留 TODO。
    fork: (id: string) =>
        fetchApi<DocumentItem>(`/documents/${id}/fork`, {
            method: 'POST',
        }),

    getTemplateBinding: (id: string) =>
        fetchApi<DocumentParadigmBinding>(`/documents/${id}/template`),

    setTemplateBinding: (id: string, versionId: string | null) =>
        fetchApi<DocumentParadigmBinding>(`/documents/${id}/template`, {
            method: 'PUT',
            body: JSON.stringify({ template_version_id: versionId }),
        }),

    upgradeTemplateBinding: (id: string) =>
        fetchApi<DocumentParadigmBinding>(`/documents/${id}/template/upgrade`, {
            method: 'POST',
        }),
}
