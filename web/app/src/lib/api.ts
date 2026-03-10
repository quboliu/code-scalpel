const RAW_API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
const NORMALIZED_API_BASE = RAW_API_BASE.replace(/\/+$/, '');
const API_BASE = NORMALIZED_API_BASE.endsWith('/api/v1')
    ? NORMALIZED_API_BASE
    : `${NORMALIZED_API_BASE}/api/v1`;

// Types
export interface User {
    id: string;
    email: string;
    display_name: string;
}

export interface AuthResponse {
    token: string;
    user: User;
}

export interface Project {
    id: string;
    owner_id: string;
    name: string;
    description: string;
    visibility: 'public' | 'private';
    source_type: 'git_url' | 'zip_upload';
    source_url?: string;
    language?: string;
    created_at: string;
    updated_at: string;
}

export interface Job {
    id: string;
    project_id: string;
    status: 'pending' | 'processing' | 'success' | 'failed' | 'timeout';
    language: string;
    progress: number;
    error_message?: string;
    started_at?: string;
    completed_at?: string;
    created_at: string;
}

export interface SourceUnchangedConflict {
    error: string;
    error_code: 'source_unchanged';
    message: string;
    current_source_id: string;
    last_successful_job?: Job;
}

export interface GraphNode {
    id: string;
    type: string;
    name: string;
    properties?: Record<string, unknown>;
}

export interface GraphEdge {
    source: string;
    target: string;
    type: string;
    properties?: Record<string, unknown>;
}

export interface GraphData {
    nodes: GraphNode[];
    edges: GraphEdge[];
    total_nodes: number;
    total_edges: number;
}

export interface GraphInsightsSummary {
    packages: number;
    functions: number;
    methods: number;
    calls: number;
    references: number;
}

export interface GraphHotspotItem {
    id?: string;
    name: string;
    qualified_name?: string;
    file?: string;
    node_type?: string;
    entity_count: number;
    incoming_calls: number;
    outgoing_calls: number;
    references: number;
    score: number;
}

export interface GraphInsights {
    summary: GraphInsightsSummary;
    hot_libraries: GraphHotspotItem[];
    hot_packages: GraphHotspotItem[];
    hot_files: GraphHotspotItem[];
    hot_functions: GraphHotspotItem[];
    cross_package_calls: GraphCallPairItem[];
    entry_functions: GraphHotspotItem[];
    cyclic_packages: GraphCycleItem[];
}

export interface GraphCallPairItem {
    source: string;
    target: string;
    calls: number;
    score: number;
}

export interface GraphCycleItem {
    left: string;
    right: string;
    calls_left: number;
    calls_right: number;
    score: number;
}

export interface GraphDrilldownLink {
    id?: string;
    name: string;
    qualified_name?: string;
    file?: string;
    node_type?: string;
    calls: number;
}

export interface GraphInsightDrilldown {
    kind: string;
    title: string;
    subtitle?: string;
    outgoing: GraphDrilldownLink[];
    incoming: GraphDrilldownLink[];
}

export interface FileNode {
    name: string;
    path: string;
    type: 'file' | 'dir';
    size?: number;
    children?: FileNode[];
}

export interface FileTreeResponse {
    root: FileNode;
    total_files: number;
    total_dirs: number;
}

export interface FileContentResponse {
    name: string;
    extension: string;
    path: string;
    content: string;
    encoding: 'utf-8' | 'base64';
    size: number;
    line_count: number;
    truncated: boolean;
    is_binary: boolean;
}

export interface UploadUrlResponse {
    upload_url: string;
    object_key: string;
    expires_in: number;
}

export interface ObservabilitySummary {
    projects_total: number;
    jobs_total: number;
    pending_jobs: number;
    processing_jobs: number;
    success_jobs: number;
    failed_jobs: number;
    timeout_jobs: number;
    stalled_jobs: number;
    active_languages: number;
}

export interface ObservabilityServiceStatus {
    key: string;
    name: string;
    status: 'up' | 'down' | 'degraded' | 'unknown';
    detail?: string;
    url?: string;
}

export interface ObservabilityMetric {
    key: string;
    label: string;
    value: number;
    unit: string;
    query?: string;
    available: boolean;
}

export interface ObservabilityWorkerPool {
    language: string;
    pool_size: number;
    busy: number;
    target: number;
    queue_depth: number;
    available: boolean;
}

export interface ObservabilityJob {
    id: string;
    project_id: string;
    project_name: string;
    status: string;
    language: string;
    progress: number;
    attempts: number;
    error_message?: string;
    created_at: string;
    started_at?: string;
    completed_at?: string;
}

export interface ObservabilityCount {
    key: string;
    count: number;
}

export interface ObservabilityLink {
    label: string;
    url: string;
    description: string;
}

