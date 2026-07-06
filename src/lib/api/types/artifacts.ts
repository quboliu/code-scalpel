// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: artifacts
import type { GenerationRun } from './generation';

export interface WorkflowStep {
    key: string;
    label: string;
    status: 'running' | 'success' | 'failed' | 'skipped' | string;
    started_at?: string;
    completed_at?: string;
    duration_ms: number;
    error?: string;
    meta?: Record<string, unknown>;
}

export interface ArtifactRunSummary {
    id: string;
    status: GenerationRun['status'];
    mode: GenerationRun['mode'];
    target_kind: string;
    diagram_set_id: string;
    diagram_set_name: string;
    diagram_set_slug: string;
    diagram_set_version_id: string;
    diagram_set_version_no: number;
    diagram_set_title?: string;
    completed_at?: string;
}

export interface Artifact {
    id: string;
    generation_run_id: string;
    project_id: string;
    artifact_type: string;
    engine: string;
    title: string;
    summary?: string;
    status: string;
    object_key?: string;
    preview_text?: string;
    rendered_meta: unknown;
    version_no: number;
    parent_artifact_id?: string;
    created_by: string;
    created_at: string;
    updated_at: string;
    run?: ArtifactRunSummary;
}

export interface ArtifactLineageResponse {
    selected_artifact_id: string;
    root_artifact_id: string;
    artifacts: Artifact[];
    total: number;
}

export interface ArtifactContentResponse {
    artifact_id: string;
    storage: 'inline' | 's3';
    inline_content?: string;
    object_key?: string;
}

export interface ArtifactFeedback {
    id: string;
    generation_run_id: string;
    artifact_id: string;
    user_id: string;
    user_display_name?: string;
    rating?: number;
    feedback_type: 'useful' | 'inaccurate' | 'incomplete' | 'broken_format' | 'needs_revision';
    comment?: string;
    created_at: string;
}

export interface ArtifactReportDataSource {
    key: string;
    label: string;
    description?: string;
}

export interface ArtifactReportContextItem {
    source_type: string;
    source_key: string;
    title?: string;
    score?: number;
    order_no: number;
}

export interface ArtifactReportEvidenceFile {
    file_path: string;
    title?: string;
    reason?: string;
    start_line?: number;
    end_line?: number;
    score?: number;
    source_kinds?: string[];
    excerpt?: string;
    is_truncated?: boolean;
}

export interface ArtifactReportEvidenceCoverage {
    enabled: boolean;
    candidate_hits: number;
    snippet_count: number;
    files: ArtifactReportEvidenceFile[];
}

export interface ArtifactReportResponse {
    artifact_id: string;
    generation_run_id: string;
    filename: string;
    markdown: string;
    data_sources: ArtifactReportDataSource[];
    context_items: ArtifactReportContextItem[];
    evidence_coverage: ArtifactReportEvidenceCoverage;
    workflow_steps: WorkflowStep[];
    generated_at: string;
    parent_artifact_id?: string;
    version_no: number;
}

export interface ArtifactTrackRun {
    id: string;
    project_id: string;
    analysis_version: string;
    track: 'enrich' | 'lexicon' | 'profile' | 'diagram' | string;
    status: 'pending' | 'running' | 'succeeded' | 'failed' | 'skipped' | string;
    attempt: number;
    error_message?: string;
    space_item_id?: string;
    lexicon_term_count?: number;
    artifact_meta: Record<string, unknown>;
    started_at?: string;
    finished_at?: string;
    updated_at: string;
}

export interface ArtifactRunsResponse {
    project_id: string;
    analysis_version?: string;
    overall_status: 'pending' | 'running' | 'succeeded' | 'failed' | 'partial' | string;
    tracks: ArtifactTrackRun[];
}

export interface ArtifactProductStatusItem {
    key: 'knowledge_graph' | 'profile' | 'lexicon' | 'diagram' | string;
    label: string;
    status: 'missing' | 'generating' | 'success' | 'failed' | string;
    status_label: string;
    detail?: string;
    error_message?: string;
    track?: string;
    run_status?: string;
    graph_version?: string;
    layout_version?: string;
    analysis_job_id?: string;
    analysis_version?: string;
    can_rerun: boolean;
    updated_at?: string;
    run?: ArtifactTrackRun;
}

export interface ArtifactProductStatusResponse {
    project_id: string;
    items: ArtifactProductStatusItem[];
    updated_at: string;
}
