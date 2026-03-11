'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import {
    ArrowLeft,
    CheckCircle2,
    Clock3,
    Eye,
    FileText,
    GitBranch,
    Loader2,
    MessageSquareText,
    PlayCircle,
    Workflow,
    XCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatDate, getStatusColor } from '@/lib/utils'
import type {
    Artifact,
    ArtifactFeedback,
    ArtifactReportEvidenceCoverage,
    GenerationRun,
    WorkflowStep,
} from '@/lib/api'
import type { Locale } from '@/lib/i18n'

export type ArtifactWorkspaceTab = 'content' | 'report' | 'activity'

export type WorkflowSummary = {
    steps: WorkflowStep[]
    activeStep?: WorkflowStep
    lastCompletedStep?: WorkflowStep
    totalDurationMs: number
}

export function getGenerationStatusIcon(status: GenerationRun['status']) {
    switch (status) {
        case 'success':
            return <CheckCircle2 className="h-4 w-4" />
        case 'failed':
        case 'cancelled':
            return <XCircle className="h-4 w-4" />
        case 'running':
        case 'planning':
        case 'validating':
            return <Loader2 className="h-4 w-4 animate-spin" />
        case 'pending':
        default:
            return <Clock3 className="h-4 w-4" />
    }
}

export function getArtifactStatusColor(status: string) {
    switch (status) {
        case 'published':
            return 'bg-emerald-100 text-emerald-800'
        case 'draft':
        default:
            return 'bg-amber-100 text-amber-800'
    }
}

export function getWorkflowStatusColor(status: string) {
    switch (status) {
        case 'success':
            return 'bg-emerald-100 text-emerald-800'
        case 'failed':
            return 'bg-red-100 text-red-700'
        case 'running':
            return 'bg-sky-100 text-sky-700'
        case 'skipped':
            return 'bg-slate-200 text-slate-700'
        default:
            return 'bg-amber-100 text-amber-800'
    }
}

export function canCancelRun(status: GenerationRun['status']) {
    return status === 'pending' || status === 'running'
}

export function canRetryRun(status: GenerationRun['status']) {
    return status === 'success' || status === 'failed' || status === 'cancelled'
}

export function triggerBrowserDownload(blob: Blob, filename: string) {
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
}

export function parseWorkflowSteps(value: unknown): WorkflowStep[] {
    if (!value || typeof value !== 'object') {
        return []
    }

    const workflowSteps = (value as { workflow_steps?: unknown }).workflow_steps
    if (!Array.isArray(workflowSteps)) {
        return []
    }

    return workflowSteps
        .map((item): WorkflowStep | null => {
            if (!item || typeof item !== 'object') {
                return null
            }
            const typed = item as Record<string, unknown>
            return {
                key: typeof typed.key === 'string' ? typed.key : 'unknown',
                label: typeof typed.label === 'string' ? typed.label : typeof typed.key === 'string' ? typed.key : 'Unknown',
                status: typeof typed.status === 'string' ? typed.status : 'unknown',
                started_at: typeof typed.started_at === 'string' ? typed.started_at : undefined,
                completed_at: typeof typed.completed_at === 'string' ? typed.completed_at : undefined,
                duration_ms: typeof typed.duration_ms === 'number' ? typed.duration_ms : 0,
                error: typeof typed.error === 'string' ? typed.error : undefined,
                meta: typed.meta && typeof typed.meta === 'object' ? (typed.meta as Record<string, unknown>) : undefined,
            }
        })
        .filter((item): item is WorkflowStep => Boolean(item))
}

export function summarizeWorkflowSteps(steps: WorkflowStep[]): WorkflowSummary {
    return {
        steps,
        activeStep: steps.find((step) => step.status === 'running'),
        lastCompletedStep: [...steps].reverse().find((step) => step.status === 'success' || step.status === 'failed'),
        totalDurationMs: steps.reduce((total, step) => total + step.duration_ms, 0),
    }
}

function workflowMetaLabels(
    t: (key: string, params?: Record<string, string | number>) => string,
    step: WorkflowStep,
) {
    if (!step.meta) return []

    const items: string[] = []
    if (typeof step.meta.provider === 'string' && step.meta.provider) {
        items.push(`${t('studio.workflowMetaProvider')}: ${step.meta.provider}`)
    }
    if (typeof step.meta.engine === 'string' && step.meta.engine) {
        items.push(`${t('studio.workflowMetaEngine')}: ${step.meta.engine}`)
    }
    if (typeof step.meta.candidate_hits === 'number') {
        items.push(`${t('studio.workflowMetaCandidateHits')}: ${step.meta.candidate_hits}`)
    }
    if (typeof step.meta.snippet_count === 'number') {
        items.push(`${t('studio.workflowMetaSnippetCount')}: ${step.meta.snippet_count}`)
    }
    if (typeof step.meta.content_length === 'number') {
        items.push(`${t('studio.workflowMetaContentLength')}: ${step.meta.content_length}`)
    }
    if (typeof step.meta.artifact_version === 'number') {
        items.push(`${t('studio.workflowMetaArtifactVersion')}: v${step.meta.artifact_version}`)
    }
    if (typeof step.meta.context_item_count === 'number') {
        items.push(`${t('studio.workflowMetaContextItems')}: ${step.meta.context_item_count}`)
    }
    return items
}

