'use client'

import { Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { type TaskKind, type NormalizedStatus, TASK_KINDS } from '@/lib/tasks/types'
import { KIND_META } from './task-badges'

const STATUS_OPTIONS: (NormalizedStatus | 'all')[] = [
    'all',
    'running',
    'pending',
    'success',
    'failed',
    'stalled',
    'cancelled',
]

export interface TaskFilterState {
    kinds: Set<TaskKind>
    status: NormalizedStatus | 'all'
    language: string
    query: string
}

export function TaskFilters({
    state,
    onChange,
    languages,
    counts,
}: {
    state: TaskFilterState
    onChange: (next: TaskFilterState) => void
    languages: string[]
    counts?: Record<TaskKind, number>
}) {
    const { t } = useI18n()

    const toggleKind = (kind: TaskKind) => {
        const next = new Set(state.kinds)
        if (next.has(kind)) next.delete(kind)
        else next.add(kind)
        onChange({ ...state, kinds: next })
    }

    const hasFilters =
        state.kinds.size > 0 || state.status !== 'all' || state.language !== 'all' || state.query.trim() !== ''

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                {TASK_KINDS.map((kind) => {
                    const meta = KIND_META[kind]
                    const active = state.kinds.has(kind)
                    const count = counts?.[kind]
                    return (
                        <button
                            key={kind}
                            type="button"
                            onClick={() => toggleKind(kind)}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition',
                                active
                                    ? 'border-transparent ' + meta.tone
                                    : 'border-border text-muted-foreground hover:bg-muted'
                            )}
                        >
                            <span className={cn('h-1.5 w-1.5 rounded-full', active ? meta.dot : 'bg-muted-foreground/40')} />
                            {t(meta.labelKey)}
                            {typeof count === 'number' && (
                                <span className="tabular-nums opacity-70">{count}</span>
                            )}
                        </button>
                    )
                })}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        value={state.query}
                        onChange={(e) => onChange({ ...state, query: e.target.value })}
                        placeholder={t('tasks.filter.searchPlaceholder')}
                        className="pl-9"
                    />
                </div>
                <div className="flex gap-2">
                    <Select
                        value={state.status}
                        onChange={(e) => onChange({ ...state, status: e.target.value as NormalizedStatus | 'all' })}
                        className="h-10 w-auto min-w-[130px]"
                    >
                        {STATUS_OPTIONS.map((s) => (
                            <option key={s} value={s}>
                                {s === 'all' ? t('tasks.filter.allStatus') : t(`tasks.status.${s}`)}
                            </option>
                        ))}
                    </Select>
                    {languages.length > 0 && (
                        <Select
                            value={state.language}
                            onChange={(e) => onChange({ ...state, language: e.target.value })}
                            className="h-10 w-auto min-w-[120px]"
                        >
                            <option value="all">{t('tasks.filter.allLanguages')}</option>
                            {languages.map((lang) => (
                                <option key={lang} value={lang}>
                                    {lang}
                                </option>
                            ))}
                        </Select>
                    )}
                    {hasFilters && (
                        <button
                            type="button"
                            onClick={() =>
                                onChange({ kinds: new Set(), status: 'all', language: 'all', query: '' })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-border px-3 text-xs text-muted-foreground hover:bg-muted"
                        >
                            <X className="h-3.5 w-3.5" />
                            {t('tasks.filter.clear')}
                        </button>
                    )}
                </div>
            </div>
        </div>
    )
}
