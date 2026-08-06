import { fetchApi } from '../_client'
import type { GenerationRun, ParadigmReference } from '../types'

export const generationApi = {
    // task 202605191058: template_id / template_version_id → diagram_set_id /
    // diagram_set_version_id; reference_document_ids attaches 0~5 documents
    // as supplementary prompt context (D3 model).
    create: (projectId: string, data: {
        mode: 'document' | 'diagram';
        target_kind: string;
        diagram_set_id: string;
        diagram_set_version_id: string;
        reference_document_ids?: string[];
        source_job_id?: string;
        output_language?: 'zh' | 'en';
        model_provider?: string;
        model_name?: string;
        request_config?: unknown;
        paradigm_references?: ParadigmReference[];
    }) =>
        fetchApi<GenerationRun>(`/projects/${projectId}/generation/runs`, {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    list: (projectId: string) =>
        fetchApi<{ runs: GenerationRun[]; total: number }>(`/projects/${projectId}/generation/runs`),

    get: (runId: string) => fetchApi<GenerationRun>(`/generation/runs/${runId}`),

    cancel: (runId: string) =>
        fetchApi<GenerationRun>(`/generation/runs/${runId}/cancel`, {
            method: 'POST',
        }),

    retry: (runId: string) =>
        fetchApi<GenerationRun>(`/generation/runs/${runId}/retry`, {
            method: 'POST',
        }),
}
