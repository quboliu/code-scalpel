import { fetchApi } from '../_client'
import type { Hook } from '../types'

export const hooksApi = {
    list: () => fetchApi<{ hooks: Hook[] }>('/hooks'),
    update: (id: string, body: Partial<Pick<Hook, 'event_type' | 'target' | 'target_id' | 'enabled'>> & { filter?: Record<string, unknown> }) =>
        fetchApi<Hook>(`/hooks/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
}
