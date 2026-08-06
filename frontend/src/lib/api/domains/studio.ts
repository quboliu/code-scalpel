import { fetchApi } from '../_client'
import type { StudioAssetKind, StudioLabel, StudioListAssetsParams, StudioListAssetsResponse } from '../types'

export const studioApi = {
    listAssets: (params?: StudioListAssetsParams) => {
        const qs = new URLSearchParams()
        if (params?.type) qs.set('type', params.type)
        if (params?.status) qs.set('status', params.status)
        if (params?.q) qs.set('q', params.q)
        if (params?.label) qs.set('label', params.label)
        if (params?.page) qs.set('page', String(params.page))
        if (params?.page_size) qs.set('page_size', String(params.page_size))
        const query = qs.toString() ? `?${qs.toString()}` : ''
        return fetchApi<StudioListAssetsResponse>(`/studio/assets${query}`)
    },

    // S7 owner-scoped labels.
    labels: {
        list: () => fetchApi<{ labels: StudioLabel[]; total: number }>(`/studio/labels`),

        create: (data: { name: string; color?: string }) =>
            fetchApi<StudioLabel>(`/studio/labels`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        update: (id: string, data: { name?: string; color?: string }) =>
            fetchApi<StudioLabel>(`/studio/labels/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(data),
            }),

        delete: (id: string) =>
            fetchApi<void>(`/studio/labels/${id}`, { method: 'DELETE' }),

        attach: (id: string, data: { asset_type: StudioAssetKind; asset_id: string }) =>
            fetchApi<{ ok: boolean }>(`/studio/labels/${id}/attach`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        detach: (id: string, data: { asset_type: StudioAssetKind; asset_id: string }) =>
            fetchApi<{ ok: boolean }>(`/studio/labels/${id}/detach`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),
    },
}
