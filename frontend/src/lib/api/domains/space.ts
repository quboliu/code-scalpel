import { fetchApi, fetchCsRaw } from '../_client'
import type { DocumentItem, SpaceContentResponse, SpaceItem, SpaceMyFilesResult, SpaceProfileCardResponse, SpaceProfileStatus, SpaceTreeResponse } from '../types'

export const spaceApi = {
    tree: (projectId: string) =>
        fetchApi<SpaceTreeResponse>(`/projects/${projectId}/space/tree`),

    content: (projectId: string, filePath: string) =>
        fetchApi<SpaceContentResponse>(
            `/projects/${projectId}/space/content?path=${encodeURIComponent(filePath)}`
        ),

    updateContent: (projectId: string, filePath: string, data: { content: string; base_revision_id?: string; change_summary?: string }) =>
        fetchApi<SpaceContentResponse>(`/projects/${projectId}/space/content?path=${encodeURIComponent(filePath)}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        }),

    createItem: (projectId: string, data: { path: string; item_type?: 'file' | 'directory'; content?: string; visibility?: 'project' | 'private'; change_summary?: string }) =>
        fetchApi<SpaceContentResponse>(`/projects/${projectId}/space/items`, {
            method: 'POST',
            body: JSON.stringify(data),
        }),
    mkdir: (projectId: string, path: string, visibility: 'project' | 'private' = 'project') =>
        fetchApi<SpaceContentResponse>(`/projects/${projectId}/space/items`, {
            method: 'POST',
            body: JSON.stringify({ path, item_type: 'directory', visibility }),
        }),

    upload: async (projectId: string, file: File, path?: string, visibility: 'project' | 'private' = 'project') => {
        const form = new FormData()
        form.set('file', file)
        if (path) form.set('path', path)
        form.set('visibility', visibility)
        const response = await fetchCsRaw(`/projects/${projectId}/space/upload`, {
            method: 'POST',
            body: form,
        })
        return response.json() as Promise<SpaceContentResponse>
    },

    rename: (projectId: string, fromPath: string, toPath: string, expectedRevisionId?: string) =>
        fetchApi<{ item: SpaceItem; changed_items?: number; dry_run?: boolean }>(
            `/projects/${projectId}/space/items/rename`,
            {
                method: 'POST',
                body: JSON.stringify({
                    from_path: fromPath,
                    to_path: toPath,
                    expected_revision_id: expectedRevisionId,
                }),
            },
        ),

    delete: (projectId: string, path: string, expectedRevisionId?: string) => {
        const params = new URLSearchParams({ path })
        if (expectedRevisionId) {
            params.set('expected_revision_id', expectedRevisionId)
        }
        return fetchApi<{ deleted_items?: number }>(`/projects/${projectId}/space/items?${params.toString()}`, {
            method: 'DELETE',
        })
    },

    profileCard: (projectId: string, lang?: 'zh' | 'en') =>
        fetchApi<SpaceProfileCardResponse>(`/projects/${projectId}/space/profile-card${lang ? `?lang=${lang}` : ''}`),

    profileStatus: (projectId: string) =>
        fetchApi<SpaceProfileStatus>(`/projects/${projectId}/space/profile-card/status`),

    /**
     * Phase C1（只读汇聚）：列当前登录用户跨所有项目的 Space 文件。
     * GET /space/my-files?kinds=markdown&q=...&page=1&page_size=20
     * task 202606012100-phase-c-aggregation。
     * TODO(phase-c2): lazy promotion / codeset↔Document 绑定。
     */
    listMyFiles: (params: {
        kinds?: string;
        q?: string;
        page?: number;
        page_size?: number;
    }) => {
        const search = new URLSearchParams()
        if (params.kinds) search.set('kinds', params.kinds)
        if (params.q) search.set('q', params.q)
        if (params.page) search.set('page', String(params.page))
        if (params.page_size) search.set('page_size', String(params.page_size))
        const qs = search.toString()
        return fetchApi<SpaceMyFilesResult>(`/space/my-files${qs ? `?${qs}` : ''}`)
    },

    /**
     * Phase C2（按需提升）：将自己的 markdown Space 文件提升为独立 Document。
     * POST /space/my-files/:itemId/promote
     * 成功返回新建的 DocumentItem（含 source_space_item_id 溯源字段）。
     * task 202606012200-phase-c2-promote
     */
    promoteFile: (itemId: string) =>
        fetchApi<DocumentItem>(`/space/my-files/${itemId}/promote`, {
            method: 'POST',
        }),
}
