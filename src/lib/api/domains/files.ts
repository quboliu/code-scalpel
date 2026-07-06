import { fetchApi } from '../_client'
import type { FileContentResponse, FileTreeResponse } from '../types'

export const filesApi = {
    tree: (projectId: string) =>
        fetchApi<FileTreeResponse>(`/projects/${projectId}/files/tree`),

    content: (projectId: string, filePath: string) =>
        fetchApi<FileContentResponse>(
            `/projects/${projectId}/files/content?path=${encodeURIComponent(filePath)}`
        ),
}