export interface ObservabilityOverview {
    generated_at: string;
    summary: ObservabilitySummary;
    services: ObservabilityServiceStatus[];
    metrics: ObservabilityMetric[];
    worker_pools: ObservabilityWorkerPool[];
    jobs: {
        by_status: ObservabilityCount[];
        by_language: ObservabilityCount[];
        recent: ObservabilityJob[];
        stalled: ObservabilityJob[];
    };
    links: ObservabilityLink[];
}

// API Error
export class ApiError extends Error {
    constructor(public status: number, message: string, public body?: unknown) {
        super(message);
        this.name = 'ApiError';
    }
}

// Helper function for API calls
async function fetchApi<T>(
    endpoint: string,
    options: RequestInit = {}
): Promise<T> {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

    const headers: HeadersInit = {
        'Content-Type': 'application/json',
        ...options.headers,
    };

    if (token) {
        (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers,
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new ApiError(response.status, error.error || error.message || 'Request failed', error);
    }

    // Handle 204 No Content
    if (response.status === 204) {
        return {} as T;
    }

    return response.json();
}

// API Client
export const api = {
    auth: {
        register: (data: { email: string; password: string; display_name: string }) =>
            fetchApi<AuthResponse>('/auth/register', {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        login: (data: { email: string; password: string }) =>
            fetchApi<AuthResponse>('/auth/login', {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        me: () => fetchApi<User>('/auth/me'),
    },

    projects: {
        list: (params?: { page?: number; page_size?: number; include_public?: boolean }) => {
            const searchParams = new URLSearchParams();
            if (params?.page) searchParams.set('page', String(params.page));
            if (params?.page_size) searchParams.set('page_size', String(params.page_size));
            if (params?.include_public) searchParams.set('include_public', 'true');
            const query = searchParams.toString();
            return fetchApi<{ projects: Project[]; total: number }>(`/projects${query ? `?${query}` : ''}`);
        },

        get: (id: string) => fetchApi<Project>(`/projects/${id}`),

        create: (data: { name: string; description?: string; visibility: string; source_type: string; language?: string }) =>
            fetchApi<Project>('/projects', {
                method: 'POST',
                body: JSON.stringify(data),
            }),

        update: (id: string, data: { name?: string; description?: string; visibility?: string }) =>
            fetchApi<Project>(`/projects/${id}`, {
                method: 'PUT',
                body: JSON.stringify(data),
            }),

        delete: (id: string) =>
            fetchApi<void>(`/projects/${id}`, {
                method: 'DELETE',
            }),
    },

    upload: {
        getUrl: (projectId: string) =>
            fetchApi<UploadUrlResponse>(`/projects/${projectId}/upload-url`, {
                method: 'POST',
            }),

        confirm: (projectId: string, objectKey: string) =>
            fetchApi<{ success: boolean }>(`/projects/${projectId}/upload-complete`, {
                method: 'POST',
                body: JSON.stringify({ object_key: objectKey }),
            }),

        // Direct upload to S3 (bypasses our API)
        uploadToS3: async (uploadUrl: string, file: File) => {
            const response = await fetch(uploadUrl, {
                method: 'PUT',
                body: file,
                headers: {
                    'Content-Type': 'application/zip',
                },
            });
            if (!response.ok) {
                throw new ApiError(response.status, 'Upload failed');
            }
        },
    },

    jobs: {
        create: (projectId: string, language: string, force = false) =>
            fetchApi<Job>(`/projects/${projectId}/analyze`, {
                method: 'POST',
                body: JSON.stringify({ language, force }),
            }),

        list: (projectId: string) =>
            fetchApi<{ jobs: Job[]; total: number }>(`/projects/${projectId}/jobs`),

        get: (jobId: string) => fetchApi<Job>(`/jobs/${jobId}`),
    },

    graph: {
        get: (projectId: string, maxNodes = 500) =>
            fetchApi<GraphData>(`/projects/${projectId}/graph?max_nodes=${maxNodes}`),
        insights: (projectId: string) =>
            fetchApi<GraphInsights>(`/projects/${projectId}/graph/insights`),
        drilldown: (projectId: string, params: { kind: string; id?: string; key?: string; target?: string }) => {
            const search = new URLSearchParams();
            search.set('kind', params.kind);
            if (params.id) search.set('id', params.id);
            if (params.key) search.set('key', params.key);
            if (params.target) search.set('target', params.target);
            return fetchApi<GraphInsightDrilldown>(`/projects/${projectId}/graph/insights/drilldown?${search.toString()}`);
        },
    },

    files: {
        tree: (projectId: string) =>
            fetchApi<FileTreeResponse>(`/projects/${projectId}/files/tree`),

        content: (projectId: string, filePath: string) =>
            fetchApi<FileContentResponse>(
                `/projects/${projectId}/files/content?path=${encodeURIComponent(filePath)}`
            ),
    },

    observability: {
        get: () => fetchApi<ObservabilityOverview>('/observability/overview'),
    },
};

export default api;
