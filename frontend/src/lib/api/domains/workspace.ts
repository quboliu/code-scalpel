import { fetchApi } from '../_client'
import type { DiagramSetBinding } from '../types'

export const workspaceApi = {
    listDiagramSetBindings: (projectId: string) =>
        fetchApi<{ bindings: DiagramSetBinding[]; total: number }>(`/projects/${projectId}/workspace/diagram-sets`),

    bindDiagramSet: (projectId: string, diagramSetId: string) =>
        fetchApi<{ id: string }>(`/projects/${projectId}/workspace/diagram-sets`, {
            method: 'POST',
            body: JSON.stringify({ diagram_set_id: diagramSetId }),
        }),

    unbindDiagramSet: (projectId: string, bindingId: string) =>
        fetchApi<void>(`/projects/${projectId}/workspace/diagram-sets/${bindingId}`, {
            method: 'DELETE',
        }),
}