export function getTranslatedRunStatus(
    t: (key: string, params?: Record<string, string | number>) => string,
    status: GenerationRun['status'],
) {
    return t(`studio.status.${status}`)
}

export function WorkspaceTabButton({
    active,
    onClick,
    icon,
    label,
}: {
    active: boolean
    onClick: () => void
    icon: ReactNode
    label: string
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={[
                'inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-[0.08em] transition',
                active
                    ? 'border-[rgba(110,79,44,0.34)] bg-[var(--primary-soft)] text-[var(--primary-strong)] shadow-[0_8px_18px_rgba(21,33,42,0.08)]'
                    : 'border-[rgba(148,121,92,0.18)] bg-white/70 text-slate-500 hover:bg-white hover:text-slate-700',
            ].join(' ')}
        >
            {icon}
            {label}
        </button>
    )
}

export function SummaryTile({
    kicker,
    value,
    detail,
    icon,
}: {
    kicker: string
    value: string
    detail: string
    icon: ReactNode
}) {
    return (
        <div className="app-stat-tile min-w-0">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{kicker}</p>
                    <p className="mt-2 truncate text-lg font-bold tracking-[-0.03em] text-slate-900">{value}</p>
                    <p className="mt-1 text-sm leading-6 text-slate-600">{detail}</p>
                </div>
                <div className="rounded-full border border-[rgba(148,121,92,0.18)] bg-white/75 p-2 text-slate-700">
                    {icon}
                </div>
            </div>
        </div>
    )
}

export function WorkflowStepTimeline({
    t,
    locale,
    title,
    description,
    summary,
}: {
    t: (key: string, params?: Record<string, string | number>) => string
    locale: Locale
    title: string
    description?: string
    summary: WorkflowSummary
}) {
    return (
        <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="text-lg font-bold tracking-[-0.03em] text-slate-900">{title}</p>
                    {description ? <p className="mt-1 text-sm leading-6 text-slate-600">{description}</p> : null}
                </div>
                {summary.steps.length > 0 ? <span className="app-badge">{t('studio.workflowDuration', { duration: summary.totalDurationMs })}</span> : null}
            </div>

            {summary.steps.length === 0 ? (
                <div className="mt-4 rounded-[18px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(255,255,255,0.52)] px-4 py-5 text-sm text-slate-600">
                    {t('studio.workflowEmpty')}
                </div>
            ) : (
                <div className="mt-4 space-y-3">
                    {summary.steps.map((step, index) => {
                        const metaItems = workflowMetaLabels(t, step)
                        return (
                            <div key={`${step.key}-${index}`} className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.72)] p-4">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-semibold ${getWorkflowStatusColor(step.status)}`}>
                                                {t(`studio.workflowStatus.${step.status}`)}
                                            </span>
                                            <span className="app-badge">{step.key}</span>
                                        </div>
                                        <p className="mt-3 text-sm font-semibold text-slate-900">{step.label}</p>
                                    </div>
                                    <div className="text-right text-xs text-slate-500">
                                        <p>{t('studio.workflowDuration', { duration: step.duration_ms })}</p>
                                        {step.started_at ? <p className="mt-1">{t('studio.workflowStartedAt', { date: formatDate(step.started_at, locale) })}</p> : null}
                                        {step.completed_at ? <p className="mt-1">{t('studio.workflowCompletedAt', { date: formatDate(step.completed_at, locale) })}</p> : null}
                                    </div>
                                </div>
                                {metaItems.length > 0 ? (
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        {metaItems.map((item) => (
                                            <span key={`${step.key}-${item}`} className="app-badge">
                                                {item}
                                            </span>
                                        ))}
                                    </div>
                                ) : null}
                                {step.error ? <p className="mt-3 text-sm leading-6 text-red-700">{step.error}</p> : null}
                            </div>
                        )
                    })}
                </div>
            )}
        </div>
    )
}

