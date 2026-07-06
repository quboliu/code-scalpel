import { fetchApi } from '../_client'
import type { DiagramParadigmDetail, DiagramParadigmDistillRequest, DiagramParadigmDistillResponse, DiagramParadigmListItem } from '../types'

// ---------- 图范式（Diagram Paradigm）API ----------
// task 202606012100-phase-c-aggregation：Slice 2 后端 + Slice 3 绑定/消费
export const diagramParadigmsApi = {
    /**
     * 列出用户可见的图范式（system + 自己的）。
     * engine 可选过滤：只返回指定引擎的图范式（@图范式 选择器用）。
     */
    list: (opts?: { engine?: string }) => {
        const params = opts?.engine ? `?engine=${encodeURIComponent(opts.engine)}` : ''
        return fetchApi<{ paradigms: DiagramParadigmListItem[]; total: number }>(`/diagram-paradigms${params}`)
    },

    get: (id: string) =>
        fetchApi<DiagramParadigmDetail>(`/diagram-paradigms/${id}`),

    create: (data: {
        name: string;
        slug?: string;
        description?: string;
        /** engine 必填（engine-bound 硬维度）*/
        engine: string;
        body_markdown?: string;
    }) =>
        fetchApi<DiagramParadigmDetail>('/diagram-paradigms', {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    createVersion: (id: string, data: { body_markdown?: string; set_default?: boolean }) =>
        fetchApi<DiagramParadigmDetail>(`/diagram-paradigms/${id}/versions`, {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    setDefaultVersion: (id: string, versionId: string) =>
        fetchApi<DiagramParadigmDetail>(`/diagram-paradigms/${id}/default-version`, {
            method: 'POST',
            body: JSON.stringify({ version_id: versionId }),
        }),

    publish: (id: string) =>
        fetchApi<DiagramParadigmDetail>(`/diagram-paradigms/${id}/publish`, {
            method: 'POST',
        }),

    unpublish: (id: string) =>
        fetchApi<DiagramParadigmDetail>(`/diagram-paradigms/${id}/unpublish`, {
            method: 'POST',
        }),

    archive: (id: string) =>
        fetchApi<void>(`/diagram-paradigms/${id}/archive`, { method: 'POST' }),

    /** 蒸馏：source_diagram_ids 所有图必须与 engine 同引擎（硬校验）。*/
    distill: (data: DiagramParadigmDistillRequest) =>
        fetchApi<DiagramParadigmDistillResponse>('/diagram-paradigms/distill', {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    /**
     * Fork 一个 public/system 图范式到当前用户（ADR 0014 §一 §3，Slice 4）。
     * 只允许 fork public/system；非 public 返回 404；重复 fork 返回 409。
     * 成功后返回新建的 owned private 图范式详情。
     */
    fork: (id: string) =>
        fetchApi<DiagramParadigmDetail>(`/diagram-paradigms/${id}/fork`, {
            method: 'POST',
        }),
}
