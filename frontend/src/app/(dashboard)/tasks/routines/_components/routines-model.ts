import type { Routine, RoutineKind, RoutineOrigin, RoutineScheduleKind, RoutineState } from '@/lib/api'
import type { Locale } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'

export type RoutineFilters = {
    query: string
    kind: RoutineKind | 'all'
    origin: RoutineOrigin | 'all'
    state: RoutineState | 'all'
}

export const ROUTINE_KINDS: RoutineKind[] = ['agentic', 'handler']
export const ROUTINE_ORIGINS: RoutineOrigin[] = ['system', 'user', 'cody']
export const ROUTINE_STATES: RoutineState[] = ['enabled', 'paused', 'completed']

type Translate = (key: string, vars?: Record<string, string | number>) => string

export function fmtDate(s: string | undefined, locale: Locale): string {
    if (!s) return '—'
    const d = new Date(s)
    if (Number.isNaN(d.getTime())) return '—'
    return formatDate(s, locale)
}

export function countBy<T extends string>(routines: Routine[], pick: (routine: Routine) => T): Map<T, number> {
    const counts = new Map<T, number>()
    for (const routine of routines) {
        const key = pick(routine)
        counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return counts
}

export function routineKindLabel(kind: RoutineKind, t: Translate): string {
    return kind === 'agentic' ? t('tasks.routines.kind.agentic') : t('tasks.routines.kind.handler')
}

export function routineOriginLabel(origin: RoutineOrigin, t: Translate): string {
    return t(`tasks.routines.origin.${origin}`)
}

export function routineStateLabel(state: RoutineState, t: Translate): string {
    return t(`tasks.routines.state.${state}`)
}

export function originTone(origin: RoutineOrigin): string {
    if (origin === 'system') return 'bg-neutral-100 text-neutral-600'
    if (origin === 'user') return 'bg-sky-100 text-sky-700'
    return 'bg-fuchsia-100 text-fuchsia-700'
}

export function stateTone(state: RoutineState): string {
    if (state === 'enabled') return 'bg-emerald-100 text-emerald-700'
    if (state === 'paused') return 'bg-neutral-100 text-neutral-600'
    return 'bg-slate-100 text-slate-500'
}

export function scheduleExprLabel(kind: RoutineScheduleKind, t: Translate): string {
    if (kind === 'cron') return t('tasks.routines.form.scheduleExprCron')
    if (kind === 'interval') return t('tasks.routines.form.scheduleExprInterval')
    return t('tasks.routines.form.scheduleExprOnce')
}
