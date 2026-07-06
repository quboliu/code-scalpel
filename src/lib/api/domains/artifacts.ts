import { fetchApi, fetchApiBlob } from '../_client'
import type { Artifact, ArtifactContentResponse, ArtifactFeedback, ArtifactLineageResponse, ArtifactProductStatusResponse, ArtifactReportResponse, ArtifactRunsResponse, ArtifactTrackRun, GenerationRun } from '../types'

export const artifactsApi = {
    list: (projectId: string, params?: { page?: number; page_size?: number }) => {
        const searchParams = new URLSearchParams();
        if (params?.page) searchParams.set('page', String(params.page));
        if (params?.page_size) searchParams.set('page_size', String(params.page_size));
        const query = searchParams.toString();
        return fetchApi<{ artifacts: Artifact[]; total: number; page: number; page_size: number }>(
            `/projects/${projectId}/artifacts${query ? `?${query}` : ''}`
        );
    },

    get: (artifactId: string) => fetchApi<Artifact>(`/artifacts/${artifactId}`),

    getLineage: (artifactId: string) =>
        fetchApi<ArtifactLineageResponse>(`/artifacts/${artifactId}/lineage`),

    getContent: (artifactId: string) =>
        fetchApi<ArtifactContentResponse>(`/artifacts/${artifactId}/content`),

    download: (artifactId: string) =>
        fetchApiBlob(`/artifacts/${artifactId}/download`),

    getReport: (artifactId: string) =>
        fetchApi<ArtifactReportResponse>(`/artifacts/${artifactId}/report`),

    downloadReport: (artifactId: string) =>
        fetchApiBlob(`/artifacts/${artifactId}/report/download`),

    listFeedback: (artifactId: string) =>
        fetchApi<{ feedback: ArtifactFeedback[]; total: number }>(`/artifacts/${artifactId}/feedback`),

    createFeedback: (artifactId: string, data: {
        feedback_type: ArtifactFeedback['feedback_type'];
        rating?: number;
        comment?: string;
    }) =>
        fetchApi<ArtifactFeedback>(`/artifacts/${artifactId}/feedback`, {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    createRevision: (artifactId: string, data?: { comment?: string }) =>
        fetchApi<GenerationRun>(`/artifacts/${artifactId}/revisions`, {
            method: 'POST',
            body: JSON.stringify(data || {}),
        }),

    runs: (projectId: string, analysisVersion?: string) => {
        const searchParams = new URLSearchParams({ view: 'runs' });
        if (analysisVersion) searchParams.set('analysis_version', analysisVersion);
        return fetchApi<ArtifactRunsResponse>(`/projects/${projectId}/artifacts?${searchParams.toString()}`);
    },
    status: (projectId: string) =>
        fetchApi<ArtifactProductStatusResponse>(`/projects/${projectId}/artifacts/status`),
    rerunTrack: (projectId: string, track: string) =>
        fetchApi<{ dispatched: boolean; run: ArtifactTrackRun }>(`/projects/${projectId}/artifacts/tracks/${track}/rerun`, {
            method: 'POST',
        }),
}