export function RunListCard({
    t,
    locale,
    projectId,
    run,
    onRetry,
    onCancel,
    retryPending,
    cancelPending,
}: {
    t: (key: string, params?: Record<string, string | number>) => string
    locale: Locale
    projectId: string
    run: GenerationRun
    onRetry: (runId: string) => void
    onCancel: (runId: string) => void
    retryPending?: boolean
    cancelPending?: boolean
}) {
    return (
        <div className="rounded-[20px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusColor(run.status)}`}>
                            {getGenerationStatusIcon(run.status)}
                            {getTranslatedRunStatus(t, run.status)}
                        </span>
                        <span className="app-badge">{run.mode}</span>
                    </div>
                    <p className="mt-3 truncate text-sm font-semibold text-slate-900">
                        {run.template?.name || t('common.notAvailable')}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{formatDate(run.created_at, locale)}</p>
                    {parseWorkflowSteps(run.context_plan).length > 0 ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                            {parseWorkflowSteps(run.context_plan).map((step) => (
                                <span key={`${run.id}-${step.key}`} className={`inline-flex items-center rounded-full px-3 py-1.5 text-[11px] font-semibold ${getWorkflowStatusColor(step.status)}`}>
                                    {step.label}
                                </span>
                            ))}
                        </div>
                    ) : null}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                    <Link href={`/projects/${projectId}/studio/runs/${run.id}`}>
                        <Button size="sm" variant="outline">
                            <Eye className="mr-1.5 h-4 w-4" />
                            {t('studio.openRun')}
                        </Button>
                    </Link>
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={!canRetryRun(run.status)}
                        isLoading={retryPending}
                        onClick={() => onRetry(run.id)}
                    >
                        {t('studio.retryAction')}
                    </Button>
                    <Button
                        size="sm"
                        variant="destructive"
                        disabled={!canCancelRun(run.status)}
                        isLoading={cancelPending}
                        onClick={() => onCancel(run.id)}
                    >
                        {t('studio.cancelAction')}
                    </Button>
                </div>
            </div>
            {run.error_message ? <p className="mt-3 text-xs leading-6 text-red-700">{run.error_message}</p> : null}
        </div>
    )
}

export function ArtifactListCard({
    t,
    locale,
    projectId,
    artifact,
}: {
    t: (key: string, params?: Record<string, string | number>) => string
    locale: Locale
    projectId: string
    artifact: Artifact
}) {
    return (
        <Link
            href={`/projects/${projectId}/studio/artifacts/${artifact.id}`}
            className="block rounded-[20px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4 transition hover:bg-[rgba(255,252,247,0.92)]"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-semibold ${getArtifactStatusColor(artifact.status)}`}>
                        {artifact.status}
                    </span>
                    <span className="app-badge">v{artifact.version_no}</span>
                    {artifact.parent_artifact_id ? <span className="app-badge">{t('studio.revisionBadge')}</span> : null}
                </div>
                <span className="text-xs text-slate-500">{formatDate(artifact.created_at, locale)}</span>
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-900">{artifact.title}</p>
            <p className="mt-1 line-clamp-2 text-sm leading-6 text-slate-600">{artifact.summary || artifact.preview_text || artifact.id}</p>
        </Link>
    )
}

export function RunSummaryBanner({
    t,
    locale,
    run,
}: {
    t: (key: string, params?: Record<string, string | number>) => string
    locale: Locale
    run: GenerationRun
}) {
    return (
        <div className="rounded-[24px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.84)] p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <p className="text-lg font-bold tracking-[-0.03em] text-slate-900">{run.template?.name || run.target_kind}</p>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{run.id}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusColor(run.status)}`}>
                        {getGenerationStatusIcon(run.status)}
                        {getTranslatedRunStatus(t, run.status)}
                    </span>
                    <span className="app-badge">{run.mode}</span>
                    <span className="app-badge">{run.output_language}</span>
                </div>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                    { label: t('studio.runCreatedAt'), value: formatDate(run.created_at, locale) },
                    { label: t('studio.runStartedAt'), value: run.started_at ? formatDate(run.started_at, locale) : t('common.notAvailable') },
                    { label: t('studio.runCompletedAt'), value: run.completed_at ? formatDate(run.completed_at, locale) : t('common.notAvailable') },
                    { label: t('studio.runProvider'), value: run.model_provider || t('common.notAvailable') },
                ].map((item) => (
                    <div key={item.label} className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{item.label}</p>
                        <p className="mt-2 break-all text-sm font-semibold text-slate-900">{item.value}</p>
                    </div>
                ))}
            </div>
        </div>
    )
}

