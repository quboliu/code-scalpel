import { fetchApi, resolveApiBase, ApiError } from '../_client'
import { parseSseStream } from '@/lib/sse'
import type { ComposerReference, ComposerCommand } from '@/components/composer/types'
import type { AgentConfigResponse, AgentMemoryEntry, AgentNode, AgentSession, AgentSessionStart, AgentStep, AgentStrategyDetail, BindingDetail, MemoryKind, MemoryScope, MemorySource, ProviderBindingsResponse, ProvidersResponse, RuntimeEmbeddingConfigPatch, RuntimeGenerationConfigPatch, Skill, ToolInfo, ToolMeta, ToolRoutesResponse } from '../types'

export const agentApi = {
    analyze: (projectId: string, data: { strategy: string; options?: Record<string, string> }) =>
        fetchApi<AgentSessionStart>(`/projects/${projectId}/agent/analyze`, {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    // ADR 0015 切片 4：code-agent 接入共享 Composer。
    // 结构化 @ 引用 + arm 的 / 命令为加法字段，老调用（仅 query）行为不变。
    // 线上形状对齐冻结契约（03 §A.2）：references:[{kind,id,label}]、command:{skill_slug,builtin}。
    ask: (
        projectId: string,
        data: {
            query: string
            options?: Record<string, string>
            references?: ComposerReference[]
            command?: ComposerCommand
            // ADR 0016 §五：客户端 mint 的真 UUID 会话身份（仿 Draw）。带上则后端开启
            // 跨轮记忆；缺省则单轮（零回归）。
            conversationId?: string
        },
    ) => {
        const body: Record<string, unknown> = { query: data.query }
        if (data.options) body.options = data.options
        if (data.references && data.references.length) {
            body.references = data.references.map((r) => ({ kind: r.kind, id: r.id, label: r.label }))
        }
        if (data.command) {
            const cmd: Record<string, string> = {}
            if (data.command.skillSlug) cmd.skill_slug = data.command.skillSlug
            if (data.command.builtin) cmd.builtin = data.command.builtin
            if (Object.keys(cmd).length) body.command = cmd
        }
        if (data.conversationId) body.conversation_id = data.conversationId
        return fetchApi<AgentSessionStart>(`/projects/${projectId}/agent/ask`, {
            method: 'POST',
            body: JSON.stringify(body),
        })
    },

    getSession: (sessionId: string) =>
        fetchApi<AgentSession>(`/agent/sessions/${sessionId}`),

    getSteps: (sessionId: string) =>
        fetchApi<{ steps: AgentStep[] }>(`/agent/sessions/${sessionId}/steps`),

    cancel: (sessionId: string) =>
        fetchApi<{ status: string }>(`/agent/sessions/${sessionId}/cancel`, {
            method: 'POST',
        }),

    listActiveSessions: () =>
        fetchApi<{ sessions: AgentSession[] }>('/agent/sessions/active'),

    // Skill CRUD + run (unified — task 202605200632-unify-skill-set)
    runSkill: (projectId: string, data: {
        skill: string;
        goal?: string;
        source_job_id?: string;
        output_language?: string;
        parent_artifact_id?: string;
        options?: Record<string, string>;
    }) =>
        fetchApi<AgentSessionStart & { skill?: string }>(`/projects/${projectId}/agent/run`, {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    listSkills: () =>
        fetchApi<{ skills: Skill[] }>('/agent/skills'),

    getSkill: (slug: string) =>
        fetchApi<Skill>(`/agent/skills/${slug}`),

    createSkill: (data: Partial<Skill> & { name: string }) =>
        fetchApi<Skill>('/agent/skills', { method: 'POST', body: JSON.stringify(data) }),

    updateSkill: (id: string, data: Record<string, unknown>) =>
        fetchApi<Skill>(`/agent/skills/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    deleteSkill: (id: string) =>
        fetchApi<{ status: string }>(`/agent/skills/${id}`, { method: 'DELETE' }),

    copySkill: (id: string, data: { name: string; slug?: string; project_id?: string }) =>
        fetchApi<Skill>(`/agent/skills/${id}/copy`, { method: 'POST', body: JSON.stringify(data) }),

    listTools: () =>
        fetchApi<{ tools: ToolInfo[] }>('/agent/tools'),

    /** Get detailed metadata for a single tool (enhanced Tool interface). */
    getToolDetail: (name: string) =>
        fetchApi<ToolMeta>(`/agent/tools/${name}`),

    /** Get the agent execution tree for a session (sub-agent hierarchy). */
    getAgentTree: (sessionId: string) =>
        fetchApi<{ agents: AgentNode[] }>(`/agent/sessions/${sessionId}/agents`),

    /** Get the raw message history for a session. */
    getMessages: (sessionId: string) =>
        fetchApi<{ messages: { role: string; content: unknown[] }[] }>(`/agent/sessions/${sessionId}/messages`),

    /** Manually trigger context compression for a session. */
    compactSession: (sessionId: string) =>
        fetchApi<{ strategy: string; before_tokens: number; after_tokens: number }>(
            `/agent/sessions/${sessionId}/compact`, { method: 'POST' }
        ),

    saveSessionAsSkill: (sessionId: string, data: { name: string; slug?: string; description?: string; icon?: string; color?: string }) =>
        fetchApi<Skill>(`/agent/sessions/${sessionId}/save-as-deck`, { method: 'POST', body: JSON.stringify(data) }),

    listSessions: (projectId: string) =>
        fetchApi<{ sessions: AgentSession[] }>(`/projects/${projectId}/agent/sessions`),

    // Memory CRUD
    listMemories: (projectId: string) =>
        fetchApi<{ memories: AgentMemoryEntry[] }>(`/projects/${projectId}/agent/memory`),

    createMemory: (projectId: string, data: { type: string; title: string; content: string; tags?: string[] }) =>
        fetchApi<{ memory: AgentMemoryEntry }>(`/projects/${projectId}/agent/memory`, {
            method: 'POST', body: JSON.stringify(data),
        }),

    deleteMemory: (projectId: string, memoryId: string) =>
        fetchApi<{ status: string }>(`/projects/${projectId}/agent/memory/${memoryId}`, {
            method: 'DELETE',
        }),

    // Workbench endpoints
    getConfig: () =>
        fetchApi<AgentConfigResponse>('/agent/config'),

    updateGenerationConfig: (data: RuntimeGenerationConfigPatch) =>
        fetchApi<{ status: string; config: AgentConfigResponse }>('/agent/config/generation', {
            method: 'PUT', body: JSON.stringify(data),
        }),

    updateEmbeddingConfig: (data: RuntimeEmbeddingConfigPatch) =>
        fetchApi<{ status: string; config: AgentConfigResponse }>('/agent/config/embedding', {
            method: 'PUT', body: JSON.stringify(data),
        }),

    updateFlag: (key: string, value: unknown) =>
        fetchApi<{ status: string; key: string; value: unknown }>('/agent/flags', {
            method: 'PUT', body: JSON.stringify({ key, value }),
        }),

    listAllMemories: (params?: { scope?: MemoryScope | 'all'; kind?: MemoryKind | 'all'; source?: MemorySource | 'all'; project_id?: string; limit?: number }) => {
        const search = new URLSearchParams()
        if (params?.scope && params.scope !== 'all') search.set('scope', params.scope)
        if (params?.kind && params.kind !== 'all') search.set('kind', params.kind)
        if (params?.source && params.source !== 'all') search.set('source', params.source)
        if (params?.project_id) search.set('project_id', params.project_id)
        if (params?.limit) search.set('limit', String(params.limit))
        const query = search.toString()
        return fetchApi<{ memories: AgentMemoryEntry[] }>(`/agent/memory${query ? `?${query}` : ''}`)
    },

    promoteMemory: (memoryId: string) =>
        fetchApi<{ status: string }>(`/agent/memory/${memoryId}/promote`, { method: 'POST' }),

    deleteAnyMemory: (memoryId: string) =>
        fetchApi<{ status: string }>(`/agent/memory/${memoryId}`, { method: 'DELETE' }),

    getStrategy: (name: string) =>
        fetchApi<AgentStrategyDetail>(`/agent/strategies/${name}`),

    // Multi-LLM provider endpoints
    listProviders: () =>
        fetchApi<ProvidersResponse>('/agent/providers'),

    getProviderBindings: () =>
        fetchApi<ProviderBindingsResponse>('/agent/provider-bindings'),

    updateProviderBindings: (bindings: Record<string, string>) =>
        fetchApi<{ status: string; bindings: Record<string, BindingDetail> }>('/agent/provider-bindings', {
            method: 'PUT', body: JSON.stringify(bindings),
        }),

    // Per-Tool LLM routing
    getToolRoutes: () =>
        fetchApi<ToolRoutesResponse>('/agent/tool-routes'),

    updateToolRoutes: (routes: Record<string, string>) =>
        fetchApi<{ status: string; routes: Record<string, BindingDetail> }>('/agent/tool-routes', {
            method: 'PUT', body: JSON.stringify(routes),
        }),

    stream: async function* (sessionId: string): AsyncGenerator<{ event: string; data: unknown }> {
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
        const headers: HeadersInit = {
            'Accept': 'text/event-stream',
        };
        if (token) {
            (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
        }
        const response = await fetch(`${resolveApiBase()}/agent/sessions/${sessionId}/stream`, {
            headers,
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({ error: 'Unknown error' }));
            throw new ApiError(response.status, error.error || 'Stream failed', error);
        }
        if (!response.body) return;
        yield* parseSseStream(response.body);
    },
}
