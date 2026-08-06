import { fetchApi } from '../_client'
import type { CodeAnnotation, CodeAnnotationCreateRequest, CodeAnnotationListResponse, CodeAnnotationUpdateRequest } from '../types'

export const codeAnnotationsApi = {
    list: (projectId: string, filePath?: string) => {
        const query = filePath ? `?file_path=${encodeURIComponent(filePath)}` : '';
        return fetchApi<CodeAnnotationListResponse>(`/projects/${projectId}/code-annotations${query}`);
    },
    create: (projectId: string, data: CodeAnnotationCreateRequest) =>
        fetchApi<CodeAnnotation>(`/projects/${projectId}/code-annotations`, {
            method: 'POST',
            body: JSON.stringify(data),
        }),
    update: (projectId: string, annotationId: string, data: CodeAnnotationUpdateRequest) =>
        fetchApi<CodeAnnotation>(`/projects/${projectId}/code-annotations/${annotationId}`, {
            method: 'PATCH',
            body: JSON.stringify(data),
        }),
    remove: (projectId: string, annotationId: string) =>
        fetchApi<{ success: boolean }>(`/projects/${projectId}/code-annotations/${annotationId}`, {
            method: 'DELETE',
        }),
}
