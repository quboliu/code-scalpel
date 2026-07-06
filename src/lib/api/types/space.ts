// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: space

export interface SpaceNode {
    id?: string;
    name: string;
    path: string;
    type: 'file' | 'directory';
    file_kind?: 'markdown' | 'csv' | 'graphviz' | 'drawio' | 'excalidraw' | 'd2' | 'image' | 'svg' | 'unknown';
    locale?: string;
    children?: SpaceNode[];
}

/**
 * Phase C1（只读汇聚）：跨项目 Space 文件条目，来自 GET /space/my-files。
 * task 202606012100-phase-c-aggregation。
 */
export interface SpaceFileItem {
    id: string;
    project_id: string;
    project_name: string;
    path: string;
    name: string;
    file_kind: 'markdown' | 'csv' | 'graphviz' | 'drawio' | 'excalidraw' | 'd2' | 'image' | 'svg' | 'unknown';
    updated_at: string;
}

export interface SpaceMyFilesResult {
    items: SpaceFileItem[];
    total: number;
    page: number;
    page_size: number;
}

export interface SpaceTreeResponse {
    root: SpaceNode;
    total_files: number;
    total_dirs: number;
}

export interface SpaceItem {
    id: string;
    project_id: string;
    path: string;
    name: string;
    item_type: 'file' | 'directory';
    file_kind: 'markdown' | 'csv' | 'graphviz' | 'drawio' | 'excalidraw' | 'd2' | 'image' | 'svg' | 'unknown';
    mime_type?: string;
    extension?: string;
    storage_backend: 'inline' | 'object';
    current_revision_id?: string;
    source_kind: 'manual' | 'upload' | 'generated' | 'system';
    profile_role?: string;
    profile_group_id?: string;
    locale?: string;
    visibility: 'project' | 'private';
    size_bytes?: number;
    created_at: string;
    updated_at: string;
}

export interface SpaceRevision {
    id: string;
    item_id: string;
    version_no: number;
    size_bytes: number;
    checksum_sha256: string;
    encoding: string;
    change_summary?: string;
    created_by: string;
    created_at: string;
}

export interface SpaceContentResponse {
    item: SpaceItem;
    revision?: SpaceRevision;
    content: string;
    encoding: string;
    size: number;
    line_count: number;
    is_binary: boolean;
}

export interface SpaceProfileStatus {
    project_id: string;
    profile_group_id?: string;
    status: 'missing' | 'queued' | 'generating' | 'ready' | 'failed' | string;
    translation_status: 'missing' | 'stale' | 'fresh' | string;
    zh_item_id?: string;
    en_item_id?: string;
    zh_revision_id?: string;
    en_revision_id?: string;
    latest_session_id?: string;
    latest_source_job_id?: string;
    latest_commit_hash?: string;
    error_message?: string;
    generated_at?: string;
    updated_at?: string;
    is_stale?: boolean;
    can_retry?: boolean;
    last_phase?: string;
    last_error?: string;
}

export interface SpaceProfileCardResponse {
    status: SpaceProfileStatus;
    found: boolean;
    item?: SpaceItem;
    content?: SpaceContentResponse;
}

export interface SpaceProfileTriggerResponse {
    status: SpaceProfileStatus;
    triggered: boolean;
    sessions: Array<{
        language: string;
        profile_job_id?: string;
        session_id?: string;
        status: string;
        message?: string;
    }>;
    message: string;
}
