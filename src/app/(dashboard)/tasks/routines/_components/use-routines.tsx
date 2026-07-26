'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bot, Check, Repeat } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Routine } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import type { FilterRailSection } from '@/components/hf/FilterRail'
import type { StatusCell } from '@/components/viz/StatusStrip'
import {
    ROUTINE_KINDS,
    ROUTINE_ORIGINS,
    ROUTINE_STATES,
    countBy,
    routineKindLabel,
    routineOriginLabel,
    routineStateLabel,
    type RoutineFilters,
} from './routines-model'

export function useRoutines() {
    const { t } = useI18n()
    const router = useRouter()
    const qc = useQueryClient()
    const [showCreate, setShowCreate] = useState(false)
    const [filtersOpen, setFiltersOpen] = useState(false)
    const [filters, setFilters] = useState<RoutineFilters>({
        query: '',
        kind: 'all',
        origin: 'all',
        state: 'all',
    })

    const { data, isLoading, isFetching, error, refetch } = useQuery({
        queryKey: ['routines'],
        queryFn: () => api.routines.list(),
        refetchInterval: 15000,
    })
    const recentRunsQuery = useQuery({
        queryKey: ['routine-recent-runs'],
        queryFn: () => api.routines.recentRuns(50),
        staleTime: 15000,
    })
    // 运行格数据源失败不能静默消失——暴露给页面级细条 + 重试。
    const recentRunsError = recentRunsQuery.isError
    const retryRecentRuns = () => {
        void recentRunsQuery.refetch()
    }
    // 每条例程的近期运行成败色带（StatusStrip），扫一眼即知节律。
    const runCellsByRoutine = useMemo(() => {
        const map = new Map<string, StatusCell[]>()
        for (const run of recentRunsQuery.data?.runs ?? []) {
            const cells = map.get(run.routine_id) ?? []
            const status: StatusCell['status'] = run.status === 'success' ? 'success' : run.status === 'failed' || run.status === 'timeout' ? 'failed' : run.status === 'running' ? 'running' : run.status === 'pending' ? 'pending' : 'other'
            cells.push({ key: run.id, status, title: `${run.status}${run.duration_ms ? ` · ${Math.round(run.duration_ms / 1000)}s` : ''} · ${run.created_at}` })
            map.set(run.routine_id, cells)
        }
        return map
    }, [recentRunsQuery.data?.runs])
    const routines = data?.routines ?? []
    const active = routines.filter((r) => r.state === 'enabled').length
    const failing = routines.filter((r) => r.consecutive_failures > 0).length

    const invalidate = () => qc.invalidateQueries({ queryKey: ['routines'] })

    // 错误文案：优先服务端返回的 message，否则用指定 i18n fallback。
    const errorMessage = (err: unknown, fallbackKey: string) =>
        err instanceof Error && err.message ? err.message : t(fallbackKey)

    const setState = useMutation({
        mutationFn: ({ id, state }: { id: string; state: 'enabled' | 'paused' }) =>
            api.routines.update(id, { state }),
        onSuccess: invalidate,
        onError: (err) => {
            toast.error(errorMessage(err, 'tasks.routines.stateUpdateFailed'))
        },
    })
    const trigger = useMutation({
        mutationFn: (id: string) => api.routines.trigger(id),
        onSuccess: async () => {
            await qc.invalidateQueries({ queryKey: ['routine-recent-runs'] })
            toast.success(t('tasks.routines.triggerSuccess'))
        },
        onError: (err) => {
            toast.error(errorMessage(err, 'tasks.routines.triggerFailed'))
        },
    })
    const remove = useMutation({
        mutationFn: (id: string) => api.routines.remove(id),
        onSuccess: invalidate,
        onError: (err) => {
            toast.error(errorMessage(err, 'tasks.routines.deleteFailed'))
        },
    })
    const fork = useMutation({
        mutationFn: (routine: Routine) => api.routines.fork(routine.id),
        onSuccess: (forked) => {
            invalidate()
            toast.success(t('tasks.routines.forkSuccess', { name: forked.name }), {
                action: {
                    label: t('tasks.routines.forkView'),
                    onClick: () => router.push(`/tasks/routines/${forked.id}`),
                },
            })
        },
        onError: (err) => {
            toast.error(errorMessage(err, 'tasks.routines.forkFailed'))
        },
    })

    const filtered = useMemo(() => {
        const q = filters.query.trim().toLowerCase()
        return routines.filter((routine) => {
            if (filters.kind !== 'all' && routine.kind !== filters.kind) return false
            if (filters.origin !== 'all' && routine.origin !== filters.origin) return false
            if (filters.state !== 'all' && routine.state !== filters.state) return false
            if (q) {
                const hay = [
                    routine.name,
                    routine.description || '',
                    routine.prompt || '',
                    routine.handler_key || '',
                    routine.schedule_expr,
                    routine.timezone,
                ]
                    .join(' ')
                    .toLowerCase()
                if (!hay.includes(q)) return false
            }
            return true
        })
    }, [filters, routines])

    const kindCounts = useMemo(() => countBy(routines, (routine) => routine.kind), [routines])
    const originCounts = useMemo(() => countBy(routines, (routine) => routine.origin), [routines])
    const stateCounts = useMemo(() => countBy(routines, (routine) => routine.state), [routines])

    const activeFilterCount =
        (filters.kind !== 'all' ? 1 : 0) +
        (filters.origin !== 'all' ? 1 : 0) +
        (filters.state !== 'all' ? 1 : 0)
    const hasFilters = activeFilterCount > 0 || filters.query.trim().length > 0
    const clearFacets = () => setFilters((current) => ({ ...current, kind: 'all', origin: 'all', state: 'all' }))
    const clearAll = () => setFilters({ query: '', kind: 'all', origin: 'all', state: 'all' })

    const filterSections: FilterRailSection[] = [
        {
            id: 'kind',
            title: t('tasks.routines.filter.kind'),
            items: [
                {
                    id: 'all',
                    label: t('tasks.routines.filter.allKinds'),
                    selected: filters.kind === 'all',
                    onToggle: () => setFilters({ ...filters, kind: 'all' }),
                    count: routines.length,
                    icon: <Check className="h-3.5 w-3.5" />,
                },
                ...ROUTINE_KINDS.map((kind) => ({
                    id: kind,
                    label: routineKindLabel(kind, t),
                    selected: filters.kind === kind,
                    onToggle: () => setFilters({ ...filters, kind }),
                    count: kindCounts.get(kind) ?? 0,
                    icon: kind === 'agentic' ? <Bot className="h-3.5 w-3.5" /> : <Repeat className="h-3.5 w-3.5" />,
                })),
            ],
        },
        {
            id: 'origin',
            title: t('tasks.routines.filter.origin'),
            items: [
                {
                    id: 'all',
                    label: t('tasks.routines.filter.allOrigins'),
                    selected: filters.origin === 'all',
                    onToggle: () => setFilters({ ...filters, origin: 'all' }),
                    count: routines.length,
                    icon: <Check className="h-3.5 w-3.5" />,
                },
                ...ROUTINE_ORIGINS.map((origin) => ({
                    id: origin,
                    label: routineOriginLabel(origin, t),
                    selected: filters.origin === origin,
                    onToggle: () => setFilters({ ...filters, origin }),
                    count: originCounts.get(origin) ?? 0,
                })),
            ],
        },
        {
            id: 'state',
            title: t('tasks.routines.filter.state'),
            items: [
                {
                    id: 'all',
                    label: t('tasks.routines.filter.allStates'),
                    selected: filters.state === 'all',
                    onToggle: () => setFilters({ ...filters, state: 'all' }),
                    count: routines.length,
                    icon: <Check className="h-3.5 w-3.5" />,
                },
                ...ROUTINE_STATES.map((state) => ({
                    id: state,
                    label: routineStateLabel(state, t),
                    selected: filters.state === state,
                    onToggle: () => setFilters({ ...filters, state }),
                    count: stateCounts.get(state) ?? 0,
                })),
            ],
        },
    ]

    return {
        showCreate,
        setShowCreate,
        filtersOpen,
        setFiltersOpen,
        filters,
        setFilters,
        routines,
        filtered,
        active,
        failing,
        isLoading,
        isFetching,
        error,
        refetch,
        runCellsByRoutine,
        recentRunsError,
        retryRecentRuns,
        invalidate,
        setState,
        trigger,
        remove,
        fork,
        activeFilterCount,
        hasFilters,
        clearFacets,
        clearAll,
        filterSections,
    }
}

export type RoutinesState = ReturnType<typeof useRoutines>
