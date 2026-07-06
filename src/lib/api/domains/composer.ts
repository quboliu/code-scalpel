import { fetchApi } from '../_client'
import type { CatalogEntitiesResponse, DiagramParadigmListItem, DiagramSetDetail, DocCreationTemplateVersion, DocumentItem, FileNode, FileTreeResponse, Project, Skill } from '../types'

// ---------- 对话 Composer（@ 引用 / 命令）候选 + 命令 API ----------
// ADR 0015 + task 202606030216-composer-mention-slash 03-design.md §A.3 / §A.4。
//
// 候选端点统一约定：`?q=&page_size=`，各 kind 的 fetcher 明确传入可见范围。
// 默认仍以 scope=mine 坐实 Fork-first；Cody 的 diagram_set 额外拉
// source_kind=builtin 的平台内置资源，file 走当前用户拥有的 Space markdown。
// Track B（后端）正为各端点补 `q` / scope 过滤；前端按契约直接编码，老后端忽略
// 未知 query 参数也不破坏（加法式兼容）。

export const composerApi = {
    /**
     * codeset 候选 → GET /projects?q=&page_size=&scope=mine。
     * projects 列表返回 `{projects:[...]}`，这里归一到 {items}。
     */
    candidatesCodeset: (params: { q?: string; page_size?: number }) => {
        const qs = new URLSearchParams()
        if (params.q) qs.set('q', params.q)
        if (params.page_size) qs.set('page_size', String(params.page_size))
        qs.set('scope', 'mine')
        const query = qs.toString() ? `?${qs.toString()}` : ''
        return fetchApi<{ projects: Project[]; total: number }>(`/projects${query}`)
    },

    /** diagram_set 候选 → GET /diagrams?q=&engine=&page_size=&scope=&source_kind=。已支持 q + scope。 */
    candidatesDiagramSet: (params: {
        q?: string
        engine?: string
        page_size?: number
        scope?: 'mine' | 'public'
        source_kind?: 'builtin' | 'user' | 'ai_generated'
    }) => {
        const qs = new URLSearchParams()
        if (params.q) qs.set('q', params.q)
        if (params.engine) qs.set('engine', params.engine)
        if (params.page_size) qs.set('page_size', String(params.page_size))
        if (params.source_kind) qs.set('source_kind', params.source_kind)
        qs.set('scope', params.scope ?? 'mine')
        const query = qs.toString() ? `?${qs.toString()}` : ''
        return fetchApi<{ items: DiagramSetDetail[]; total: number }>(`/diagrams${query}`)
    },

    /**
     * document 候选 → GET /documents?q=&page_size=&scope=mine。
     * Track B 在此端点补 `q`；返回 `{documents:[...]}`，归一到 {items}。
     */
    candidatesDocument: (params: { q?: string; page_size?: number }) => {
        const qs = new URLSearchParams()
        if (params.q) qs.set('q', params.q)
        if (params.page_size) qs.set('page_size', String(params.page_size))
        qs.set('scope', 'mine')
        const query = qs.toString() ? `?${qs.toString()}` : ''
        return fetchApi<{ documents: DocumentItem[]; total: number }>(`/documents${query}`)
    },

    /**
     * writing_paradigm 候选 → GET /doc-creation/templates?q=&page_size=&scope=mine。
     * Track B 在此端点补 `q`；返回 `{templates:[...]}`，归一到 {items}。
     */
    candidatesWritingParadigm: (params: { q?: string; page_size?: number }) => {
        const qs = new URLSearchParams()
        if (params.q) qs.set('q', params.q)
        if (params.page_size) qs.set('page_size', String(params.page_size))
        qs.set('scope', 'mine')
        const query = qs.toString() ? `?${qs.toString()}` : ''
        return fetchApi<{ templates: DocCreationTemplateVersion[]; total: number }>(
            `/doc-creation/templates${query}`,
        )
    },

    /**
     * diagram_paradigm 候选 → GET /diagram-paradigms?engine=&q=&page_size=&scope=mine。
     * Track B 在此端点补 `q`（已支持 engine）；返回 `{paradigms:[...]}`。
     */
    candidatesDiagramParadigm: (params: { q?: string; engine?: string; page_size?: number }) => {
        const qs = new URLSearchParams()
        if (params.q) qs.set('q', params.q)
        if (params.engine) qs.set('engine', params.engine)
        if (params.page_size) qs.set('page_size', String(params.page_size))
        qs.set('scope', 'mine')
        const query = qs.toString() ? `?${qs.toString()}` : ''
        return fetchApi<{ paradigms: DiagramParadigmListItem[]; total: number }>(
            `/diagram-paradigms${query}`,
        )
    },

    /**
     * symbol 候选（codeset 内代码符号）→ 复用 graph catalog
     * GET /projects/:id/graph/catalog?type=&search=&page_size=。
     * 切片 5：无需后端新端点；catalog 已支持 `search` 模糊匹配，返回
     * `{items:[{element_id,name,qualified_name,file,start_line}]}`。
     * `type` 默认取 Function（最常被 @ 的符号类型）；caller 可覆盖。
     */
    candidatesSymbol: (params: { projectId: string; q?: string; type?: string; page_size?: number }) => {
        const search = new URLSearchParams()
        search.set('type', params.type || 'Function')
        if (params.q) search.set('search', params.q)
        if (params.page_size) search.set('page_size', String(params.page_size))
        return fetchApi<CatalogEntitiesResponse>(
            `/projects/${params.projectId}/graph/catalog?${search.toString()}`,
        )
    },

    /**
     * file 候选（codeset 内文件）→ 复用 GET /projects/:id/files/tree。
     * 切片 5：无需后端新端点；前端把 FileNode 树拍平为文件列表，按 path
     * 子串过滤 + 截取 page_size。
     */
    candidatesFile: (params: { projectId: string; q?: string; page_size?: number }) => {
        return fetchApi<FileTreeResponse>(`/projects/${params.projectId}/files/tree`).then((res) => {
            const files: { path: string; name: string }[] = []
            const walk = (node: FileNode) => {
                if (node.type === 'file') {
                    const name = node.path.split('/').pop() || node.path
                    files.push({ path: node.path, name })
                }
                node.children?.forEach(walk)
            }
            if (res.root) walk(res.root)
            const q = (params.q ?? '').toLowerCase()
            const filtered = q ? files.filter((f) => f.path.toLowerCase().includes(q)) : files
            return filtered.slice(0, params.page_size ?? 20)
        })
    },

    /**
     * `/` 领域命令来源 → GET /agent/skills?target_type=<draw|document|codeset>&engine=&scope=available。
     * Track B 在 ListSkills 上补 target_type / engine / scope 过滤（按 §A.4）。
     * 返回 `{skills:[...]}`，与既有 listSkills 同形。
     */
    skillCommands: (params: { target_type: string; engine?: string; scope?: string }) => {
        const qs = new URLSearchParams()
        qs.set('target_type', params.target_type)
        if (params.engine) qs.set('engine', params.engine)
        qs.set('scope', params.scope ?? 'available')
        return fetchApi<{ skills: Skill[] }>(`/agent/skills?${qs.toString()}`)
    },
}
