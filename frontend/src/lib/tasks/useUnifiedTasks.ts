'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import { useQueries, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import {
    type TaskKind,
    type NormalizedStatus,
    type UnifiedTask,
    normalizeStatus,
    isActiveStatus,
    TASK_KINDS,
} from './types'

// 停止能力的单一真源：当前仅 agent session 有真实取消端点（api.agent.cancel）。
// profile-card 的取消端点已被后端移除，其余 kind 也均无取消端点——
// 这些 kind 即使处于 active 状态也必须规范为 canStop=false，
// 否则行会渲染「确认后无效果」的假停止入口。
const STOPPABLE_KINDS: ReadonlySet<TaskKind> = new Set<TaskKind>(['agent'])

/** 归一化 canStop：仅当该 kind 有真实停止端点且任务处于 active 状态时为 true。 */
function canStopTask(kind: TaskKind, status: NormalizedStatus): boolean {
    return STOPPABLE_KINDS.has(kind) && isActiveStatus(status)
}

// 稳定的来源身份，顺序与下方 useQueries 五个 query 一一对应。
export const UNIFIED_TASK_SOURCES = [
    'overview',
    'agent',
    'profileCards',
    'activeSessions',
    'routineRuns',
] as const

export type UnifiedTaskSource = (typeof UNIFIED_TASK_SOURCES)[number]
export type UnifiedTaskErrorsBySource = Partial<Record<UnifiedTaskSource, unknown>>

/** 停止操作的行级身份：`${kind}:${id}`，pending 集合与错误记录共用。 */
export function taskStopKey(task: Pick<UnifiedTask, 'kind' | 'id'>): string {
    return `${task.kind}:${task.id}`
}

export interface UnifiedTasksResult {
    tasks: UnifiedTask[]
    running: UnifiedTask[]
    counts: {
        total: number
        running: number
        stalled: number
        failed: number
        byKind: Record<TaskKind, number>
        runningByKind: Record<TaskKind, number>
    }
    isLoading: boolean
    isFetching: boolean
    error: unknown
    /** 按来源记录错误：仅当该来源 error != null 时写入 */
    errorsBySource: UnifiedTaskErrorsBySource
    /** 初次加载即失败（error != null 且无 data）的来源 */
    unavailableSources: UnifiedTaskSource[]
    /** 背景刷新失败但旧 data 仍可展示的来源 */
    staleSources: UnifiedTaskSource[]
    generatedAt?: string
    refetch: () => Promise<void>
    /**
     * 按 kind 派发停止操作（可观测 async mutation）：
     * resolve true = 后端已接受取消；resolve false = 不可停止/派发失败，
     * 失败原因保留在 stopErrors[taskStopKey(task)]，绝不误报成功。
     */
    stopTask: (task: UnifiedTask) => Promise<boolean>
    /** 派发中（pending）的停止 key 集合，元素为 taskStopKey(task) */
    stoppingTasks: ReadonlySet<string>
    /** 最近一次停止失败按 key 记录的错误；重试成功或新一次派发成功后清除 */
    stopErrors: Record<string, unknown>
}

