// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: projects

// TODO: migrate to gen type when spec aligns —— gen 的 Project source_type 仍是宽 string
// （A2：spec 已覆盖 Project，但前端此处对 source_type 等用了更窄的联合类型且被大量调用点
// 消费；迁移为生成别名前需先在 spec 用 enum 收窄，避免生成的宽类型级联 tsc 报错，见
// docs/api/README.md 尾部路径）。
export interface Project {
    id: string;
    owner_id: string;
    name: string;
    description: string;
    visibility: 'public' | 'private';
    source_type: 'git_url' | 'zip_upload';
    source_url?: string;
    language?: string;
    /** 后端返回的分析状态（'none' 表示从未分析——golden path 上传引导据此显隐）。 */
    analysis_status?: string;
    created_at: string;
    updated_at: string;
}

// TODO: migrate to gen type when spec aligns —— gen 的 JobResponse 多出 job_type / attempts
// 两个必填字段，且 status 收窄为具体状态联合类型（生成版本是宽 string），沿用手写窄化版本。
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

// TODO: migrate to gen type when spec aligns —— gen 的 SourceUnchangedConflictResponse 中
// error_code 是宽 string（仅注释 @example source_unchanged），且引用的 last_successful_job
// 依赖上面尚未迁移的 Job，先保留手写窄化版本。
export interface SourceUnchangedConflict {
    error: string;
    error_code: 'source_unchanged';
    message: string;
    current_source_id: string;
    last_successful_job?: Job;
}

// TODO: migrate to gen type when spec aligns —— listProjects 的生成 query 参数不含
// include_public（spec 尚未声明该查询参数），先保留手写版本。
export interface ProjectListParams {
    page?: number;
    page_size?: number;
    include_public?: boolean;
}

// TODO: migrate to gen type when spec aligns —— gen 命名为 ProjectList，page/page_size 为
// 必填且内嵌宽 Project；本类型依赖上面尚未迁移的窄化 Project，先保留手写版本。
export interface ProjectListResponse {
    projects: Project[];
    total: number;
    page?: number;
    page_size?: number;
}
