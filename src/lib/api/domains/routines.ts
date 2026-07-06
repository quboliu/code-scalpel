import { fetchApi } from '../_client'
import type { RecentRoutineRun, Routine, RoutineCreateBody, RoutineHandlerSpec, RoutineRun, RoutineState } from '../types'

// 定时例程（Routine）—— task 202606100327, ADR 0017
export const routinesApi = {
    list: () => fetchApi<{ routines: Routine[] }>('/routines'),
    get: (id: string) => fetchApi<Routine>(`/routines/${id}`),
    create: (body: RoutineCreateBody) =>
        fetchApi<Routine>('/routines', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: Partial<RoutineCreateBody> & { state?: RoutineState }) =>
        fetchApi<Routine>(`/routines/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    remove: (id: string) => fetchApi<{ ok: boolean }>(`/routines/${id}`, { method: 'DELETE' }),
    trigger: (id: string) => fetchApi<RoutineRun>(`/routines/${id}/trigger`, { method: 'POST' }),
    fork: (id: string) => fetchApi<Routine>(`/routines/${id}/fork`, { method: 'POST' }),
    runs: (id: string, limit = 50) =>
        fetchApi<{ runs: RoutineRun[] }>(`/routines/${id}/runs?limit=${limit}`),
    recentRuns: (limit = 50) =>
        fetchApi<{ runs: RecentRoutineRun[] }>(`/routines/runs/recent?limit=${limit}`),
    handlers: () => fetchApi<{ handlers: RoutineHandlerSpec[] }>('/routines/handlers'),
}
