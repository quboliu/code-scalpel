// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: agent

export type MemoryScope = 'user' | 'project'

export type MemoryKind = 'preference' | 'insight' | 'correction' | 'conclusion' | 'note'

export type MemorySource = 'auto' | 'confirmed'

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

export interface ProviderInfo {
    name: string;
    model: string;
    available: boolean;
    supports_tool_use: boolean;
    supports_streaming: boolean;
    priority: number;
    context_window_size?: number;
}

export interface ProviderTokenStats {
    total_input: number;
    total_output: number;
    call_count: number;
}

export interface TokenStatsResponse {
    total_input: number;
    total_output: number;
    by_provider: Record<string, ProviderTokenStats>;
}

export interface BindingDetail {
    provider: string;
    model: string;
}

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

export interface RuntimeEmbeddingConfig {
    provider: string;
    model: string;
    base_url: string;
    api_key_masked: string;
    configured: boolean;
    dimensions: number;
    send_dimensions: boolean;
}

export type RuntimeGenerationConfigPatch = Partial<{
    provider: string;
    model: string;
    base_url: string;
    api_key: string;
    max_tokens: number;
    temperature: number;
    timeout: string;
    context_window_size: number;
}>

export type RuntimeEmbeddingConfigPatch = Partial<{
    provider: string;
    model: string;
    base_url: string;
    api_key: string;
    dimensions: number;
    send_dimensions: boolean;
}>

export interface AgentConfigResponse {
    agent: {
        max_steps: number;
        step_timeout: string;
        max_timeout: string;
        token_budget: number;
        max_parallel: number;
        context_window_size: number;
        reserved_output_tokens: number;
        memory_enabled: boolean;
        enable_evaluation: boolean;
    };
    generation: RuntimeGenerationConfig;
    embedding?: RuntimeEmbeddingConfig;
    config_source?: string;
    config_updated_at?: string | null;
    feature_flags: Record<string, unknown>;
    providers?: ProviderInfo[];
    bindings?: Record<string, BindingDetail>;
    default_provider?: string;
    token_stats?: TokenStatsResponse;
}

export interface ProvidersResponse {
    providers: ProviderInfo[];
    default: string;
}

export interface ProviderBindingsResponse {
    bindings: Record<string, BindingDetail>;
    default_provider: string;
}

export interface ToolRoutesResponse {
    routes: Record<string, BindingDetail>;
    routable_tools: string[];
}

export interface AgentStrategyDetail {
    name: string;
    description: string;
    steps: Array<{ tool_name: string; description: string; args_template: string }>;
    prompt: string;
}

export interface AgentToolMeta {
    name: string;
    description: string;
    category: string;
    parameters: Array<{ name: string; type: string; required: boolean; description: string; enum?: string[] }>;
    is_read_only: boolean;
    is_concurrency_safe: boolean;
}

export interface AgentSessionStart {
    session_id: string;
    status: string;
}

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

export interface Skill {
    id: string;
    slug: string;
    name: string;
    description: string;
    category: 'analysis' | 'generation' | 'exploration' | 'custom';
    namespace?: 'doc' | 'common' | 'code' | 'draw' | 'system';
    target_type: 'codeset' | 'document' | 'draw';
    execution_mode: 'strategy' | 'freeform';
    allowed_tools: string;
    steps: string;
    prompt: string;
    config: string;
    output_format: 'markdown_report' | 'artifact';
    model_provider?: string;
    model_name?: string;
    icon?: string;
    color?: string;
    visibility: string;
    owner_id?: string;
    /** 复制到项目时绑定的代码集项目 ID；内置/全局技能为空。 */
    project_id?: string;
    status: string;
    created_at: string;
    updated_at: string;
}

export interface StrategyStep {
    tool_name: string;
    description: string;
    args_template: string;
}

export interface ToolInfo {
    name: string;
    description: string;
    args: { name: string; type: string; required: boolean; description: string }[];
    example?: string;
}

/**
 * Enhanced tool metadata — aligned with the refactored backend Tool interface.
 * Includes category, capability declarations, and typed parameters.
 */
export interface ToolMeta {
    name: string;
    description: string;
    category?: 'graph' | 'file' | 'meta' | 'generation';
    parameters: { name: string; type: string; required: boolean; description: string; enum?: string[] }[];
    isReadOnly?: boolean;
    isConcurrencySafe?: boolean;
}

/** Node in the agent execution tree (sub-agent hierarchy). */
export interface AgentNode {
    id: string;
    parentId: string | null;
    sessionId: string;
    status: 'idle' | 'running' | 'done' | 'failed';
    prompt: string;
    result?: string;
    children: AgentNode[];
}

export interface AgentStep {
    step_number: number;
    step_type: string;
    tool_name?: string;
    tool_input?: string;
    tool_output?: string;
    reasoning?: string;
    duration_ms: number;
    status: string;
}
