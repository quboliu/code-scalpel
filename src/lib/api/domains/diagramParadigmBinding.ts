import { fetchApi } from '../_client'
import type { DiagramParadigmBindingResponse } from '../types'

// ---------- DiagramSet↔图范式 绑定 API（ADR 0014 §一 §6，Slice 3）----------
export const diagramParadigmBindingApi = {
    /** GET /diagrams/:id/paradigm — 查询当前绑定状态 */
    get: (diagramSetId: string) =>
        fetchApi<DiagramParadigmBindingResponse>(`/diagrams/${diagramSetId}/paradigm`),

    /**
     * PUT /diagrams/:id/paradigm — 设置或解绑。
     * paradigm_version_id 为 null / undefined 时解绑。
     * 引擎不一致时后端返回 400。
     */
    set: (diagramSetId: string, paradigmVersionId: string | null) =>
        fetchApi<DiagramParadigmBindingResponse>(`/diagrams/${diagramSetId}/paradigm`, {
            method: 'PUT',
            body: JSON.stringify({ paradigm_version_id: paradigmVersionId }),
        }),

    /** POST /diagrams/:id/paradigm/upgrade — 升级绑定到默认版本 */
    upgrade: (diagramSetId: string) =>
        fetchApi<DiagramParadigmBindingResponse>(`/diagrams/${diagramSetId}/paradigm/upgrade`, {
            method: 'POST',
        }),
}
