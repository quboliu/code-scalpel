'use client'

import { useI18n } from '@/lib/i18n'
import type { UnifiedTaskSource } from '@/lib/tasks/useUnifiedTasks'
import { cn } from '@/lib/utils'
import { TaskDataHealthNotice } from '@/components/tasks/task-data-health-notice'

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
    className?: string
}

export function UnifiedTaskSourceHealth({ unavailableSources, staleSources, className }: UnifiedTaskSourceHealthProps) {
    const { locale, t } = useI18n()
    const formatSources = (sources: UnifiedTaskSource[]) => new Intl.ListFormat(locale, {
        style: 'long',
        type: 'conjunction',
    }).format(sources.map((source) => t(SOURCE_LABEL_KEYS[source])))

    if (unavailableSources.length === 0 && staleSources.length === 0) return null

    return (
        <div className={cn('space-y-2', className)} data-testid="unified-task-source-health">
            {unavailableSources.length > 0 ? (
                <TaskDataHealthNotice variant="unavailable" testId="unified-task-sources-unavailable">
                    <p>{t('tasks.sourceHealth.unavailable', { sources: formatSources(unavailableSources) })}</p>
                </TaskDataHealthNotice>
            ) : null}
            {staleSources.length > 0 ? (
                <TaskDataHealthNotice variant="stale" testId="unified-task-sources-stale">
                    <p>{t('tasks.sourceHealth.stale', { sources: formatSources(staleSources) })}</p>
                </TaskDataHealthNotice>
            ) : null}
        </div>
    )
}
