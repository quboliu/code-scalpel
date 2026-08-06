import { fetchApi } from '../_client'
import type {
    Paradigm,
    ParadigmAssetLink,
    ParadigmAssetLinkListResponse,
    ParadigmByAssetParams,
    ParadigmByAssetResponse,
    ParadigmCreateDraftRequest,
    ParadigmCreateFusionDraftRequest,
    ParadigmCreateRequest,
    ParadigmDraft,
    FusionParadigmDraft,
    ParadigmCreateAssetLinkRequest,
    ParadigmFreezeVersionRequest,
    ParadigmFrozenVersion,
    ParadigmListFilters,
    ParadigmListResponse,
    ParadigmUpdateRequest,
    ParadigmVersionListResponse,
} from '../types'

export const paradigmsApi = {
    createDraft: (data: ParadigmCreateDraftRequest, options?: { signal?: AbortSignal }) =>
        fetchApi<ParadigmDraft>('/paradigms/draft', {
            method: 'POST',
            body: JSON.stringify(data),
            signal: options?.signal,
        }),

    createFusionDraft: (data: ParadigmCreateFusionDraftRequest, options?: { signal?: AbortSignal }) =>
        fetchApi<FusionParadigmDraft>('/paradigms/fuse/draft', {
            method: 'POST',
            body: JSON.stringify(data),
            signal: options?.signal,
        }),

    create: (data: ParadigmCreateRequest) =>
        fetchApi<Paradigm>('/paradigms', {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    list: (filters?: ParadigmListFilters) => {
        const search = new URLSearchParams()
        if (filters?.target_kind) search.set('target_kind', filters.target_kind)
        if (filters?.origin) search.set('origin', filters.origin)
        const query = search.toString()
        return fetchApi<ParadigmListResponse>(`/paradigms${query ? `?${query}` : ''}`)
    },

    get: (id: string) =>
        fetchApi<Paradigm>(`/paradigms/${id}`),

    update: (id: string, data: ParadigmUpdateRequest) =>
        fetchApi<Paradigm>(`/paradigms/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data),
        }),

    listVersions: (id: string) =>
        fetchApi<ParadigmVersionListResponse>(`/paradigms/${id}/versions`),

    freezeVersion: (id: string, data?: ParadigmFreezeVersionRequest) =>
        fetchApi<ParadigmFrozenVersion>(`/paradigms/${id}/versions`, {
            method: 'POST',
            ...(data === undefined ? {} : { body: JSON.stringify(data) }),
        }),

    listLinks: (id: string) =>
        fetchApi<ParadigmAssetLinkListResponse>(`/paradigms/${id}/links`),

    createLink: (id: string, data: ParadigmCreateAssetLinkRequest) =>
        fetchApi<ParadigmAssetLink>(`/paradigms/${id}/links`, {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    deleteLink: (id: string, linkId: string) =>
        fetchApi<void>(`/paradigms/${id}/links/${linkId}`, {
            method: 'DELETE',
        }),

    listByAsset: (params: ParadigmByAssetParams) => {
        const search = new URLSearchParams({
            asset_kind: params.asset_kind,
            asset_id: params.asset_id,
        })
        return fetchApi<ParadigmByAssetResponse>(`/paradigms/by-asset?${search.toString()}`)
    },
}
