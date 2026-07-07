// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: space
import type { components } from '@/lib/api-types.gen';

// TODO(codegen): 对应 gen SpaceNode；gen 的 type/file_kind 为 string（非窄化字面量枚举），
// 且多出 size 字段（本类型未消费），保留手写窄化枚举版本。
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
// TODO(codegen): 对应 gen SpaceMyFileItem（schema 名不同）；file_kind 保留窄化字面量联合，保留手写。
export interface SpaceFileItem {
    id: string;
    project_id: string;
    project_name: string;
    path: string;
    name: string;
    file_kind: 'markdown' | 'csv' | 'graphviz' | 'drawio' | 'excalidraw' | 'd2' | 'image' | 'svg' | 'unknown';
    updated_at: string;
}

// TODO(codegen): 对应 gen SpaceListMyFilesResponse（schema 名不同）；items 依赖上方保留手写的 SpaceFileItem，保留手写。
export interface SpaceMyFilesResult {
    items: SpaceFileItem[];
    total: number;
    page: number;
    page_size: number;
}

// TODO(codegen): 对应 gen SpaceTreeResponse；root 依赖上方保留手写的窄化 SpaceNode，保留手写。
export interface SpaceTreeResponse {
    root: SpaceNode;
    total_files: number;
    total_dirs: number;
}

// TODO(codegen): 对应 gen SpaceItemResponse；gen file_kind/storage_backend/source_kind 为 string
// （非窄化字面量），多处调用点（SpaceShell.tsx、spaceStore.ts）依赖窄化 file_kind 做字面量赋值，
// 直接别名会触发 "string 不可赋给字面量联合" 编译错误；gen 还多出 parent_id/metadata/
// source_session_id/source_job_id/source_commit_hash 字段，手写侧多出 size_bytes。保留手写。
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

export type SpaceRevision = components['schemas']['SpaceRevisionResponse'];

// TODO(codegen): 对应 gen SpaceContentResponse；gen 版本内嵌 gen SpaceItemResponse（file_kind 为
// string），而 api/domains/space.ts 的 createItem/mkdir/upload 等调用点依赖窄化 SpaceItem，
// 直接别名触发 use-space-file.ts / spaceStore.ts 处 "string 不可赋给字面量联合" 编译错误。保留手写。
export interface SpaceContentResponse {
    item: SpaceItem;
    revision?: SpaceRevision;
    content: string;
    encoding: string;
    size: number;
    line_count: number;
    is_binary: boolean;
}

export type SpaceProfileStatus = components['schemas']['SpaceProfileStatusResponse'];

export type SpaceProfileCardResponse = components['schemas']['SpaceProfileCardResponse'];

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
