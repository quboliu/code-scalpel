// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: routines
import type { components } from '@/lib/api-types.gen';

// 定时例程（Routine）类型 —— task 202606100327, ADR 0017
export type RoutineKind = components['schemas']['RoutineResponse']['kind']

export type RoutineOrigin = components['schemas']['RoutineResponse']['origin']

export type RoutineState = components['schemas']['RoutineResponse']['state']

export type RoutineScheduleKind = components['schemas']['RoutineResponse']['schedule_kind']

export type RoutineRunStatus = components['schemas']['RoutineRunResponse']['status']

// TODO(codegen): gen RoutineResponse 的 next_run_at/last_run_at/project_id/repeat_times 等字段
// 为 `T | null`（手写侧仅 `T | undefined`），直接别名会在多处调用点触发
// "null 不可赋给 string | undefined" 编译错误（见 tasks/routines/[id]/page.tsx、routine-row.tsx）。
// gen 还多出 enabled_toolsets 字段。保留手写。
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

export type RoutineRun = components['schemas']['RoutineRunResponse']

export type RecentRoutineRun = components['schemas']['RoutineRunWithRoutineResponse']

export type RoutineHandlerSpec = components['schemas']['RoutineHandlerSpec']

export type RoutineCreateBody = components['schemas']['RoutineCreateRequest']

export type Hook = components['schemas']['Hook']
