import { fetchApi } from '../_client'
import type { MarketListAssetsParams, MarketListAssetsResponse } from '../types'

export const marketApi = {
    listAssets: (params?: MarketListAssetsParams) => {
        const qs = new URLSearchParams()
        if (params?.type) qs.set('type', params.type)
        if (params?.q) qs.set('q', params.q)
        if (params?.engine) qs.set('engine', params.engine)
        if (params?.tag) qs.set('tag', params.tag)
        if (params?.sort) qs.set('sort', params.sort)
        if (params?.page) qs.set('page', String(params.page))
        if (params?.page_size) qs.set('page_size', String(params.page_size))
        const query = qs.toString() ? `?${qs.toString()}` : ''
        return fetchApi<MarketListAssetsResponse>(`/market/assets${query}`)
    },
}
