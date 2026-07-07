// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: diagram-paradigms
import type { components } from '@/lib/api-types.gen';

// ---------- 图范式（Diagram Paradigm）类型 ----------
// task 202606012100-phase-c-aggregation：Slice 2 后端 API 对应类型
// TODO(diagram-paradigm S2b/S3): 绑定/消费 UI 组件留 S2b/S3 补充
export type DiagramParadigmVersion = components['schemas']['DiagramParadigmVersionResponse'];

// TODO(codegen): 对应 gen DiagramParadigmTemplateResponse；gen 缺少 forked_from_id/
// forked_from_version_id 字段，且 visibility/status 为 string（非窄化字面量），保留手写。
export interface DiagramParadigmTemplate {
    id: string;
    slug: string;
    name: string;
    description?: string;
    /** engine 必填（engine-bound 硬维度，ADR 0014 §一） */
    engine: string;
    visibility: 'private' | 'public';
    owner_id?: string;
    default_version_id?: string;
    published_version_id?: string | null;
    forked_from_id?: string | null;
    forked_from_version_id?: string | null;
    status: 'active' | 'draft' | 'archived';
    created_at: string;
    updated_at: string;
}

// TODO(codegen): 对应 gen DiagramParadigmListItemResponse；gen 同样缺少 forked_from_id/
// forked_from_version_id 字段，保留手写。
export interface DiagramParadigmListItem {
    id: string;
    slug: string;
    name: string;
    description?: string;
    engine: string;
    visibility: string;
    owner_id?: string;
    default_version_id?: string;
    published_version_id?: string | null;
    forked_from_id?: string | null;
    forked_from_version_id?: string | null;
    status: string;
    default_version?: DiagramParadigmVersion;
    versions_count: number;
    created_at: string;
    updated_at: string;
}

// TODO(codegen): 对应 gen DiagramParadigmDetailResponse；因 template 依赖上方保留手写的
// DiagramParadigmTemplate（gen 版本缺 forked_from_* 字段），保留手写。
export interface DiagramParadigmDetail {
    template: DiagramParadigmTemplate;
    versions: DiagramParadigmVersion[];
}

// TODO(codegen): 对应 gen DiagramParadigmDistillRequest；gen target_template_id 允许
// `| null`（手写侧仅 `| undefined`），保留手写以维持窄化写法。
export interface DiagramParadigmDistillRequest {
    /** 目标引擎（必填，所有 source_diagram_ids 须同此引擎）*/
    engine: string;
    source_diagram_ids: string[];
    target_template_id?: string;
    goal?: string;
    name?: string;
}

// TODO(codegen): 对应 gen DiagramParadigmDistillResponse；template 依赖上方保留手写的
// DiagramParadigmTemplate，保留手写。
export interface DiagramParadigmDistillResponse {
    template: DiagramParadigmTemplate;
    version: DiagramParadigmVersion;
    candidate_markdown: string;
    created_template: boolean;
    notice: string;
}

/** DiagramSet↔图范式 绑定状态（ADR 0014 §一 §6，Slice 3）。 */
// TODO(codegen): 未找到对应 gen schema（绑定态接口尚未纳入 openapi），保留手写。
export interface DiagramParadigmBindingResponse {
    /** 是否已绑定 */
    bound: boolean;
    /** 当前绑定版本 ID（bound=false 时为空）*/
    bound_version_id?: string;
    /** 绑定的图范式头表（bound=false 时为空）*/
    template?: DiagramParadigmTemplate;
    /** 绑定的版本详情（bound=false 时为空）*/
    version?: DiagramParadigmVersion;
    /** 是否有更新的默认版本可升级 */
    can_upgrade: boolean;
    /**
     * 借用（Reference）的上游 public 图范式已撤回（unpublish）或删除，
     * 当前停留在 body 快照。true 时 template/version 取自快照、can_upgrade 恒 false。
     * task 202606021800-market-reference。
     */
    upstream_withdrawn?: boolean;
    /** 快照停留的版本号（upstream_withdrawn=true 时有值）*/
    snapshot_version_no?: number;
}
