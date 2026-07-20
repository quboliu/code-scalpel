'use client'

import { AlertCircle, AlertTriangle } from 'lucide-react'

import { useI18n } from '@/lib/i18n'
import type { UnifiedTaskSource } from '@/lib/tasks/useUnifiedTasks'

const SOURCE_LABEL_KEYS: Record<UnifiedTaskSource, string> = {
    overview: 'tasks.source.overview',
    agent: 'tasks.source.agent',
    profileCards: 'tasks.source.profileCards',
    activeSessions: 'tasks.source.activeSessions',
    routineRuns: 'tasks.source.routineRuns',
}

export interface UnifiedTaskSourceHealthProps {
    unavailableSources: UnifiedTaskSource[]
    staleSources: UnifiedTaskSource[]
}

export function UnifiedTaskSourceHealth({ unavailableSources, staleSources }: UnifiedTaskSourceHealthProps) {
    const { locale, t } = useI18n()
    const formatSources = (sources: UnifiedTaskSource[]) => new Intl.ListFormat(locale, {
        style: 'long',
        type: 'conjunction',
    }).format(sources.map((source) => t(SOURCE_LABEL_KEYS[source])))

    if (unavailableSources.length === 0 && staleSources.length === 0) return null

    return (
        <div className="space-y-2" data-testid="unified-task-source-health">
            {unavailableSources.length > 0 ? (
                <div
                    role="alert"
                    aria-atomic="true"
                    data-testid="unified-task-sources-unavailable"
                    className="flex items-start gap-2 rounded-lg border border-red-200/80 bg-red-50/80 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200"
                >
                    <AlertCircle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <p>{t('tasks.sourceHealth.unavailable', { sources: formatSources(unavailableSources) })}</p>
                </div>
            ) : null}
            {staleSources.length > 0 ? (
                <div
                    role="status"
                    aria-atomic="true"
                    data-testid="unified-task-sources-stale"
                    className="flex items-start gap-2 rounded-lg border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
                >
                    <AlertTriangle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <p>{t('tasks.sourceHealth.stale', { sources: formatSources(staleSources) })}</p>
                </div>
            ) : null}
        </div>
    )
}
