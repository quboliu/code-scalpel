// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: routines

// 定时例程（Routine）类型 —— task 202606100327, ADR 0017
export type RoutineKind = 'agentic' | 'handler'

export type RoutineOrigin = 'system' | 'user' | 'cody'

export type RoutineState = 'enabled' | 'paused' | 'completed'

export type RoutineScheduleKind = 'cron' | 'interval' | 'once'

export type RoutineRunStatus = 'pending' | 'running' | 'success' | 'failed' | 'skipped' | 'timeout'

export interface Routine {
    id: string
    owner_id: string
    name: string
    description?: string
    origin: RoutineOrigin
    visibility: string
    forked_from_id?: string | null
    kind: RoutineKind
    prompt?: string
    skills?: string
    handler_key?: string
    params?: string
    side_effect_level: string
    project_id?: string
    schedule_kind: RoutineScheduleKind
    schedule_expr: string
    timezone: string
    repeat_times?: number
    repeat_done: number
    state: RoutineState
    next_run_at?: string
    last_run_at?: string
    consecutive_failures: number
    created_at: string
    updated_at: string
}

export interface RoutineRun {
    id: string
    routine_id: string
    user_id: string
    trigger: 'scheduled' | 'manual'
    status: RoutineRunStatus
    session_id?: string
    job_id?: string
    started_at?: string
    completed_at?: string
    duration_ms: number
    error_message?: string
    output_summary?: string
    created_at: string
}

export interface RecentRoutineRun extends RoutineRun {
    routine_name: string
    routine_origin: RoutineOrigin
    routine_kind: RoutineKind
}

export interface RoutineHandlerSpec {
    key: string
    title: string
    description: string
    params: { name: string; type: string; required: boolean; description: string; enum?: string[] }[]
}

export interface RoutineCreateBody {
    name: string
    description?: string
    kind: RoutineKind
    prompt?: string
    skills?: string[]
    handler_key?: string
    params?: Record<string, unknown>
    enabled_toolsets?: string[]
    project_id?: string
    schedule_kind: RoutineScheduleKind
    schedule_expr: string
    timezone?: string
    repeat_times?: number
}

export interface Hook {
    id: string
    owner_id: string
    event_type: string
    filter: string
    target: 'script' | 'skill'
    target_id: string
    enabled: boolean
    last_triggered_at?: string
    created_at: string
    updated_at: string
}
