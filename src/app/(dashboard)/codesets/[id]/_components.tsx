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
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { cn, formatDate } from '@/lib/utils'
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
            return 'bg-neutral-100 text-neutral-700'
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
            return 'bg-neutral-100 text-neutral-700'
    }
}

function getWorkflowBadgeVariant(status: string) {
    switch (status) {
        case 'success':
            return 'success' as const
        case 'failed':
            return 'destructive' as const
        case 'running':
            return 'default' as const
        case 'skipped':
            return 'secondary' as const
        default:
            return 'secondary' as const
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
            className={cn(
                'inline-flex h-8 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors',
                active
                    ? 'border-black bg-black text-white shadow-sm'
                    : 'border-transparent bg-transparent text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950'
            )}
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
        <Card className="border-black/[0.07] bg-white shadow-sm">
            <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-xs font-medium text-neutral-500">{kicker}</p>
                        <p className="mt-1 truncate text-lg font-semibold text-neutral-950">{value}</p>
                        <p className="mt-0.5 text-sm text-neutral-500">{detail}</p>
                    </div>
                    <div className="rounded-lg border border-black/[0.06] bg-neutral-50 p-2 text-neutral-500">
                        {icon}
                    </div>
                </div>
            </CardContent>
        </Card>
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
        <Card className="border-black/[0.07] bg-white shadow-sm">
            <CardHeader className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <CardTitle>{title}</CardTitle>
                        {description ? <p className="mt-1 text-sm text-neutral-500">{description}</p> : null}
                    </div>
                    {summary.steps.length > 0 ? (
                        <Badge variant="outline" className="border-black/[0.08] bg-white">{t('studio.workflowDuration', { duration: summary.totalDurationMs })}</Badge>
                    ) : null}
                </div>
            </CardHeader>
            <CardContent className="p-4 pt-0">
                {summary.steps.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-black/[0.08] bg-neutral-50/70 p-4 text-center text-sm text-neutral-500">
                        {t('studio.workflowEmpty')}
                    </div>
                ) : (
                    <div className="space-y-3" aria-live="polite">
                        {summary.steps.map((step, index) => {
                            const metaItems = workflowMetaLabels(t, step)
                            return (
                                <div key={`${step.key}-${index}`} className="rounded-xl border border-black/[0.07] bg-white p-4">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <Badge variant={getWorkflowBadgeVariant(step.status)}>
                                                    {t(`studio.workflowStatus.${step.status}`)}
                                                </Badge>
                                                <Badge variant="outline">{step.key}</Badge>
                                            </div>
                                            <p className="mt-2 text-sm font-medium text-neutral-950">{step.label}</p>
                                        </div>
                                        <div className="text-right text-xs text-neutral-500">
                                            <p>{t('studio.workflowDuration', { duration: step.duration_ms })}</p>
                                            {step.started_at ? <p className="mt-1">{t('studio.workflowStartedAt', { date: formatDate(step.started_at, locale) })}</p> : null}
                                            {step.completed_at ? <p className="mt-1">{t('studio.workflowCompletedAt', { date: formatDate(step.completed_at, locale) })}</p> : null}
                                        </div>
                                    </div>
                                    {metaItems.length > 0 ? (
                                        <div className="mt-3 flex flex-wrap gap-1.5">
                                            {metaItems.map((item) => (
                                                <Badge key={`${step.key}-${item}`} variant="secondary">
                                                    {item}
                                                </Badge>
                                            ))}
                                        </div>
                                    ) : null}
                                    {step.error ? <p className="mt-3 text-sm text-destructive">{step.error}</p> : null}
                                </div>
                            )
                        })}
                    </div>
                )}
            </CardContent>
        </Card>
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
        <div className="rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={getWorkflowBadgeVariant(run.status)} className="gap-1.5">
                            {getGenerationStatusIcon(run.status)}
                            {getTranslatedRunStatus(t, run.status)}
                        </Badge>
                        <Badge variant="outline">{run.mode}</Badge>
                    </div>
                    <p className="mt-2 truncate text-sm font-medium text-neutral-950">
                        {run.diagram_set?.name || t('common.notAvailable')}
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-500">{formatDate(run.created_at, locale)}</p>
                    {parseWorkflowSteps(run.context_plan).length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                            {parseWorkflowSteps(run.context_plan).map((step) => (
                                <Badge key={`${run.id}-${step.key}`} variant={getWorkflowBadgeVariant(step.status)} className="text-[11px]">
                                    {step.label}
                                </Badge>
                            ))}
                        </div>
                    ) : null}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                    <Link href={`/codesets/${projectId}/runs/${run.id}`}>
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
            {run.error_message ? <p className="mt-3 text-xs text-destructive">{run.error_message}</p> : null}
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
            href={`/codesets/${projectId}/artifacts/${artifact.id}`}
            className="block rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm transition-colors hover:border-black/15 hover:bg-neutral-50"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={artifact.status === 'published' ? 'success' : 'secondary'}>
                        {artifact.status}
                    </Badge>
                    <Badge variant="outline">v{artifact.version_no}</Badge>
                    {artifact.parent_artifact_id ? <Badge variant="secondary">{t('studio.revisionBadge')}</Badge> : null}
                </div>
                <span className="text-xs text-neutral-500">{formatDate(artifact.created_at, locale)}</span>
            </div>
            <p className="mt-2 text-sm font-medium text-neutral-950">{artifact.title}</p>
            <p className="mt-0.5 line-clamp-2 text-sm text-neutral-500">{artifact.summary || artifact.preview_text || artifact.id}</p>
        </Link>
    )
}

