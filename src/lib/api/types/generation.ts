// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: generation

export interface GenerationDiagramSetSummary {
    id: string;
    name: string;
    slug: string;
    engine: string;
    version_id: string;
    version_no: number;
    version_title?: string;
}

export interface GenerationSourceJobSummary {
    id: string;
    status: 'pending' | 'processing' | 'success' | 'failed' | 'timeout';
    language: string;
    commit_hash?: string;
    completed_at?: string;
}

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
    context_plan: unknown;
    error_message?: string;
    started_at?: string;
    completed_at?: string;
    created_at: string;
    updated_at: string;
    diagram_set?: GenerationDiagramSetSummary;
    source_job?: GenerationSourceJobSummary;
}
