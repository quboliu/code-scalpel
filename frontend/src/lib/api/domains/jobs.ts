import { fetchApi } from '../_client'
import type { Job } from '../types'

export const jobsApi = {
    create: (projectId: string, language: string, force = false, options?: { algorithm?: string; filter_stdlib?: boolean }) =>
        fetchApi<Job>(`/projects/${projectId}/analyze`, {
            method: 'POST',
            body: JSON.stringify({ language, force, options }),
        }),

    list: (projectId: string) =>
        fetchApi<{ jobs: Job[]; total: number }>(`/projects/${projectId}/jobs`),

    get: (jobId: string) => fetchApi<Job>(`/jobs/${jobId}`),
}
