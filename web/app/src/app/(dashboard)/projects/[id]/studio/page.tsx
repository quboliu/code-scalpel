'use client'

import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import {
    ArrowLeft,
    CheckCircle2,
    Clock3,
    Download,
    Eye,
    FileText,
    GitBranch,
    Layers3,
    Loader2,
    MessageSquareText,
    PlayCircle,
    Sparkles,
    Workflow,
    XCircle,
} from 'lucide-react'
import { ApiError, api, type Artifact, type ArtifactFeedback, type GenerationRun, type WorkflowStep } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { formatDate, getStatusColor } from '@/lib/utils'
import { useI18n, type Locale } from '@/lib/i18n'

type ArtifactWorkspaceTab = 'overview' | 'content' | 'report' | 'activity'

type WorkflowSummary = {
    steps: WorkflowStep[]
    activeStep?: WorkflowStep
    lastCompletedStep?: WorkflowStep
    totalDurationMs: number
}

function getGenerationStatusIcon(status: GenerationRun['status']) {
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

function getTranslatedRunStatus(t: (key: string, params?: Record<string, string | number>) => string, status: GenerationRun['status']) {
    return t(`studio.status.${status}`)
}

function getArtifactStatusColor(status: string) {
    switch (status) {
        case 'published':
            return 'bg-emerald-100 text-emerald-800'
        case 'draft':
        default:
            return 'bg-amber-100 text-amber-800'
    }
}

function getWorkflowStatusColor(status: string) {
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

function canCancelRun(status: GenerationRun['status']) {
    return status === 'pending' || status === 'running'
}

function canRetryRun(status: GenerationRun['status']) {
    return status === 'success' || status === 'failed' || status === 'cancelled'
}

function triggerBrowserDownload(blob: Blob, filename: string) {
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
}

function parseWorkflowSteps(value: unknown): WorkflowStep[] {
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

function summarizeWorkflowSteps(steps: WorkflowStep[]): WorkflowSummary {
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

function WorkspaceTabButton({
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

function SummaryTile({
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

function WorkflowStepTimeline({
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

export default function ProjectStudioPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const queryClient = useQueryClient()

    const [mode, setMode] = useState<'document' | 'diagram'>('document')
    const [selectedTemplateId, setSelectedTemplateId] = useState('')
    const [outputLanguage, setOutputLanguage] = useState('zh')
    const [goal, setGoal] = useState('')
    const [scopeNotes, setScopeNotes] = useState('')
    const [selectedArtifactId, setSelectedArtifactId] = useState('')
    const [workspaceTab, setWorkspaceTab] = useState<ArtifactWorkspaceTab>('overview')
    const [feedbackType, setFeedbackType] = useState<ArtifactFeedback['feedback_type']>('needs_revision')
    const [feedbackRating, setFeedbackRating] = useState('3')
    const [feedbackComment, setFeedbackComment] = useState('')
    const [revisionComment, setRevisionComment] = useState('')
    const [runError, setRunError] = useState('')
    const [runNotice, setRunNotice] = useState('')

    const projectQuery = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const templatesQuery = useQuery({
        queryKey: ['templates', 'studio'],
        queryFn: () => api.templates.list({ page: 1, page_size: 100 }),
    })

    const availableTemplates = useMemo(() => {
        return (templatesQuery.data?.templates || []).filter((template) => template.kind === mode)
    }, [mode, templatesQuery.data?.templates])

    useEffect(() => {
        if (availableTemplates.length === 0) {
            setSelectedTemplateId('')
            return
        }
        if (!selectedTemplateId || !availableTemplates.some((template) => template.id === selectedTemplateId)) {
            setSelectedTemplateId(availableTemplates[0].id)
        }
    }, [availableTemplates, selectedTemplateId])

    const selectedTemplateQuery = useQuery({
        queryKey: ['template', selectedTemplateId, 'studio'],
        queryFn: () => api.templates.get(selectedTemplateId),
        enabled: Boolean(selectedTemplateId),
    })

    const previewVersionId =
        selectedTemplateQuery.data?.default_version?.id ||
        selectedTemplateQuery.data?.latest_version?.id ||
        ''

    const previewVersionQuery = useQuery({
        queryKey: ['template-version', selectedTemplateId, previewVersionId, 'studio'],
        queryFn: () => api.templates.getVersion(selectedTemplateId, previewVersionId),
        enabled: Boolean(selectedTemplateId && previewVersionId),
    })

    const runsQuery = useQuery({
        queryKey: ['generation-runs', projectId],
        queryFn: () => api.generation.list(projectId),
        refetchInterval: 10000,
        enabled: Boolean(projectId),
    })

    const artifactsQuery = useQuery({
        queryKey: ['artifacts', projectId],
        queryFn: () => api.artifacts.list(projectId, { page: 1, page_size: 8 }),
        refetchInterval: 10000,
        enabled: Boolean(projectId),
    })

    const selectedTemplate = selectedTemplateQuery.data
    const previewVersion = previewVersionQuery.data
    const runs = runsQuery.data?.runs || []
    const latestRun = runs[0]
    const artifacts = artifactsQuery.data?.artifacts || []

    useEffect(() => {
        if (artifacts.length === 0) {
            setSelectedArtifactId('')
            return
        }
        if (!selectedArtifactId || !artifacts.some((artifact) => artifact.id === selectedArtifactId)) {
            setSelectedArtifactId(artifacts[0].id)
        }
    }, [artifacts, selectedArtifactId])

    const selectedArtifact = useMemo(() => {
        return artifacts.find((artifact) => artifact.id === selectedArtifactId) || artifacts[0]
    }, [artifacts, selectedArtifactId])

    const artifactContentQuery = useQuery({
        queryKey: ['artifact-content', selectedArtifact?.id],
        queryFn: () => api.artifacts.getContent(selectedArtifact!.id),
        refetchInterval: 10000,
        enabled: Boolean(selectedArtifact?.id),
    })

    const artifactFeedbackQuery = useQuery({
        queryKey: ['artifact-feedback', selectedArtifact?.id],
        queryFn: () => api.artifacts.listFeedback(selectedArtifact!.id),
        refetchInterval: 10000,
        enabled: Boolean(selectedArtifact?.id),
    })

    const artifactReportQuery = useQuery({
        queryKey: ['artifact-report', selectedArtifact?.id],
        queryFn: () => api.artifacts.getReport(selectedArtifact!.id),
        refetchInterval: 10000,
        enabled: Boolean(selectedArtifact?.id),
    })

    const artifactLineageQuery = useQuery({
        queryKey: ['artifact-lineage', selectedArtifact?.id],
        queryFn: () => api.artifacts.getLineage(selectedArtifact!.id),
        refetchInterval: 10000,
        enabled: Boolean(selectedArtifact?.id),
    })

    const createRunMutation = useMutation({
        mutationFn: () => {
            if (!selectedTemplate || !previewVersionId) {
                throw new Error(t('studio.generateDisabled'))
            }

            return api.generation.create(projectId, {
                mode,
                target_kind: selectedTemplate.slug,
                template_id: selectedTemplate.id,
                template_version_id: previewVersionId,
                output_language: outputLanguage as 'zh' | 'en',
                request_config: {
                    goal: goal.trim(),
                    scope_notes: scopeNotes.trim(),
                    template_slug: selectedTemplate.slug,
                },
            })
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['generation-runs', projectId] })
            queryClient.invalidateQueries({ queryKey: ['artifacts', projectId] })
            setRunError('')
            setRunNotice(t('studio.generateSuccess'))
        },
        onError: (error) => {
            if (error instanceof ApiError) {
                setRunError(error.message || t('studio.generateError'))
                return
            }
            setRunError(error instanceof Error ? error.message : t('studio.generateError'))
        },
    })

    const cancelRunMutation = useMutation({
        mutationFn: (runId: string) => api.generation.cancel(runId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['generation-runs', projectId] })
            queryClient.invalidateQueries({ queryKey: ['artifacts', projectId] })
            setRunError('')
            setRunNotice(t('studio.cancelSuccess'))
        },
        onError: (error) => {
            if (error instanceof ApiError) {
                setRunError(error.message || t('studio.cancelError'))
                return
            }
            setRunError(error instanceof Error ? error.message : t('studio.cancelError'))
        },
    })

    const retryRunMutation = useMutation({
        mutationFn: (runId: string) => api.generation.retry(runId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['generation-runs', projectId] })
            queryClient.invalidateQueries({ queryKey: ['artifacts', projectId] })
            setRunError('')
            setRunNotice(t('studio.retrySuccess'))
        },
        onError: (error) => {
            if (error instanceof ApiError) {
                setRunError(error.message || t('studio.retryError'))
                return
            }
            setRunError(error instanceof Error ? error.message : t('studio.retryError'))
        },
    })

    const feedbackMutation = useMutation({
        mutationFn: () => {
            if (!selectedArtifact) {
                throw new Error(t('studio.noArtifacts'))
            }

            return api.artifacts.createFeedback(selectedArtifact.id, {
                feedback_type: feedbackType,
                rating: feedbackRating ? Number(feedbackRating) : undefined,
                comment: feedbackComment.trim() || undefined,
            })
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['artifact-feedback', selectedArtifact?.id] })
            setFeedbackComment('')
            setRunError('')
            setRunNotice(t('studio.feedbackSuccess'))
        },
        onError: (error) => {
            if (error instanceof ApiError) {
                setRunError(error.message || t('studio.feedbackError'))
                return
            }
            setRunError(error instanceof Error ? error.message : t('studio.feedbackError'))
        },
    })

    const revisionMutation = useMutation({
        mutationFn: () => {
            if (!selectedArtifact) {
                throw new Error(t('studio.noArtifacts'))
            }

            return api.artifacts.createRevision(selectedArtifact.id, {
                comment: revisionComment.trim() || undefined,
            })
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['generation-runs', projectId] })
            queryClient.invalidateQueries({ queryKey: ['artifacts', projectId] })
            setRevisionComment('')
            setRunError('')
            setRunNotice(t('studio.revisionSuccess'))
        },
        onError: (error) => {
            if (error instanceof ApiError) {
                setRunError(error.message || t('studio.revisionError'))
                return
            }
            setRunError(error instanceof Error ? error.message : t('studio.revisionError'))
        },
    })

    const handleCreateRun = async () => {
        setRunError('')
        setRunNotice('')
        await createRunMutation.mutateAsync()
    }

    const handleCancelRun = async (runId: string) => {
        setRunError('')
        setRunNotice('')
        await cancelRunMutation.mutateAsync(runId)
    }

    const handleRetryRun = async (runId: string) => {
        setRunError('')
        setRunNotice('')
        await retryRunMutation.mutateAsync(runId)
    }

    const handleSubmitFeedback = async () => {
        setRunError('')
        setRunNotice('')
        await feedbackMutation.mutateAsync()
    }

    const handleCreateRevision = async () => {
        setRunError('')
        setRunNotice('')
        await revisionMutation.mutateAsync()
    }

    const handleDownloadArtifact = async () => {
        if (!selectedArtifact) return
        setRunError('')
        setRunNotice('')
        try {
            const result = await api.artifacts.download(selectedArtifact.id)
            triggerBrowserDownload(result.blob, result.filename || `${selectedArtifact.id}.txt`)
            setRunNotice(t('studio.downloadArtifactSuccess'))
        } catch (error) {
            if (error instanceof ApiError) {
                setRunError(error.message || t('studio.downloadArtifactError'))
                return
            }
            setRunError(error instanceof Error ? error.message : t('studio.downloadArtifactError'))
        }
    }

    const handleDownloadReport = async () => {
        if (!selectedArtifact) return
        setRunError('')
        setRunNotice('')
        try {
            const result = await api.artifacts.downloadReport(selectedArtifact.id)
            triggerBrowserDownload(result.blob, result.filename || `${selectedArtifact.id}-generation-report.md`)
            setRunNotice(t('studio.downloadReportSuccess'))
        } catch (error) {
            if (error instanceof ApiError) {
                setRunError(error.message || t('studio.downloadReportError'))
                return
            }
            setRunError(error instanceof Error ? error.message : t('studio.downloadReportError'))
        }
    }

    if (projectQuery.isLoading || templatesQuery.isLoading || runsQuery.isLoading || artifactsQuery.isLoading) {
        return (
            <div className="flex flex-1 items-center justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary-600" />
            </div>
        )
    }

    if (!projectQuery.data) {
        return (
            <div className="rounded-[24px] border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-700">
                {t('studio.projectMissing')}
            </div>
        )
    }

    const project = projectQuery.data
    const selectedArtifactContent = artifactContentQuery.data?.inline_content
    const selectedArtifactFeedback = artifactFeedbackQuery.data?.feedback || []
    const selectedArtifactReport = artifactReportQuery.data
    const selectedArtifactLineage = artifactLineageQuery.data?.artifacts || (selectedArtifact ? [selectedArtifact] : [])
    const latestRunWorkflow = summarizeWorkflowSteps(parseWorkflowSteps(latestRun?.context_plan))
    const selectedArtifactWorkflow = summarizeWorkflowSteps(selectedArtifactReport?.workflow_steps || [])
    const selectedArtifactEvidence = selectedArtifactReport?.evidence_coverage
    const canCreateRun = Boolean(selectedTemplate && previewVersionId && goal.trim())
    const artifactCount = artifacts.length
    const feedbackCount = selectedArtifactFeedback.length
    const lineageCount = selectedArtifactLineage.length
    const selectedArtifactLineageIndex = selectedArtifact
        ? selectedArtifactLineage.findIndex((artifact) => artifact.id === selectedArtifact.id)
        : -1
    const selectedArtifactLineagePosition =
        selectedArtifactLineageIndex >= 0 ? `${selectedArtifactLineageIndex + 1}/${lineageCount}` : t('common.notAvailable')

    return (
        <div className="app-page gap-4">
            <div>
                <Link
                    href={`/projects/${projectId}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 hover:text-slate-700"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {t('common.backToProject')}
                </Link>
            </div>

            <section className="app-hero-panel p-6 sm:p-7">
                <div className="app-page-header">
                    <div>
                        <p className="app-kicker">{t('studio.kicker')}</p>
                        <h1 className="app-title mt-2">{t('studio.title')}</h1>
                        <p className="app-subtitle mt-2 max-w-3xl">{t('studio.subtitle')}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs font-semibold uppercase">
                        <span className="app-badge">{project.name}</span>
                        <span className="app-badge">{project.language || t('common.notAvailable')}</span>
                        <span className="app-badge">{mode}</span>
                    </div>
                </div>
            </section>

            {runNotice ? (
                <div className="rounded-[22px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
                    {runNotice}
                </div>
            ) : null}

            {runError ? (
                <div className="rounded-[22px] border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                    {runError}
                </div>
            ) : null}

            <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
                <div className="space-y-4 xl:sticky xl:top-4 xl:self-start">
                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.configureTitle')}</CardTitle>
                            <p className="text-sm leading-6 text-slate-600">{t('studio.configureDescription')}</p>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
                                <label>
                                    <span className="app-field-label">{t('studio.fields.mode')}</span>
                                    <select className="app-input-base h-12" value={mode} onChange={(event) => setMode(event.target.value as 'document' | 'diagram')}>
                                        <option value="document">{t('templates.kind.document')}</option>
                                        <option value="diagram">{t('templates.kind.diagram')}</option>
                                    </select>
                                </label>

                                <label>
                                    <span className="app-field-label">{t('studio.fields.outputLanguage')}</span>
                                    <select className="app-input-base h-12" value={outputLanguage} onChange={(event) => setOutputLanguage(event.target.value)}>
                                        <option value="zh">中文</option>
                                        <option value="en">English</option>
                                    </select>
                                </label>
                            </div>

                            <label>
                                <span className="app-field-label">{t('studio.fields.template')}</span>
                                <select
                                    className="app-input-base h-12"
                                    value={selectedTemplateId}
                                    onChange={(event) => setSelectedTemplateId(event.target.value)}
                                    disabled={availableTemplates.length === 0}
                                >
                                    {availableTemplates.length === 0 ? <option value="">{t('studio.noTemplates')}</option> : null}
                                    {availableTemplates.map((template) => (
                                        <option key={template.id} value={template.id}>
                                            {template.name}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <Input
                                label={t('studio.fields.goal')}
                                value={goal}
                                onChange={(event) => setGoal(event.target.value)}
                                placeholder={t('studio.goalPlaceholder')}
                            />

                            <label>
                                <span className="app-field-label">{t('studio.fields.scopeNotes')}</span>
                                <textarea
                                    className="app-input-base min-h-[132px]"
                                    value={scopeNotes}
                                    onChange={(event) => setScopeNotes(event.target.value)}
                                    placeholder={t('studio.scopePlaceholder')}
                                />
                            </label>

                            <div className="rounded-[20px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,248,240,0.82)] p-4">
                                <p className="text-sm font-semibold text-slate-900">{t('studio.executionPendingTitle')}</p>
                                <p className="mt-1 text-sm leading-6 text-slate-600">{t('studio.executionPendingDescription')}</p>
                            </div>

                            <div className="flex flex-wrap gap-3">
                                <Button onClick={handleCreateRun} isLoading={createRunMutation.isPending} disabled={!canCreateRun} className="flex-1">
                                    <Sparkles className="mr-1.5 h-4 w-4" />
                                    {canCreateRun ? t('studio.generateAction') : t('studio.generateDisabled')}
                                </Button>
                                <Link href="/templates">
                                    <Button variant="outline">{t('studio.manageTemplates')}</Button>
                                </Link>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.previewTitle')}</CardTitle>
                            <p className="text-sm leading-6 text-slate-600">{t('studio.previewDescription')}</p>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {!selectedTemplate ? (
                                <div className="rounded-[20px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(255,255,255,0.52)] px-4 py-5 text-sm text-slate-600">
                                    {t('studio.noTemplates')}
                                </div>
                            ) : (
                                <>
                                    <div className="rounded-[20px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.7)] p-4">
                                        <div className="flex items-start justify-between gap-3">
                                            <div>
                                                <p className="text-base font-bold tracking-[-0.03em] text-slate-900">{selectedTemplate.name}</p>
                                                <p className="mt-2 text-sm leading-6 text-slate-600">{selectedTemplate.summary || selectedTemplate.slug}</p>
                                            </div>
                                            <Link href={`/templates/${selectedTemplate.id}`}>
                                                <Button size="sm" variant="outline">
                                                    <Eye className="mr-1.5 h-4 w-4" />
                                                    {t('studio.openTemplate')}
                                                </Button>
                                            </Link>
                                        </div>
                                        <div className="mt-4 flex flex-wrap gap-2">
                                            <span className="app-badge">{selectedTemplate.kind}</span>
                                            <span className="app-badge">{selectedTemplate.engine}</span>
                                            <span className="app-badge">
                                                {t('studio.defaultVersion')} {selectedTemplate.default_version ? `v${selectedTemplate.default_version.version_no}` : t('templateDetail.noVersions')}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="rounded-[20px] border border-[rgba(148,121,92,0.18)] bg-slate-950 p-4 text-slate-100">
                                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">{t('studio.previewBody')}</p>
                                        <pre className="mt-3 max-h-[240px] overflow-auto whitespace-pre-wrap text-sm leading-7">
                                            {previewVersion?.template_body || t('studio.previewUnavailable')}
                                        </pre>
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.recentRunsTitle')}</CardTitle>
                            <p className="text-sm leading-6 text-slate-600">{t('studio.recentRunsDescription')}</p>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            {runs.length === 0 ? (
                                <div className="rounded-[20px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(248,243,237,0.54)] px-4 py-5 text-sm text-slate-600">
                                    {t('studio.noRuns')}
                                </div>
                            ) : (
                                runs.slice(0, 5).map((run) => (
                                    <div key={run.id} className="rounded-[20px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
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
                                                    {run.template?.name || selectedTemplate?.name || t('common.notAvailable')}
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
                                            <div className="flex shrink-0 gap-2">
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={!canRetryRun(run.status)}
                                                    isLoading={retryRunMutation.isPending}
                                                    onClick={() => handleRetryRun(run.id)}
                                                >
                                                    {t('studio.retryAction')}
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="destructive"
                                                    disabled={!canCancelRun(run.status)}
                                                    isLoading={cancelRunMutation.isPending}
                                                    onClick={() => handleCancelRun(run.id)}
                                                >
                                                    {t('studio.cancelAction')}
                                                </Button>
                                            </div>
                                        </div>
                                        {run.error_message ? <p className="mt-3 text-xs leading-6 text-red-700">{run.error_message}</p> : null}
                                    </div>
                                ))
                            )}
                        </CardContent>
                    </Card>

                    <WorkflowStepTimeline
                        t={t}
                        locale={locale}
                        title={t('studio.latestRunWorkflowTitle')}
                        description={t('studio.latestRunWorkflowDescription')}
                        summary={latestRunWorkflow}
                    />
                </div>

                <div className="space-y-4">
                    <div className="grid gap-4 lg:grid-cols-3 xl:grid-cols-6">
                        <SummaryTile
                            kicker={t('studio.summaryLatestRun')}
                            value={latestRun ? getTranslatedRunStatus(t, latestRun.status) : t('studio.noRuns')}
                            detail={latestRun ? formatDate(latestRun.created_at, locale) : t('studio.summaryNoRunDetail')}
                            icon={<PlayCircle className="h-4 w-4" />}
                        />
                        <SummaryTile
                            kicker={t('studio.summaryArtifacts')}
                            value={String(artifactCount)}
                            detail={selectedArtifact ? selectedArtifact.title : t('studio.noArtifacts')}
                            icon={<Layers3 className="h-4 w-4" />}
                        />
                        <SummaryTile
                            kicker={t('studio.summarySelectedArtifact')}
                            value={selectedArtifact ? `v${selectedArtifact.version_no}` : t('common.notAvailable')}
                            detail={selectedArtifact ? t('studio.summaryLineageDetail', { position: selectedArtifactLineagePosition }) : t('studio.summaryPrimaryArtifact')}
                            icon={<FileText className="h-4 w-4" />}
                        />
                        <SummaryTile
                            kicker={t('studio.lineageTitle')}
                            value={String(lineageCount)}
                            detail={selectedArtifact ? t('studio.lineagePositionBadge', { position: selectedArtifactLineagePosition }) : t('studio.noArtifacts')}
                            icon={<GitBranch className="h-4 w-4" />}
                        />
                        <SummaryTile
                            kicker={t('studio.summaryFeedback')}
                            value={String(feedbackCount)}
                            detail={selectedArtifact ? t('studio.summaryFeedbackDetail') : t('studio.noArtifacts')}
                            icon={<MessageSquareText className="h-4 w-4" />}
                        />
                        <SummaryTile
                            kicker={t('studio.summaryWorkflow')}
                            value={latestRunWorkflow.activeStep?.label || latestRunWorkflow.lastCompletedStep?.label || t('common.notAvailable')}
                            detail={
                                latestRunWorkflow.steps.length > 0
                                    ? t('studio.workflowDuration', { duration: latestRunWorkflow.totalDurationMs })
                                    : t('studio.summaryWorkflowDetail')
                            }
                            icon={<Workflow className="h-4 w-4" />}
                        />
                    </div>

                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.browserTitle')}</CardTitle>
                            <p className="text-sm leading-6 text-slate-600">{t('studio.browserDescription')}</p>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {artifacts.length === 0 ? (
                                <div className="rounded-[20px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(248,243,237,0.54)] px-4 py-5 text-sm text-slate-600">
                                    {t('studio.noArtifacts')}
                                </div>
                            ) : (
                                <>
                                    <div className="grid gap-3 lg:grid-cols-2">
                                        {artifacts.map((artifact) => {
                                            const isSelected = artifact.id === selectedArtifact?.id
                                            return (
                                                <button
                                                    key={artifact.id}
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedArtifactId(artifact.id)
                                                        setWorkspaceTab('overview')
                                                    }}
                                                    className={[
                                                        'rounded-[20px] border p-4 text-left transition',
                                                        isSelected
                                                            ? 'border-[rgba(110,79,44,0.34)] bg-[rgba(255,248,240,0.92)] shadow-[0_16px_28px_rgba(21,33,42,0.08)]'
                                                            : 'border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] hover:bg-[rgba(255,252,247,0.92)]',
                                                    ].join(' ')}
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
                                                </button>
                                            )
                                        })}
                                    </div>

                                    {selectedArtifact ? (
                                        <div className="rounded-[24px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.84)] p-5">
                                            <div className="flex flex-wrap items-start justify-between gap-4">
                                                <div>
                                                    <p className="text-lg font-bold tracking-[-0.03em] text-slate-900">{selectedArtifact.title}</p>
                                                    <p className="mt-2 text-sm leading-6 text-slate-600">
                                                        {selectedArtifact.summary || selectedArtifact.preview_text || selectedArtifact.id}
                                                    </p>
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    <span className="app-badge">{selectedArtifact.engine}</span>
                                                    <span className="app-badge">{selectedArtifact.artifact_type}</span>
                                                    <span className="app-badge">v{selectedArtifact.version_no}</span>
                                                    {lineageCount > 1 ? <span className="app-badge">{t('studio.lineageCountBadge', { count: lineageCount })}</span> : null}
                                                </div>
                                            </div>

                                            <div className="mt-5 flex flex-wrap gap-2">
                                                <WorkspaceTabButton
                                                    active={workspaceTab === 'overview'}
                                                    onClick={() => setWorkspaceTab('overview')}
                                                    icon={<Eye className="h-4 w-4" />}
                                                    label={t('studio.tabOverview')}
                                                />
                                                <WorkspaceTabButton
                                                    active={workspaceTab === 'content'}
                                                    onClick={() => setWorkspaceTab('content')}
                                                    icon={<FileText className="h-4 w-4" />}
                                                    label={t('studio.tabContent')}
                                                />
                                                <WorkspaceTabButton
                                                    active={workspaceTab === 'report'}
                                                    onClick={() => setWorkspaceTab('report')}
                                                    icon={<Workflow className="h-4 w-4" />}
                                                    label={t('studio.tabReport')}
                                                />
                                                <WorkspaceTabButton
                                                    active={workspaceTab === 'activity'}
                                                    onClick={() => setWorkspaceTab('activity')}
                                                    icon={<MessageSquareText className="h-4 w-4" />}
                                                    label={t('studio.tabActivity')}
                                                />
                                            </div>

                                            {workspaceTab === 'overview' ? (
                                                <div className="mt-5 space-y-4">
                                                    <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-5">
                                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                                            <div>
                                                                <p className="text-lg font-bold tracking-[-0.03em] text-slate-900">{t('studio.lineageTitle')}</p>
                                                                <p className="mt-1 text-sm leading-6 text-slate-600">{t('studio.lineageDescription')}</p>
                                                            </div>
                                                            <div className="flex flex-wrap gap-2">
                                                                <span className="app-badge">{t('studio.lineageCountBadge', { count: lineageCount })}</span>
                                                                <span className="app-badge">{t('studio.lineagePositionBadge', { position: selectedArtifactLineagePosition })}</span>
                                                            </div>
                                                        </div>

                                                        <div className="mt-4 grid gap-3 lg:grid-cols-2">
                                                            {selectedArtifactLineage.map((artifact, index) => {
                                                                const isActive = artifact.id === selectedArtifact.id
                                                                const isRoot = index === 0
                                                                const isLatest = index === selectedArtifactLineage.length - 1
                                                                return (
                                                                    <button
                                                                        key={`lineage-${artifact.id}`}
                                                                        type="button"
                                                                        onClick={() => setSelectedArtifactId(artifact.id)}
                                                                        className={[
                                                                            'rounded-[18px] border p-4 text-left transition',
                                                                            isActive
                                                                                ? 'border-[rgba(110,79,44,0.34)] bg-[rgba(255,248,240,0.92)] shadow-[0_12px_24px_rgba(21,33,42,0.08)]'
                                                                                : 'border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.7)] hover:bg-[rgba(255,252,247,0.92)]',
                                                                        ].join(' ')}
                                                                    >
                                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                                            <div className="flex flex-wrap items-center gap-2">
                                                                                <span className="app-badge">v{artifact.version_no}</span>
                                                                                {artifact.parent_artifact_id ? <span className="app-badge">{t('studio.revisionBadge')}</span> : null}
                                                                                {isRoot ? <span className="app-badge">{t('studio.lineageRootBadge')}</span> : null}
                                                                                {isLatest ? <span className="app-badge">{t('studio.lineageLatestBadge')}</span> : null}
                                                                                {isActive ? <span className="app-badge">{t('studio.lineageCurrentBadge')}</span> : null}
                                                                            </div>
                                                                            <span className="text-xs text-slate-500">{formatDate(artifact.created_at, locale)}</span>
                                                                        </div>
                                                                        <p className="mt-3 text-sm font-semibold text-slate-900">{artifact.title}</p>
                                                                        <p className="mt-1 line-clamp-2 text-sm leading-6 text-slate-600">
                                                                            {artifact.summary || artifact.preview_text || artifact.id}
                                                                        </p>
                                                                    </button>
                                                                )
                                                            })}
                                                        </div>
                                                    </div>

                                                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                                        {[
                                                            { label: t('studio.artifactRun'), value: selectedArtifact.run?.id || t('common.notAvailable') },
                                                            { label: t('studio.artifactCreatedAt'), value: formatDate(selectedArtifact.created_at, locale) },
                                                            { label: t('studio.artifactStorage'), value: artifactContentQuery.data?.storage || 'inline' },
                                                            { label: t('studio.artifactVersionNo'), value: `v${selectedArtifact.version_no}` },
                                                            { label: t('studio.artifactParent'), value: selectedArtifact.parent_artifact_id || t('studio.lineageRootValue') },
                                                            { label: t('studio.lineagePath'), value: selectedArtifactLineagePosition },
                                                            { label: t('studio.artifactEngine'), value: selectedArtifact.engine },
                                                        ].map((item) => (
                                                            <div key={item.label} className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                                                                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{item.label}</p>
                                                                <p className="mt-2 break-all text-sm font-semibold text-slate-900">{item.value}</p>
                                                            </div>
                                                        ))}
                                                    </div>

                                                    <div className="flex flex-wrap gap-3">
                                                        <Button size="sm" variant="secondary" onClick={handleDownloadArtifact}>
                                                            <Download className="mr-1.5 h-4 w-4" />
                                                            {t('studio.downloadArtifactAction')}
                                                        </Button>
                                                        <Button size="sm" variant="secondary" onClick={handleDownloadReport}>
                                                            <FileText className="mr-1.5 h-4 w-4" />
                                                            {t('studio.downloadReportAction')}
                                                        </Button>
                                                    </div>

                                                    {selectedArtifact.run ? (
                                                        <div className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                                                            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{t('studio.latestRunTitle')}</p>
                                                            <div className="mt-3 flex flex-wrap items-center gap-2">
                                                                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusColor(selectedArtifact.run.status)}`}>
                                                                    {getGenerationStatusIcon(selectedArtifact.run.status)}
                                                                    {getTranslatedRunStatus(t, selectedArtifact.run.status)}
                                                                </span>
                                                                <span className="app-badge">{selectedArtifact.run.template_name}</span>
                                                                <span className="app-badge">v{selectedArtifact.run.template_version_no}</span>
                                                            </div>
                                                        </div>
                                                    ) : null}

                                                    <WorkflowStepTimeline
                                                        t={t}
                                                        locale={locale}
                                                        title={t('studio.workflowTitle')}
                                                        description={t('studio.workflowDescription')}
                                                        summary={selectedArtifactWorkflow}
                                                    />
                                                </div>
                                            ) : null}

                                            {workspaceTab === 'content' ? (
                                                <div className="mt-5 rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-slate-950 p-5 text-slate-100">
                                                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">{t('studio.artifactContentTitle')}</p>
                                                    <pre className="mt-3 max-h-[640px] overflow-auto whitespace-pre-wrap text-sm leading-7">
                                                        {selectedArtifactContent || t('studio.artifactContentUnavailable')}
                                                    </pre>
                                                </div>
                                            ) : null}

                                            {workspaceTab === 'report' ? (
                                                <div className="mt-5 space-y-4">
                                                    {!selectedArtifactReport ? (
                                                        <div className="rounded-[20px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(255,255,255,0.52)] px-4 py-5 text-sm text-slate-600">
                                                            {t('studio.reportUnavailable')}
                                                        </div>
                                                    ) : (
                                                        <>
                                                            <WorkflowStepTimeline
                                                                t={t}
                                                                locale={locale}
                                                                title={t('studio.reportWorkflowTitle')}
                                                                description={t('studio.reportWorkflowDescription')}
                                                                summary={selectedArtifactWorkflow}
                                                            />

                                                            <div className="grid gap-3 sm:grid-cols-2">
                                                                <div className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                                                                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{t('studio.reportGeneratedAt')}</p>
                                                                    <p className="mt-2 text-sm font-semibold text-slate-900">{formatDate(selectedArtifactReport.generated_at, locale)}</p>
                                                                </div>
                                                                <div className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                                                                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{t('studio.reportFilename')}</p>
                                                                    <p className="mt-2 break-all text-sm font-semibold text-slate-900">{selectedArtifactReport.filename}</p>
                                                                </div>
                                                            </div>

                                                            <div className="grid gap-3 sm:grid-cols-2">
                                                                <div className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                                                                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{t('studio.reportEvidenceTitle')}</p>
                                                                    <p className="mt-2 text-sm font-semibold text-slate-900">{selectedArtifactEvidence?.snippet_count || 0}</p>
                                                                    <p className="mt-1 text-sm leading-6 text-slate-600">
                                                                        {selectedArtifactEvidence?.enabled
                                                                            ? `${t('studio.workflowMetaCandidateHits')}: ${selectedArtifactEvidence.candidate_hits}`
                                                                            : t('studio.workflowEmpty')}
                                                                    </p>
                                                                </div>
                                                                <div className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                                                                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{t('studio.summaryWorkflow')}</p>
                                                                    <p className="mt-2 text-sm font-semibold text-slate-900">
                                                                        {selectedArtifactWorkflow.activeStep?.label || selectedArtifactWorkflow.lastCompletedStep?.label || t('common.notAvailable')}
                                                                    </p>
                                                                    <p className="mt-1 text-sm leading-6 text-slate-600">
                                                                        {t('studio.workflowDuration', { duration: selectedArtifactWorkflow.totalDurationMs })}
                                                                    </p>
                                                                </div>
                                                            </div>

                                                            <div className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                                                                <p className="text-sm font-semibold text-slate-900">{t('studio.reportSourcesTitle')}</p>
                                                                <div className="mt-3 flex flex-wrap gap-2">
                                                                    {selectedArtifactReport.data_sources.map((source) => (
                                                                        <span key={source.key} className="app-badge">
                                                                            {source.label}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                                <div className="mt-4 grid gap-2">
                                                                    {selectedArtifactReport.data_sources.map((source) => (
                                                                        <div key={`${source.key}-detail`} className="rounded-[14px] border border-[rgba(148,121,92,0.14)] bg-[rgba(255,255,255,0.66)] px-3 py-2 text-sm text-slate-700">
                                                                            <span className="font-semibold text-slate-900">{source.label}</span>
                                                                            {source.description ? ` · ${source.description}` : ''}
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </div>

                                                            <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-slate-950 p-5 text-slate-100">
                                                                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">{t('studio.reportMarkdownTitle')}</p>
                                                                <pre className="mt-3 max-h-[640px] overflow-auto whitespace-pre-wrap text-sm leading-7">
                                                                    {selectedArtifactReport.markdown}
                                                                </pre>
                                                            </div>
                                                        </>
                                                    )}
                                                </div>
                                            ) : null}

                                            {workspaceTab === 'activity' ? (
                                                <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
                                                    <div className="space-y-4">
                                                        <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-5">
                                                            <p className="text-lg font-bold tracking-[-0.03em] text-slate-900">{t('studio.feedbackRecentTitle')}</p>
                                                            {selectedArtifactFeedback.length === 0 ? (
                                                                <div className="mt-4 rounded-[18px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(255,255,255,0.52)] px-4 py-5 text-sm text-slate-600">
                                                                    {t('studio.feedbackEmpty')}
                                                                </div>
                                                            ) : (
                                                                <div className="mt-4 space-y-3">
                                                                    {selectedArtifactFeedback.slice(0, 5).map((feedback) => (
                                                                        <div key={feedback.id} className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.7)] p-4">
                                                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                                                <div className="flex flex-wrap items-center gap-2">
                                                                                    <span className="app-badge">{t(`studio.feedbackType.${feedback.feedback_type}`)}</span>
                                                                                    {feedback.rating ? <span className="app-badge">{feedback.rating}/5</span> : null}
                                                                                </div>
                                                                                <span className="text-xs text-slate-500">{formatDate(feedback.created_at, locale)}</span>
                                                                            </div>
                                                                            <p className="mt-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                                                                                {feedback.user_display_name || feedback.user_id}
                                                                            </p>
                                                                            <p className="mt-2 text-sm leading-6 text-slate-700">
                                                                                {feedback.comment || t('common.notAvailable')}
                                                                            </p>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <div className="space-y-4">
                                                        <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-5">
                                                            <p className="text-lg font-bold tracking-[-0.03em] text-slate-900">{t('studio.feedbackTitle')}</p>
                                                            <p className="mt-1 text-sm leading-6 text-slate-600">{t('studio.feedbackDescription')}</p>

                                                            <div className="mt-4 space-y-4">
                                                                <label>
                                                                    <span className="app-field-label">{t('studio.feedbackTypeLabel')}</span>
                                                                    <select className="app-input-base h-12" value={feedbackType} onChange={(event) => setFeedbackType(event.target.value as ArtifactFeedback['feedback_type'])}>
                                                                        {(['useful', 'inaccurate', 'incomplete', 'broken_format', 'needs_revision'] as const).map((type) => (
                                                                            <option key={type} value={type}>
                                                                                {t(`studio.feedbackType.${type}`)}
                                                                            </option>
                                                                        ))}
                                                                    </select>
                                                                </label>

                                                                <label>
                                                                    <span className="app-field-label">{t('studio.feedbackRatingLabel')}</span>
                                                                    <select className="app-input-base h-12" value={feedbackRating} onChange={(event) => setFeedbackRating(event.target.value)}>
                                                                        {[1, 2, 3, 4, 5].map((value) => (
                                                                            <option key={value} value={value}>
                                                                                {value}
                                                                            </option>
                                                                        ))}
                                                                    </select>
                                                                </label>

                                                                <label>
                                                                    <span className="app-field-label">{t('studio.feedbackCommentLabel')}</span>
                                                                    <textarea
                                                                        className="app-input-base min-h-[120px]"
                                                                        value={feedbackComment}
                                                                        onChange={(event) => setFeedbackComment(event.target.value)}
                                                                        placeholder={t('studio.feedbackCommentPlaceholder')}
                                                                    />
                                                                </label>

                                                                <Button onClick={handleSubmitFeedback} isLoading={feedbackMutation.isPending}>
                                                                    {t('studio.feedbackSubmitAction')}
                                                                </Button>
                                                            </div>
                                                        </div>

                                                        <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-5">
                                                            <p className="text-lg font-bold tracking-[-0.03em] text-slate-900">{t('studio.revisionTitle')}</p>
                                                            <p className="mt-1 text-sm leading-6 text-slate-600">{t('studio.revisionDescription')}</p>

                                                            <label className="mt-4 block">
                                                                <span className="app-field-label">{t('studio.feedbackCommentLabel')}</span>
                                                                <textarea
                                                                    className="app-input-base min-h-[120px]"
                                                                    value={revisionComment}
                                                                    onChange={(event) => setRevisionComment(event.target.value)}
                                                                    placeholder={t('studio.revisionCommentPlaceholder')}
                                                                />
                                                            </label>

                                                            <div className="mt-4">
                                                                <Button onClick={handleCreateRevision} isLoading={revisionMutation.isPending}>
                                                                    {t('studio.revisionAction')}
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            ) : null}
                                        </div>
                                    ) : null}
                                </>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    )
}
