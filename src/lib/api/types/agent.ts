// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: agent
import type { components } from '@/lib/api-types.gen';

export type MemoryScope = 'user' | 'project'

export type MemoryKind = 'preference' | 'insight' | 'correction' | 'conclusion' | 'note'

export type MemorySource = 'auto' | 'confirmed'

// TODO(codegen): 后端有两套并存的 memory DTO —— 旧版 `MemoryEntry`（type/last_used/无 scope）
// 与 Postgres 版 `PgMemoryResponse`（kind/scope/source/last_used_at）。手写类型把两者字段拍平
// 成全 optional 以兼容两种返回形状；gen 侧无法用单个 schema 别名表达，保留手写。
export interface AgentMemoryEntry {
    id: string;
    type?: string;
    scope?: MemoryScope;
    owner_id?: string;
    project_id?: string;
    kind?: MemoryKind;
    title: string;
    content: string;
    source?: MemorySource;
    meta?: Record<string, unknown>;
    tags?: string[];
    created_at: string;
    updated_at?: string;
    last_used?: string;
    last_used_at?: string;
    use_count: number;
}

export type ProviderInfo = components['schemas']['ProviderInfo'];

export type ProviderTokenStats = components['schemas']['ProviderTokenStats'];

export type TokenStatsResponse = components['schemas']['TokenStatsResponse'];

export type BindingDetail = components['schemas']['BindingDetail'];

// TODO(codegen): gen 对应 PublicGenerationSettings 多出必填 `vision` 字段（视觉模型开关），
// 且 src/app/(dashboard)/tack/llm/page.tsx 的 DEFAULT_GENERATION 字面量尚未补上该字段，
// 直接别名会导致该默认值编译失败；待补齐默认值后再切换。
export interface RuntimeGenerationConfig {
    provider: string;
    model: string;
    base_url: string;
    api_key_masked: string;
    configured: boolean;
    max_tokens: number;
    temperature: number;
    timeout: string;
    context_window_size: number;
}

export type RuntimeEmbeddingConfig = components['schemas']['PublicEmbeddingSettings'];

export type RuntimeGenerationConfigPatch = components['schemas']['GenerationPatch'];

export type RuntimeEmbeddingConfigPatch = components['schemas']['EmbeddingPatch'];

export type AgentConfigResponse = components['schemas']['AgentConfigResponse'];

export type ProvidersResponse = components['schemas']['ListProvidersResponse'];

export type ProviderBindingsResponse = components['schemas']['ProviderBindingsResponse'];

export type ToolRoutesResponse = components['schemas']['ToolRoutesResponse'];

export type AgentStrategyDetail = components['schemas']['GetStrategyResponse'];

export type AgentToolMeta = components['schemas']['ToolMeta'];

export type AgentSessionStart = components['schemas']['SessionAcceptedResponse'];

// TODO(codegen): gen 对应 SessionResult 的 project_id 是 `string | null`（可为空），
// 而本类型在 src/lib/tasks/useUnifiedTasks.ts 等消费点按非空 string 使用；
// 且状态枚举拼写为 "canceled"（单 L）而非本项目统一使用的 "cancelled"（双 L）。
// 两处均为真实契约差异，非可安全别名的情形，保留手写。
export interface AgentSession {
    id: string;
    project_id: string;
    task_type: string;
    strategy?: string;
    status: 'pending' | 'running' | 'success' | 'failed' | 'cancelled';
    step_count: number;
    result?: string;
    error_message?: string;
    skill_id?: string;
    skill_slug?: string;
    artifact_id?: string;
    output_format?: string;
    output_language?: string;
    created_at: string;
    completed_at?: string;
}

export type Skill = components['schemas']['Skill'];

export type StrategyStep = components['schemas']['StrategyStepResponse'];

export type ToolInfo = components['schemas']['ToolInfo'];

/**
 * Enhanced tool metadata — aligned with the refactored backend Tool interface.
 * Includes category, capability declarations, and typed parameters.
 *
 * NOTE: 与 `AgentToolMeta`（= gen `ToolMeta`，snake_case）不同——本类型是前端内部
 * 使用的 camelCase 归一化形状（isReadOnly/isConcurrencySafe），无直接 gen 对应，保留手写。
 */
export interface ToolMeta {
    name: string;
    description: string;
    category?: 'graph' | 'file' | 'meta' | 'generation';
    parameters: { name: string; type: string; required: boolean; description: string; enum?: string[] }[];
    isReadOnly?: boolean;
    isConcurrencySafe?: boolean;
}

/** Node in the agent execution tree (sub-agent hierarchy). 前端本地状态形状，无后端 schema 对应。 */
export interface AgentNode {
    id: string;
    parentId: string | null;
    sessionId: string;
    status: 'idle' | 'running' | 'done' | 'failed';
    prompt: string;
    result?: string;
    children: AgentNode[];
}

export type AgentStep = components['schemas']['StepResult'];