export function ArtifactTabButtonGroup({
    t,
    tab,
    onChange,
}: {
    t: (key: string, params?: Record<string, string | number>) => string
    tab: ArtifactWorkspaceTab
    onChange: (tab: ArtifactWorkspaceTab) => void
}) {
    return (
        <div className="flex flex-wrap gap-2">
            <WorkspaceTabButton
                active={tab === 'content'}
                onClick={() => onChange('content')}
                icon={<FileText className="h-4 w-4" />}
                label={t('studio.tabContent')}
            />
            <WorkspaceTabButton
                active={tab === 'report'}
                onClick={() => onChange('report')}
                icon={<Workflow className="h-4 w-4" />}
                label={t('studio.tabReport')}
            />
            <WorkspaceTabButton
                active={tab === 'activity'}
                onClick={() => onChange('activity')}
                icon={<MessageSquareText className="h-4 w-4" />}
                label={t('studio.tabActivity')}
            />
        </div>
    )
}

export function EvidenceCoveragePanel({
    t,
    evidence,
}: {
    t: (key: string, params?: Record<string, string | number>) => string
    evidence?: ArtifactReportEvidenceCoverage
}) {
    if (!evidence) {
        return null
    }

    return (
        <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <p className="text-lg font-bold tracking-[-0.03em] text-slate-900">{t('studio.reportEvidenceTitle')}</p>
                    <p className="mt-1 text-sm leading-6 text-slate-600">{t('studio.reportEvidenceDescription')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <span className="app-badge">{t('studio.reportSnippetCount', { count: evidence.snippet_count })}</span>
                    <span className="app-badge">{t('studio.reportCandidateHits', { count: evidence.candidate_hits })}</span>
                </div>
            </div>
            <div className="mt-4 grid gap-3">
                {evidence.files.map((file) => (
                    <div key={`${file.file_path}-${file.start_line || 0}`} className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.72)] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900">{file.file_path}</p>
                            {typeof file.score === 'number' ? <span className="app-badge">{file.score.toFixed(0)}</span> : null}
                        </div>
                        {file.reason ? <p className="mt-2 text-sm leading-6 text-slate-600">{file.reason}</p> : null}
                    </div>
                ))}
            </div>
        </div>
    )
}

export function FeedbackList({
    locale,
    feedback,
}: {
    locale: Locale
    feedback: ArtifactFeedback[]
}) {
    if (feedback.length === 0) {
        return null
    }

    return (
        <div className="space-y-3">
            {feedback.map((item) => (
                <div key={item.id} className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="app-badge">{item.feedback_type}</span>
                            {item.rating ? <span className="app-badge">{`★ ${item.rating}`}</span> : null}
                        </div>
                        <span className="text-xs text-slate-500">{formatDate(item.created_at, locale)}</span>
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-900">{item.user_display_name || item.user_id}</p>
                    {item.comment ? <p className="mt-1 text-sm leading-6 text-slate-600">{item.comment}</p> : null}
                </div>
            ))}
        </div>
    )
}

export function StudioTopNav({
    backHref,
    backLabel,
    title,
    subtitle,
    badges,
}: {
    backHref: string
    backLabel: string
    title: string
    subtitle: string
    badges: string[]
}) {
    return (
        <>
            <div>
                <Link
                    href={backHref}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 hover:text-slate-700"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {backLabel}
                </Link>
            </div>

            <section className="app-hero-panel p-6 sm:p-7">
                <div className="app-page-header">
                    <div>
                        <p className="app-kicker">Knowledge Generation Studio</p>
                        <h1 className="app-title mt-2">{title}</h1>
                        <p className="app-subtitle mt-2 max-w-3xl">{subtitle}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs font-semibold uppercase">
                        {badges.map((badge) => (
                            <span key={badge} className="app-badge">
                                {badge}
                            </span>
                        ))}
                    </div>
                </div>
            </section>
        </>
    )
}

export function QuickLinkCard({
    href,
    kicker,
    title,
    detail,
    icon,
}: {
    href: string
    kicker: string
    title: string
    detail: string
    icon: ReactNode
}) {
    return (
        <Link href={href} className="block rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.84)] p-5 transition hover:-translate-y-0.5 hover:bg-white">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{kicker}</p>
                    <p className="mt-2 text-lg font-bold tracking-[-0.03em] text-slate-900">{title}</p>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{detail}</p>
                </div>
                <div className="rounded-full border border-[rgba(148,121,92,0.18)] bg-white/75 p-3 text-slate-700">{icon}</div>
            </div>
        </Link>
    )
}

export const studioIcons = {
    run: <PlayCircle className="h-4 w-4" />,
    artifact: <FileText className="h-4 w-4" />,
    lineage: <GitBranch className="h-4 w-4" />,
    activity: <MessageSquareText className="h-4 w-4" />,
    report: <Workflow className="h-4 w-4" />,
}
