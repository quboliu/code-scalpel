// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: projects

// A2：spec 已覆盖 Project（api/openapi.yaml 的 schemas/Project），但前端此处对
// source_type 等用了更窄的联合类型且被大量调用点消费；迁移为生成别名前需先在
// spec 用 enum 收窄，避免生成的宽类型级联 tsc 报错（见 docs/api/README.md 尾部路径）。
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

export interface ProjectListParams {
    page?: number;
    page_size?: number;
    include_public?: boolean;
}

export interface ProjectListResponse {
    projects: Project[];
    total: number;
    page?: number;
    page_size?: number;
}
