'use client'

import { useCallback, useMemo } from 'react'
import { useQueries, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { useTaskStore } from '@/stores/useTaskStore'
import {
    type TaskKind,
    type UnifiedTask,
    normalizeStatus,
    isActiveStatus,
    TASK_KINDS,
} from './types'

const FRONTEND_TYPE_LABEL: Record<string, string> = {
    qa: 'tasks.live.qa',
    ask: 'tasks.live.ask',
    analyze: 'tasks.live.analyze',
    card: 'tasks.live.card',
    skill: 'tasks.live.skill',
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
    generatedAt?: string
    refetch: () => void
    /** 按 kind 派发停止操作；返回 true 表示已发起 */
    stopTask: (task: UnifiedTask) => boolean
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

    const storeTasks = useTaskStore((s) => s.tasks)
    const cancelStoreTask = useTaskStore((s) => s.cancelTask)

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
                detailHref: `/codesets/${s.project_id}/agent`,
                canStop: isActiveStatus(status),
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
                detailHref: `/codesets/${s.project_id}/agent`,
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
                    canStop: isActiveStatus(status),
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

        // 6) 前端 QA / store 任务（仅运行中，且不与 backend agent session 重复）
        for (const fe of Object.values(storeTasks)) {
            if (fe.status !== 'running') continue
            if (fe.type !== 'qa' && fe.sessionId && seenAgentIds.has(fe.sessionId)) continue
            out.push({
                kind: 'qa',
                id: fe.id,
                projectId: fe.projectId,
                projectName: fe.projectId,
                status: 'running',
                rawStatus: fe.status,
                createdAtMs: fe.createdAt,
                createdAt: new Date(fe.createdAt).toISOString(),
                meta: [
                    { label: t('tasks.meta.kind'), value: t(FRONTEND_TYPE_LABEL[fe.type] || 'tasks.live.ask') },
                    ...((fe.stepCount ?? 0) > 0 ? [{ label: t('tasks.meta.steps'), value: String(fe.stepCount) }] : []),
                ],
                detailHref: fe.projectId ? `/codesets/${fe.projectId}` : undefined,
                canStop: true,
                live: { tool: fe.currentTool, text: fe.lastStreamText },
            })
        }

        // 默认按创建时间倒序
        out.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0))
        return out
    }, [overview.data, agent.data, profileCards.data, activeSessions.data, routineRuns.data, storeTasks, t])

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

    const refetch = useCallback(() => {
        results.forEach((r) => r.refetch())
    }, [results])

    const stopTask = useCallback(
        (task: UnifiedTask): boolean => {
            if (!task.canStop) return false
            switch (task.kind) {
                case 'agent':
                    api.agent.cancel(task.id).catch(() => {})
                    cancelStoreTask(`agent-${task.id}`)
                    queryClient.invalidateQueries({ queryKey: ['active-sessions'] })
                    return true
                case 'profile-card':
                    if (!task.projectId) return false
                    api.space
                        .cancelProfileCard(task.projectId, task.id)
                        .catch(() => {})
                        .finally(() => {
                            queryClient.invalidateQueries({ queryKey: ['observability-profile-cards'] })
                        })
                    return true
                case 'qa':
                    cancelStoreTask(task.id)
                    return true
                default:
                    return false
            }
        },
        [cancelStoreTask, queryClient]
    )

    // 优雅降级：任一来源有数据就渲染；仅当全部无数据时才视为加载中/错误，
    // 避免单个端点 429 把整页打空（React Query 会保留上次成功数据）。
    const hasAnyData = results.some((r) => r.data !== undefined)

    return {
        tasks,
        running,
        counts,
        isLoading: !hasAnyData && results.some((r) => r.isLoading),
        isFetching: results.some((r) => r.isFetching),
        error: hasAnyData ? null : (results.find((r) => r.error)?.error ?? null),
        generatedAt: overview.data?.generated_at,
        refetch,
        stopTask,
    }
}
