import { fetchApi } from '../_client'
import type { AgentObservabilityResponse, ObservabilityOverview, ObservabilitySummaryResponse, ObservabilityTimeseries, ProfileCardObservabilityResponse } from '../types'

export const observabilityApi = {
    get: () => fetchApi<ObservabilityOverview>('/observability/overview'),
    getSummary: () => fetchApi<ObservabilitySummaryResponse>('/observability/summary'),
    getAgent: () => fetchApi<AgentObservabilityResponse>('/observability/agent'),
    timeseries: (days?: number) =>
        fetchApi<ObservabilityTimeseries>(`/observability/timeseries${days ? `?days=${days}` : ''}`),
    getProfileCards: (params?: { limit?: number; offset?: number; status?: string; stale?: boolean }) => {
        const search = new URLSearchParams()
        if (params?.limit) search.set('limit', String(params.limit))
        if (params?.offset) search.set('offset', String(params.offset))
        if (params?.status) search.set('status', params.status)
        if (params?.stale) search.set('stale', 'true')
        const query = search.toString()
        return fetchApi<ProfileCardObservabilityResponse>(`/observability/profile-cards${query ? `?${query}` : ''}`)
    },
}
