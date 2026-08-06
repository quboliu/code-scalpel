// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: observability
// TODO(codegen): openapi/openapi.yaml 当前 236 条路径里没有任何 /observability/* 端点
// （后端未把这套只读监控面板纳入 OpenAPI 契约），gen 侧无对应 schema 可供别名，本文件全部保留手写。

export interface ObservabilitySummary {
    projects_total: number;
    jobs_total: number;
    pending_jobs: number;
    processing_jobs: number;
    success_jobs: number;
    failed_jobs: number;
    timeout_jobs: number;
    stalled_jobs: number;
    active_languages: number;
}

export interface ObservabilityGenerationSummary {
    runs_total: number;
    pending_runs: number;
    active_runs: number;
    success_runs: number;
    failed_runs: number;
    cancelled_runs: number;
    artifacts_total: number;
}

export interface ObservabilityServiceStatus {
    key: string;
    name: string;
    status: 'up' | 'down' | 'degraded' | 'unknown';
    detail?: string;
    port?: number;
    // B2：后端应下发的 canonical URL（v2 排期）。前端仅接受 http/https，
    // 非法值拒绝渲染链接且不回退到端口拼接；缺失时才用 host+port fallback。
    url?: string;
}

export interface ObservabilityMetric {
    key: string;
    label: string;
    value: number;
    unit: string;
    query?: string;
    available: boolean;
}

export interface ObservabilityWorkerPool {
    language: string;
    pool_size: number;
    busy: number;
    target: number;
    queue_depth: number;
    available: boolean;
}

export interface ObservabilityJob {
    id: string;
    project_id: string;
    project_name: string;
    status: string;
    language: string;
    progress: number;
    attempts: number;
    error_message?: string;
    created_at: string;
    started_at?: string;
    completed_at?: string;
}

export interface ObservabilityGenerationRun {
    id: string;
    project_id: string;
    project_name: string;
    status: string;
    mode: string;
    target_kind: string;
    template_name: string;
    model_provider?: string;
    model_name?: string;
    artifact_count: number;
    error_message?: string;
    created_at: string;
    started_at?: string;
    completed_at?: string;
}

export interface ObservabilityCount {
    key: string;
    count: number;
}

export interface ObservabilityLink {
    label: string;
    port: number;
    path?: string;
    description: string;
    // B2：同 ObservabilityServiceStatus.url，canonical URL 优先于 port+path 拼接。
    url?: string;
}

// --- Agent Observability Types ---
export interface ObservabilitySummaryResponse {
    generated_at: string;
    jobs: { total: number; processing: number; stalled: number };
    generation: { total: number; active: number; artifacts: number };
    agent: { total: number; active: number; success_rate: number; total_tokens: number };
    profile_cards: { total: number; processing: number; stale: number; failed: number };
    services: { name: string; status: string }[];
}

export interface ObservedProfileCardJob {
    id: string;
    project_id: string;
    project_name: string;
    source_job_id: string;
    session_id?: string;
    locale: string;
    status: string;
    trigger_kind: string;
    last_phase: string;
    attempts: number;
    is_stale: boolean;
    can_retry: boolean;
    last_error?: string;
    created_at: string;
    started_at?: string;
    completed_at?: string;
    last_heartbeat_at?: string;
    age_seconds: number;
}

export interface ObservabilityTimeseriesSeries {
    key: string;
    label: string;
    unit?: string;
    points: number[];
}

export interface ObservabilityTimeseries {
    generated_at: string;
    days: string[];
    series: ObservabilityTimeseriesSeries[];
}

export interface ProfileCardObservabilityResponse {
    generated_at: string;
    summary: {
        jobs_total: number;
        pending: number;
        processing: number;
        success: number;
        failed: number;
        stale: number;
        manual_triggers: number;
        auto_triggers: number;
    };
    active: ObservedProfileCardJob[];
    stale: ObservedProfileCardJob[];
    recent: ObservedProfileCardJob[];
}

export interface AgentObservabilityResponse {
    generated_at: string;
    summary: AgentSectionSummary;
    tool_stats: ToolCallStats[];
    workflows: WorkflowPattern[];
    tokens_by_phase: Record<string, number>;
    recent: ObservedAgentSession[];
}

export interface AgentSectionSummary {
    sessions_total: number;
    sessions_active: number;
    sessions_success: number;
    sessions_failed: number;
    success_rate: number;
    avg_duration_ms: number;
    avg_step_count: number;
    total_prompt_tokens: number;
    total_completion_tokens: number;
}

export interface ToolCallStats {
    tool_name: string;
    call_count: number;
    avg_duration_ms: number;
    error_count: number;
    error_rate: number;
}

export interface WorkflowPattern {
    sequence: string[];
    count: number;
}

export interface ObservedAgentSession {
    id: string;
    project_id: string;
    project_name: string;
    task_type: string;
    strategy: string;
    status: string;
    step_count: number;
    total_duration_ms: number;
    total_tool_calls: number;
    total_tool_errors: number;
    total_prompt_tokens: number;
    total_completion_tokens: number;
    error_message?: string;
    parent_session_id?: string;
    relay_chain_id?: string;
    relay_sequence: number;
    created_at: string;
    completed_at?: string;
}

export interface ObservabilityOverview {
    generated_at: string;
    summary: ObservabilitySummary;
    generation: {
        summary: ObservabilityGenerationSummary;
        metrics: ObservabilityMetric[];
        recent: ObservabilityGenerationRun[];
    };
    services: ObservabilityServiceStatus[];
    metrics: ObservabilityMetric[];
    worker_pools: ObservabilityWorkerPool[];
    jobs: {
        by_status: ObservabilityCount[];
        by_language: ObservabilityCount[];
        recent: ObservabilityJob[];
        stalled: ObservabilityJob[];
    };
    links: ObservabilityLink[];
}
