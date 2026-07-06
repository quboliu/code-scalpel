import { fetchApi } from '../_client'
import type { DiagramSetDetail, DiagramSetPublishState, DiagramSetVersion } from '../types'

export const diagramSetsApi = {
    // task 202605191058: add list() so Studio + agent run pages can pull
    // diagram sets without going through the useDiagramSets hook (which is
    // tied to the draw library UI's filter shape).
    list: (params?: {
        q?: string;
        engine?: string;
        source_kind?: 'builtin' | 'user' | 'ai_generated';
        tags?: string[];
        // 'public' = Market (published + builtin); 'mine' = my-asset
        // (my own non-builtin diagrams: private drafts + published).
        scope?: 'public' | 'mine';
        page?: number;
        page_size?: number;
    }) => {
        const qs = new URLSearchParams()
        if (params?.q) qs.set('q', params.q)
        if (params?.engine) qs.set('engine', params.engine)
        if (params?.source_kind) qs.set('source_kind', params.source_kind)
        if (params?.tags && params.tags.length) qs.set('tags', params.tags.join(','))
        if (params?.scope) qs.set('scope', params.scope)
        if (params?.page) qs.set('page', String(params.page))
        if (params?.page_size) qs.set('page_size', String(params.page_size))
        const query = qs.toString() ? `?${qs.toString()}` : ''
        return fetchApi<{ items: DiagramSetDetail[]; total: number }>(`/diagrams${query}`)
    },

    get: (id: string) =>
        fetchApi<DiagramSetDetail>(`/diagrams/${id}`),

    publish: (id: string, data: { expected_version_no: number }) =>
        fetchApi<DiagramSetPublishState>(`/diagrams/${id}/publish`, {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    unpublish: (id: string) =>
        fetchApi<DiagramSetPublishState>(`/diagrams/${id}/unpublish`, {
            method: 'POST',
        }),

    versions: (id: string) =>
        fetchApi<{ versions: DiagramSetVersion[]; total: number }>(`/diagrams/${id}/versions`),

    getVersion: (id: string, versionId: string) =>
        fetchApi<DiagramSetVersion>(`/diagrams/${id}/versions/${versionId}`),

    createVersion: (id: string, data: {
        title?: string;
        system_prompt?: string;
        instruction_prompt?: string;
        content_schema?: unknown;
        template_body?: string;
        content_json?: unknown;
        theme_config?: unknown;
        validation_rules?: unknown;
        is_default?: boolean;
    }) =>
        fetchApi<DiagramSetVersion>(`/diagrams/${id}/versions`, {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    // Market fork：对 public diagram 生成私有 fork 副本。
    // 返回新副本完整信息（DiagramSetDetail）。非 public 资产 → 404。
    // TODO(market): reference 借用留 TODO。
    fork: (id: string) =>
        fetchApi<DiagramSetDetail>(`/diagrams/${id}/fork`, {
            method: 'POST',
        }),
}