export function useUnifiedTasks(options?: { refetchInterval?: number; liveInterval?: number }): UnifiedTasksResult {
    const { t } = useI18n()
    const queryClient = useQueryClient()
    // observability/{overview,agent,profile-cards} 共享同一个后端限流器
    // （scope=observability_overview，0.2 req/s + burst 6，按用户）。
    // 三个端点合计须 ≤ 0.2 req/s 才可持续：各 15s 轮询一次 → 3/15s = 0.2/s。
    const snapshotInterval = options?.refetchInterval ?? 15000
    // /agent/sessions/active 不在该限流器下，运行中 agent 走它 + SSE 保持实时。
    const liveInterval = options?.liveInterval ?? 3000

    const results = useQueries({
        queries: [
            {
                queryKey: ['observability-overview'],
                queryFn: () => api.observability.get(),
                refetchInterval: snapshotInterval,
            },
            {
                queryKey: ['observability-agent'],
                queryFn: () => api.observability.getAgent(),
                refetchInterval: snapshotInterval,
            },
            {
                queryKey: ['observability-profile-cards'],
                queryFn: () => api.observability.getProfileCards({ limit: 50 }),
                refetchInterval: snapshotInterval,
            },
            {
                queryKey: ['active-sessions'],
                queryFn: () => api.agent.listActiveSessions(),
                refetchInterval: liveInterval,
            },
            {
                // 定时例程运行（第 6 源，task 202606100327）。独立端点，不在 observability 限流器下。
                queryKey: ['routine-recent-runs'],
                queryFn: () => api.routines.recentRuns(50),
                refetchInterval: snapshotInterval,
            },
        ],
    })

    const [overview, agent, profileCards, activeSessions, routineRuns] = results

    const tasks = useMemo<UnifiedTask[]>(() => {
        const out: UnifiedTask[] = []
        const seenAgentIds = new Set<string>()

        // 1) 实时 agent sessions（优先，含运行中）
        for (const s of activeSessions.data?.sessions ?? []) {
            seenAgentIds.add(s.id)
            const status = normalizeStatus(s.status)
            out.push({
                kind: 'agent',
                id: s.id,
                projectId: s.project_id,
                projectName: s.project_id,
                status,
                rawStatus: s.status,
                createdAt: s.created_at,
                createdAtMs: Date.parse(s.created_at) || undefined,
                meta: [
                    { label: t('tasks.meta.taskType'), value: s.task_type },
                    ...(s.strategy && s.strategy !== 'free'
                        ? [{ label: t('tasks.meta.strategy'), value: s.strategy }]
                        : []),
                    { label: t('tasks.meta.steps'), value: String(s.step_count) },
                ],
                detailHref: '/tasks/agent',
                canStop: canStopTask('agent', status),
                live: {},
            })
        }

        // 2) agent recent（去重）
        for (const s of agent.data?.recent ?? []) {
            if (seenAgentIds.has(s.id)) continue
            seenAgentIds.add(s.id)
            out.push({
                kind: 'agent',
                id: s.id,
                projectId: s.project_id,
                projectName: s.project_name,
                status: normalizeStatus(s.status),
                rawStatus: s.status,
                createdAt: s.created_at,
                createdAtMs: Date.parse(s.created_at) || undefined,
                meta: [
                    { label: t('tasks.meta.strategy'), value: s.strategy || s.task_type },
                    { label: t('tasks.meta.steps'), value: String(s.step_count) },
                ],
                detailHref: '/tasks/agent',
                canStop: false,
            })
        }

        // 3) 分析 jobs（recent + stalled）
        const jobsSeen = new Set<string>()
        const pushJob = (j: NonNullable<typeof overview.data>['jobs']['recent'][number], stalled: boolean) => {
            if (jobsSeen.has(j.id)) return
            jobsSeen.add(j.id)
            out.push({
                kind: 'analysis',
                id: j.id,
                projectId: j.project_id,
                projectName: j.project_name,
                status: stalled ? 'stalled' : normalizeStatus(j.status),
                rawStatus: j.status,
                progress: j.progress,
                language: j.language,
                createdAt: j.created_at,
                createdAtMs: Date.parse(j.created_at) || undefined,
                meta: [
                    { label: t('tasks.meta.language'), value: j.language },
                    { label: t('tasks.meta.attempts'), value: String(j.attempts) },
                ],
                detailHref: `/codesets/${j.project_id}`,
                canStop: false,
            })
        }
        for (const j of overview.data?.jobs.stalled ?? []) pushJob(j, true)
        for (const j of overview.data?.jobs.recent ?? []) pushJob(j, false)

        // 4) 生成 runs
        for (const r of overview.data?.generation.recent ?? []) {
            out.push({
                kind: 'generation',
                id: r.id,
                projectId: r.project_id,
                projectName: r.project_name,
                status: normalizeStatus(r.status),
                rawStatus: r.status,
                createdAt: r.created_at,
                createdAtMs: Date.parse(r.created_at) || undefined,
                meta: [
                    { label: t('tasks.meta.mode'), value: r.mode },
                    { label: t('tasks.meta.target'), value: r.target_kind },
                    { label: t('tasks.meta.artifacts'), value: String(r.artifact_count) },
                ],
                detailHref: `/codesets/${r.project_id}/runs/${r.id}`,
                canStop: false,
            })
        }

        // 5) profile-card jobs（active + stale + recent 去重）
        const pcSeen = new Set<string>()
        const pcGroups = [
            profileCards.data?.active ?? [],
            profileCards.data?.stale ?? [],
            profileCards.data?.recent ?? [],
        ]
        for (const group of pcGroups) {
            for (const p of group) {
                if (pcSeen.has(p.id)) continue
                pcSeen.add(p.id)
                const status = normalizeStatus(p.status, p.is_stale)
                out.push({
                    kind: 'profile-card',
                    id: p.id,
                    projectId: p.project_id,
                    projectName: p.project_name,
                    status,
                    rawStatus: p.status,
                    createdAt: p.created_at,
                    createdAtMs: Date.parse(p.created_at) || undefined,
                    meta: [
                        { label: t('tasks.meta.locale'), value: p.locale || '—' },
                        { label: t('tasks.meta.phase'), value: p.last_phase || '—' },
                        { label: t('tasks.meta.attempts'), value: String(p.attempts) },
                    ],
                    detailHref: `/codesets/${p.project_id}`,
                    canStop: canStopTask('profile-card', status),
                })
            }
        }

        // 5b) 定时例程运行（task 202606100327）。「任务来源」双显：origin 徽标 + 来源例程名。
        const ORIGIN_LABEL: Record<string, string> = { system: '预制', user: '我建', cody: 'Cody' }
        for (const r of routineRuns.data?.runs ?? []) {
            const status = normalizeStatus(r.status)
            out.push({
                kind: 'routine',
                id: r.id,
                status,
                rawStatus: r.status,
                createdAt: r.created_at,
                createdAtMs: Date.parse(r.created_at) || undefined,
                meta: [
                    { label: '来源', value: `${ORIGIN_LABEL[r.routine_origin] ?? r.routine_origin}` },
                    { label: '例程', value: r.routine_name },
                    { label: '内核', value: r.routine_kind === 'agentic' ? 'AI' : '规则' },
                    ...(r.trigger === 'manual' ? [{ label: '触发', value: '手动' }] : []),
                ],
                detailHref: `/tasks/routines/${r.routine_id}`,
                canStop: false,
            })
        }

        // 默认按创建时间倒序
        out.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0))
        return out
    }, [overview.data, agent.data, profileCards.data, activeSessions.data, routineRuns.data, t])

    const counts = useMemo(() => {
        const byKind = Object.fromEntries(TASK_KINDS.map((k) => [k, 0])) as Record<TaskKind, number>
        const runningByKind = Object.fromEntries(TASK_KINDS.map((k) => [k, 0])) as Record<TaskKind, number>
        let running = 0
        let stalled = 0
        let failed = 0
        for (const task of tasks) {
            byKind[task.kind]++
            if (isActiveStatus(task.status)) {
                running++
                runningByKind[task.kind]++
            }
            if (task.status === 'stalled') stalled++
            if (task.status === 'failed') failed++
        }
        return { total: tasks.length, running, stalled, failed, byKind, runningByKind }
    }, [tasks])

    const running = useMemo(() => tasks.filter((t) => isActiveStatus(t.status)), [tasks])

    const refetch = useCallback(async () => {
        await Promise.all(results.map((r) => r.refetch()))
    }, [results])

    // 行级停止 mutation：pending 用 ref 做同步防重入（同一 key 并发派发直接拒绝），
    // 镜像到 state 供行渲染；失败错误按 key 保留，重试/成功才清除——不吞错、不误报成功。
    const stopPendingRef = useRef<Set<string>>(new Set())
    const [stoppingTasks, setStoppingTasks] = useState<ReadonlySet<string>>(new Set())
    const [stopErrors, setStopErrors] = useState<Record<string, unknown>>({})

    const stopTask = useCallback(
        async (task: UnifiedTask): Promise<boolean> => {
            if (!task.canStop) return false
            // 防御性兜底：无真实停止端点的 kind 绝不调 cancel API（见 STOPPABLE_KINDS）。
            // 正常路径下这些 kind 在归一化时已是 canStop=false，走不到这里。
            if (!STOPPABLE_KINDS.has(task.kind)) return false
            const key = taskStopKey(task)
            if (stopPendingRef.current.has(key)) return false
            stopPendingRef.current.add(key)
            setStoppingTasks(new Set(stopPendingRef.current))
            try {
                await api.agent.cancel(task.id)
            } catch (stopError) {
                setStopErrors((prev) => ({ ...prev, [key]: stopError }))
                return false
            } finally {
                stopPendingRef.current.delete(key)
                setStoppingTasks(new Set(stopPendingRef.current))
            }
            setStopErrors((prev) => {
                if (!(key in prev)) return prev
                const next = { ...prev }
                delete next[key]
                return next
            })
            await queryClient.invalidateQueries({ queryKey: ['active-sessions'] })
            return true
        },
        [queryClient]
    )

    // 优雅降级：任一来源有数据就渲染；仅当全部无数据时才视为加载中/错误，
    // 避免单个端点 429 把整页打空（React Query 会保留上次成功数据）。
    const hasAnyData = results.some((r) => r.data !== undefined)

    // 按来源的单一状态判定（canonical 顺序与 UNIFIED_TASK_SOURCES 一致）：
    // - error == null：不进入任何错误集合；
    // - error != null 且 data === undefined：初次加载失败 → unavailable；
    // - error != null 且 data !== undefined：背景刷新失败、旧数据仍可展示 → stale。
    const errorsBySource: UnifiedTaskErrorsBySource = {}
    const unavailableSources: UnifiedTaskSource[] = []
    const staleSources: UnifiedTaskSource[] = []
    results.forEach((r, i) => {
        if (r.error == null) return
        const source = UNIFIED_TASK_SOURCES[i]
        errorsBySource[source] = r.error
        if (r.data === undefined) unavailableSources.push(source)
        else staleSources.push(source)
    })

    return {
        tasks,
        running,
        counts,
        isLoading: !hasAnyData && results.some((r) => r.isLoading),
        isFetching: results.some((r) => r.isFetching),
        error: hasAnyData ? null : (results.find((r) => r.error)?.error ?? null),
        errorsBySource,
        unavailableSources,
        staleSources,
        generatedAt: overview.data?.generated_at,
        refetch,
        stopTask,
        stoppingTasks,
        stopErrors,
    }
}