export function RunSummaryBanner({
    t,
    locale,
    run,
    isActive,
}: {
    t: (key: string, params?: Record<string, string | number>) => string
    locale: Locale
    run: GenerationRun
    /** 运行处于活跃态（轮询进行中）时显示低干扰刷新微指示。 */
    isActive?: boolean
}) {
    return (
        <Card className="border-black/[0.07] bg-white shadow-sm">
            <CardContent className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <p className="text-lg font-semibold text-neutral-950">{run.diagram_set?.name || run.target_kind}</p>
                        <p className="mt-1 text-sm text-neutral-500">{run.id}</p>
                        {isActive ? (
                            <p aria-live="polite" className="mt-2 inline-flex items-center gap-1.5 text-xs text-neutral-500">
                                <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                                {t('studio.runRefreshing')}
                            </p>
                        ) : null}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        <Badge variant={getWorkflowBadgeVariant(run.status)} className="gap-1.5">
                            {getGenerationStatusIcon(run.status)}
                            {getTranslatedRunStatus(t, run.status)}
                        </Badge>
                        <Badge variant="outline">{run.mode}</Badge>
                        <Badge variant="outline">{run.output_language}</Badge>
                    </div>
                </div>
                <Separator className="my-4" />
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                        { label: t('studio.runCreatedAt'), value: formatDate(run.created_at, locale) },
                        { label: t('studio.runStartedAt'), value: run.started_at ? formatDate(run.started_at, locale) : t('common.notAvailable') },
                        { label: t('studio.runCompletedAt'), value: run.completed_at ? formatDate(run.completed_at, locale) : t('common.notAvailable') },
                        { label: t('studio.runProvider'), value: run.model_provider || t('common.notAvailable') },
                    ].map((item) => (
                        <div key={item.label} className="rounded-xl border border-black/[0.07] bg-neutral-50/70 p-3">
                            <p className="text-xs font-medium text-neutral-500">{item.label}</p>
                            <p className="mt-1 break-all text-sm font-medium text-neutral-950">{item.value}</p>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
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
        <Card className="border-black/[0.07] bg-white shadow-sm">
            <CardHeader className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <CardTitle>{t('studio.reportEvidenceTitle')}</CardTitle>
                        <p className="mt-1 text-sm text-neutral-500">{t('studio.reportEvidenceDescription')}</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        <Badge variant="secondary">{t('studio.reportSnippetCount', { count: evidence.snippet_count })}</Badge>
                        <Badge variant="secondary">{t('studio.reportCandidateHits', { count: evidence.candidate_hits })}</Badge>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="space-y-2 p-4 pt-0">
                {evidence.files.map((file) => (
                    <div key={`${file.file_path}-${file.start_line || 0}`} className="rounded-xl border border-black/[0.07] bg-white p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-medium text-neutral-950">{file.file_path}</p>
                            {typeof file.score === 'number' ? <Badge variant="outline">{file.score.toFixed(0)}</Badge> : null}
                        </div>
                        {file.reason ? <p className="mt-1 text-sm text-neutral-500">{file.reason}</p> : null}
                    </div>
                ))}
            </CardContent>
        </Card>
    )
}

export function FeedbackList({
    locale,
    feedback,
    highlightId,
}: {
    locale: Locale
    feedback: ArtifactFeedback[]
    /** 可选：需要行级高亮的反馈 id；仅当列表中存在真实匹配项时该条目呈现高亮。 */
    highlightId?: string | null
}) {
    if (feedback.length === 0) {
        return null
    }

    return (
        <div className="space-y-2">
            {feedback.map((item) => {
                const isHighlighted = Boolean(highlightId) && item.id === highlightId
                return (
                    <div
                        key={item.id}
                        className={cn(
                            'rounded-xl border p-4 shadow-sm transition-colors',
                            isHighlighted ? 'border-blue-300 bg-blue-50/70 ring-1 ring-blue-200' : 'border-black/[0.07] bg-white'
                        )}
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                                <Badge variant="outline">{item.feedback_type}</Badge>
                                {item.rating ? <Badge variant="secondary">{`★ ${item.rating}`}</Badge> : null}
                            </div>
                            <span className="text-xs text-neutral-500">{formatDate(item.created_at, locale)}</span>
                        </div>
                        <p className="mt-2 text-sm font-medium text-neutral-950">{item.user_display_name || item.user_id}</p>
                        {item.comment ? <p className="mt-0.5 text-sm text-neutral-500">{item.comment}</p> : null}
                    </div>
                )
            })}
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
        <div className="space-y-3">
            <Link
                href={backHref}
                className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-950"
            >
                <ArrowLeft className="h-3.5 w-3.5" />
                {backLabel}
            </Link>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-neutral-950">{title}</h1>
                    <p className="mt-1 max-w-3xl text-sm text-neutral-500">{subtitle}</p>
                </div>
                <div className="flex w-full max-w-full flex-wrap gap-1.5 sm:w-auto">
                    {badges.map((badge) => (
                        <Badge key={badge} variant="outline" className="border-black/[0.08] bg-white">
                            {badge}
                        </Badge>
                    ))}
                </div>
            </div>
            <Separator />
        </div>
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
        <Link href={href} className="block rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm transition-colors hover:border-black/15 hover:bg-neutral-50">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="text-xs font-medium text-neutral-500">{kicker}</p>
                    <p className="mt-1 text-base font-semibold text-neutral-950">{title}</p>
                    <p className="mt-1 text-sm text-neutral-500">{detail}</p>
                </div>
                <div className="rounded-lg border border-black/[0.06] bg-neutral-50 p-2.5 text-neutral-500">{icon}</div>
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
