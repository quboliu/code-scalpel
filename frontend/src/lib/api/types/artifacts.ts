// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: artifacts
import type { components } from '@/lib/api-types.gen';
import type { GenerationRun } from './generation';

export type WorkflowStep = components['schemas']['ArtifactReportWorkflowStep'];

// TODO(codegen): 对应 gen ArtifactRunSummary；gen status/mode 为 string，
// 手写侧引用 GenerationRun['status']/['mode'] 窄化字面量联合，被
// codesets/[id]/artifacts/[artifactId]/page.tsx 的 getTranslatedRunStatus 依赖，保留手写。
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

// TODO(codegen): 对应 gen ArtifactResponse；因 run 依赖上方保留手写的 ArtifactRunSummary
// （窄化 status/mode），保留手写。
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

// TODO(codegen): 对应 gen ArtifactLineageResponse；因 artifacts 依赖上方保留手写的 Artifact
// （避免与 gen 内嵌 ArtifactResponse 的 run.status 宽化字符串产生同名不一致），保留手写。
export interface ArtifactLineageResponse {
    selected_artifact_id: string;
    root_artifact_id: string;
    artifacts: Artifact[];
    total: number;
}

export type ArtifactContentResponse = components['schemas']['ArtifactContentResponse'];

// TODO(codegen): 对应 gen ArtifactFeedbackResponse；gen feedback_type 为 string，手写侧窄化
// 字面量联合被 artifacts/[artifactId]/page.tsx 的反馈表单 useState/<select> 依赖，保留手写。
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

export type ArtifactReportDataSource = components['schemas']['ArtifactReportDataSource'];

export type ArtifactReportContextItem = components['schemas']['ArtifactReportContextItem'];

export type ArtifactReportEvidenceFile = components['schemas']['ArtifactReportEvidenceFile'];

export type ArtifactReportEvidenceCoverage = components['schemas']['ArtifactReportEvidenceCoverage'];

export type ArtifactReportResponse = components['schemas']['ArtifactReportResponse'];

export type ArtifactTrackRun = components['schemas']['ArtifactTrackRunResponse'];

export type ArtifactRunsResponse = components['schemas']['ArtifactRunsResponse'];

export type ArtifactProductStatusItem = components['schemas']['ArtifactProductStatusItemResponse'];

export type ArtifactProductStatusResponse = components['schemas']['ArtifactProductStatusResponse'];
