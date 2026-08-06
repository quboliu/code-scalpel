import { ApiError, fetchCsApi, fetchCsRaw } from '../_client'
import type { Project, ProjectListParams, ProjectListResponse } from '../types'

function normalizeProjectPageSize(pageSize?: number) {
    const requested = Math.trunc(pageSize ?? 100);
    return Math.min(Math.max(requested, 1), 100);
}

function listProjectPage(params?: ProjectListParams) {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.set('page', String(params.page));
    if (params?.page_size) searchParams.set('page_size', String(params.page_size));
    if (params?.include_public) searchParams.set('include_public', 'true');
    const query = searchParams.toString();
    return fetchCsApi<ProjectListResponse>(`/projects${query ? `?${query}` : ''}`);
}

async function listAllProjectPages(params?: Omit<ProjectListParams, 'page'>) {
    const pageSize = normalizeProjectPageSize(params?.page_size);
    const first = await listProjectPage({ ...params, page: 1, page_size: pageSize });
    const projects = [...(first.projects || [])];
    const total = first.total ?? projects.length;

    for (let page = 2; projects.length < total; page += 1) {
        const next = await listProjectPage({ ...params, page, page_size: pageSize });
        const batch = next.projects || [];
        if (!batch.length) break;
        projects.push(...batch);
    }

    return {
        ...first,
        projects,
        total,
        page: 1,
        page_size: pageSize,
    };
}

export const projectsApi = {
    list: listProjectPage,

    listAll: listAllProjectPages,

    get: (id: string) => fetchCsApi<Project>(`/projects/${id}`),

    create: (data: { name: string; description?: string; visibility: string; source_type: string; source_url?: string; language?: string }) =>
        fetchCsApi<Project>('/projects', {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    update: (id: string, data: { name?: string; description?: string; visibility?: string }) =>
        fetchCsApi<Project>(`/projects/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        }),

    delete: (id: string) =>
        fetchCsApi<void>(`/projects/${id}`, {
            method: 'DELETE',
        }),

    // 源码包上传走同源 multipart 转发（task 202607110846）：presigned 直传的
    // URL host 是 Docker 内部名，浏览器不可达，故统一走本端点。
    uploadSourceArchive: async (id: string, file: File) => {
        const form = new FormData()
        form.set('file', file)
        const response = await fetchCsRaw(`/projects/${id}/source-archive`, {
            method: 'POST',
            body: form,
        })
        if (!response.ok) {
            const detail = await response.json().catch(() => null)
            throw new ApiError(response.status, detail?.error || `Upload failed (${response.status})`)
        }
        return response.json() as Promise<{ success: boolean; object_key: string }>
    },
}
