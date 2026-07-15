// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: generation
import type { ResolvedParadigmReference } from './paradigms';

export interface GenerationContextPlan {
    resolved_references?: ResolvedParadigmReference[];
    [key: string]: unknown;
}

// TODO: migrate to gen type when spec aligns —— gen 的 GenerationDiagramSetSummary 中
// slug 为可选（手写为必填），且被下方 GenerationRun 依赖，先保留手写版本。
export interface GenerationDiagramSetSummary {
    id: string;
    name: string;
    slug: string;
    engine: string;
    version_id: string;
    version_no: number;
    version_title?: string;
}

// TODO: migrate to gen type when spec aligns —— gen 的 status 为宽 string，手写窄化为具体状态
// 联合类型且被下方 GenerationRun 依赖，先保留手写版本。
export interface GenerationSourceJobSummary {
    id: string;
    status: 'pending' | 'processing' | 'success' | 'failed' | 'timeout';
    language: string;
    commit_hash?: string;
    completed_at?: string;
}

// TODO: migrate to gen type when spec aligns —— gen 的 GenerationRunResponse.status 为宽
// string，而本类型的 status 联合类型被 _components.tsx 的 switch/比较窄化消费
// （getGenerationStatusIcon / canCancelRun / canRetryRun）；且内嵌上方两个尚未迁移的
// summary 类型，先保留手写版本。
export interface GenerationRun {
    id: string;
    project_id: string;
    requested_by: string;
    mode: 'document' | 'diagram';
    target_kind: string;
    status: 'pending' | 'planning' | 'running' | 'validating' | 'success' | 'failed' | 'cancelled';
    diagram_set_id: string;
    diagram_set_version_id: string;
    reference_document_ids?: string[];
    source_job_id?: string;
    source_fingerprint: string;
    model_provider?: string;
    model_name?: string;
    output_language: 'zh' | 'en';
    request_config: unknown;
    context_plan: GenerationContextPlan;
    error_message?: string;
    started_at?: string;
    completed_at?: string;
    created_at: string;
    updated_at: string;
    diagram_set?: GenerationDiagramSetSummary;
    source_job?: GenerationSourceJobSummary;
}
