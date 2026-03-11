'use client'

import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, CheckCircle2, Clock3, Eye, Loader2, Sparkles, XCircle } from 'lucide-react'
import { ApiError, api, type Artifact, type GenerationRun } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { formatDate, getStatusColor } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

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

function canCancelRun(status: GenerationRun['status']) {
    return status === 'pending' || status === 'running'
}

function canRetryRun(status: GenerationRun['status']) {
    return status === 'success' || status === 'failed' || status === 'cancelled'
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
        queryFn: () => api.artifacts.list(projectId, { page: 1, page_size: 5 }),
        refetchInterval: 10000,
        enabled: Boolean(projectId),
    })

    const selectedTemplate = selectedTemplateQuery.data
    const previewVersion = previewVersionQuery.data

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

    const runs = runsQuery.data?.runs || []
    const latestRun = runs[0]
    const artifacts = artifactsQuery.data?.artifacts || []
    const latestArtifact = artifacts[0]
    const canCreateRun = Boolean(selectedTemplate && previewVersionId && goal.trim())

    const latestArtifactContentQuery = useQuery({
        queryKey: ['artifact-content', latestArtifact?.id],
        queryFn: () => api.artifacts.getContent(latestArtifact!.id),
        refetchInterval: 10000,
        enabled: Boolean(latestArtifact?.id),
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
    const latestArtifactContent = latestArtifactContentQuery.data?.inline_content

    const renderArtifactCard = (artifact: Artifact) => (
        <div key={artifact.id} className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-semibold ${getArtifactStatusColor(artifact.status)}`}>
                        {artifact.status}
                    </span>
                    <span className="app-badge">{artifact.engine}</span>
                    <span className="app-badge">{artifact.artifact_type}</span>
                </div>
                <span className="text-xs text-slate-500">{formatDate(artifact.created_at, locale)}</span>
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-900">{artifact.title}</p>
            <p className="mt-1 text-xs leading-6 text-slate-600">{artifact.summary || artifact.preview_text || artifact.id}</p>
            {artifact.run ? (
                <p className="mt-2 text-xs leading-6 text-slate-500">
                    {artifact.run.template_name} · v{artifact.run.template_version_no} · {getTranslatedRunStatus(t, artifact.run.status)}
                </p>
            ) : null}
        </div>
    )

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

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                <Card>
                    <CardHeader>
                        <CardTitle>{t('studio.configureTitle')}</CardTitle>
                        <p className="text-sm leading-6 text-slate-600">{t('studio.configureDescription')}</p>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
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
                                {availableTemplates.length === 0 ? (
                                    <option value="">{t('studio.noTemplates')}</option>
                                ) : null}
                                {availableTemplates.map((template) => (
                                    <option key={template.id} value={template.id}>
                                        {template.name}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <Input label={t('studio.fields.goal')} value={goal} onChange={(event) => setGoal(event.target.value)} placeholder={t('studio.goalPlaceholder')} />

                        <label>
                            <span className="app-field-label">{t('studio.fields.scopeNotes')}</span>
                            <textarea
                                className="app-input-base min-h-[140px]"
                                value={scopeNotes}
                                onChange={(event) => setScopeNotes(event.target.value)}
                                placeholder={t('studio.scopePlaceholder')}
                            />
                        </label>

                        <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,248,240,0.82)] p-4">
                            <p className="text-sm font-semibold text-slate-900">{t('studio.executionPendingTitle')}</p>
                            <p className="mt-1 text-sm leading-6 text-slate-600">{t('studio.executionPendingDescription')}</p>
                        </div>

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

                        <div className="flex flex-wrap gap-3">
                            <Button onClick={handleCreateRun} isLoading={createRunMutation.isPending} disabled={!canCreateRun}>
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
                            <div className="rounded-[22px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(255,255,255,0.52)] px-5 py-6 text-sm text-slate-600">
                                {t('studio.noTemplates')}
                            </div>
                        ) : (
                            <>
                                <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.82)] p-5">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <p className="text-lg font-bold tracking-[-0.03em] text-slate-900">{selectedTemplate.name}</p>
                                            <p className="mt-2 text-sm leading-6 text-slate-600">{selectedTemplate.summary || selectedTemplate.slug}</p>
                                        </div>
                                        <Link href={`/templates/${selectedTemplate.id}`}>
                                            <Button size="sm" variant="outline">
                                                <Eye className="mr-1.5 h-4 w-4" />
                                                {t('studio.openTemplate')}
                                            </Button>
                                        </Link>
                                    </div>

                                    <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
                                        <span className="app-badge">{selectedTemplate.kind}</span>
                                        <span className="app-badge">{selectedTemplate.engine}</span>
                                        <span className="app-badge">{selectedTemplate.visibility}</span>
                                        <span className="app-badge">{selectedTemplate.status}</span>
                                    </div>
                                </div>

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.7)] p-4">
                                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{t('studio.defaultVersion')}</p>
                                        <p className="mt-2 text-lg font-bold text-slate-900">
                                            {selectedTemplate.default_version ? `v${selectedTemplate.default_version.version_no}` : t('templateDetail.noVersions')}
                                        </p>
                                    </div>
                                    <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.7)] p-4">
                                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{t('studio.latestVersion')}</p>
                                        <p className="mt-2 text-lg font-bold text-slate-900">
                                            {selectedTemplate.latest_version ? `v${selectedTemplate.latest_version.version_no}` : t('templateDetail.noVersions')}
                                        </p>
                                    </div>
                                </div>

                                <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-slate-950 p-5 text-slate-100">
                                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">{t('studio.previewBody')}</p>
                                    <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-sm leading-7">
                                        {previewVersion?.template_body || t('studio.previewUnavailable')}
                                    </pre>
                                </div>

                                <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.86)] p-5">
                                    <p className="text-lg font-bold tracking-[-0.03em] text-slate-900">{t('studio.latestRunTitle')}</p>
                                    <p className="mt-1 text-sm leading-6 text-slate-600">{t('studio.latestRunDescription')}</p>

                                    {!latestRun ? (
                                        <div className="mt-4 rounded-[18px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(248,243,237,0.54)] px-4 py-5 text-sm text-slate-600">
                                            {t('studio.noRuns')}
                                        </div>
                                    ) : (
                                        <div className="mt-4 space-y-4">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusColor(latestRun.status)}`}>
                                                    {getGenerationStatusIcon(latestRun.status)}
                                                    {getTranslatedRunStatus(t, latestRun.status)}
                                                </span>
                                                <span className="app-badge">{latestRun.mode}</span>
                                                <span className="app-badge">{latestRun.output_language}</span>
                                            </div>

                                            <div className="flex flex-wrap gap-2">
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={!canRetryRun(latestRun.status)}
                                                    isLoading={retryRunMutation.isPending}
                                                    onClick={() => handleRetryRun(latestRun.id)}
                                                >
                                                    {t('studio.retryAction')}
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="destructive"
                                                    disabled={!canCancelRun(latestRun.status)}
                                                    isLoading={cancelRunMutation.isPending}
                                                    onClick={() => handleCancelRun(latestRun.id)}
                                                >
                                                    {t('studio.cancelAction')}
                                                </Button>
                                            </div>

                                            <div className="grid gap-3 sm:grid-cols-2">
                                                {[
                                                    { label: t('studio.runId'), value: latestRun.id },
                                                    { label: t('studio.runTargetKind'), value: latestRun.target_kind },
                                                    { label: t('studio.runTemplate'), value: latestRun.template?.name || selectedTemplate.name },
                                                    { label: t('studio.runVersion'), value: latestRun.template ? `v${latestRun.template.version_no}` : t('templateDetail.noVersions') },
                                                    { label: t('studio.runProvider'), value: latestRun.model_provider || t('common.notAvailable') },
                                                    { label: t('studio.runModel'), value: latestRun.model_name || t('common.notAvailable') },
                                                    { label: t('studio.runSourceJob'), value: latestRun.source_job?.id || t('common.notAvailable') },
                                                    { label: t('studio.runCreatedAt'), value: formatDate(latestRun.created_at, locale) },
                                                ].map((item) => (
                                                    <div key={item.label} className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                                                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{item.label}</p>
                                                        <p className="mt-2 break-all text-sm font-semibold text-slate-900">{item.value}</p>
                                                    </div>
                                                ))}
                                            </div>

                                            <div className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                                                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{t('studio.runSourceFingerprint')}</p>
                                                <p className="mt-2 break-all text-sm font-semibold text-slate-900">{latestRun.source_fingerprint}</p>
                                            </div>

                                            {latestRun.error_message ? (
                                                <div className="rounded-[18px] border border-red-200 bg-red-50 p-4">
                                                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-red-600">{t('studio.runErrorMessage')}</p>
                                                    <p className="mt-2 break-words text-sm font-semibold text-red-800">{latestRun.error_message}</p>
                                                </div>
                                            ) : null}
                                        </div>
                                    )}
                                </div>

                                <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.86)] p-5">
                                    <p className="text-lg font-bold tracking-[-0.03em] text-slate-900">{t('studio.recentRunsTitle')}</p>
                                    <p className="mt-1 text-sm leading-6 text-slate-600">{t('studio.recentRunsDescription')}</p>

                                    {runs.length === 0 ? (
                                        <div className="mt-4 rounded-[18px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(248,243,237,0.54)] px-4 py-5 text-sm text-slate-600">
                                            {t('studio.noRuns')}
                                        </div>
                                    ) : (
                                        <div className="mt-4 space-y-3">
                                            {runs.slice(0, 5).map((run) => (
                                                <div key={run.id} className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusColor(run.status)}`}>
                                                                {getGenerationStatusIcon(run.status)}
                                                                {getTranslatedRunStatus(t, run.status)}
                                                            </span>
                                                            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{run.target_kind}</span>
                                                        </div>
                                                        <span className="text-xs text-slate-500">{formatDate(run.created_at, locale)}</span>
                                                    </div>
                                                    <p className="mt-3 text-sm font-semibold text-slate-900">
                                                        {run.template?.name || selectedTemplate.name} · {run.template ? `v${run.template.version_no}` : t('templateDetail.noVersions')}
                                                    </p>
                                                    <p className="mt-1 break-all text-xs leading-6 text-slate-600">{run.id}</p>
                                                    {run.error_message ? (
                                                        <p className="mt-2 text-xs leading-6 text-red-700">{run.error_message}</p>
                                                    ) : null}
                                                    <div className="mt-3 flex flex-wrap gap-2">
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
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.86)] p-5">
                                    <p className="text-lg font-bold tracking-[-0.03em] text-slate-900">{t('studio.latestArtifactTitle')}</p>
                                    <p className="mt-1 text-sm leading-6 text-slate-600">{t('studio.latestArtifactDescription')}</p>

                                    {!latestArtifact ? (
                                        <div className="mt-4 rounded-[18px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(248,243,237,0.54)] px-4 py-5 text-sm text-slate-600">
                                            {t('studio.noArtifacts')}
                                        </div>
                                    ) : (
                                        <div className="mt-4 space-y-4">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-semibold ${getArtifactStatusColor(latestArtifact.status)}`}>
                                                    {latestArtifact.status}
                                                </span>
                                                <span className="app-badge">{latestArtifact.engine}</span>
                                                <span className="app-badge">{latestArtifact.artifact_type}</span>
                                            </div>

                                            <div className="grid gap-3 sm:grid-cols-2">
                                                {[
                                                    { label: t('studio.artifactRun'), value: latestArtifact.run?.id || t('common.notAvailable') },
                                                    { label: t('studio.artifactEngine'), value: latestArtifact.engine },
                                                    { label: t('studio.artifactCreatedAt'), value: formatDate(latestArtifact.created_at, locale) },
                                                    { label: t('studio.artifactStorage'), value: latestArtifactContentQuery.data?.storage || 'inline' },
                                                ].map((item) => (
                                                    <div key={item.label} className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                                                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{item.label}</p>
                                                        <p className="mt-2 break-all text-sm font-semibold text-slate-900">{item.value}</p>
                                                    </div>
                                                ))}
                                            </div>

                                            <div className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                                                <p className="text-sm font-semibold text-slate-900">{latestArtifact.title}</p>
                                                <p className="mt-2 text-sm leading-6 text-slate-600">{latestArtifact.summary || latestArtifact.preview_text || latestArtifact.id}</p>
                                                {latestArtifact.run ? (
                                                    <p className="mt-2 text-xs leading-6 text-slate-500">
                                                        {latestArtifact.run.template_name} · v{latestArtifact.run.template_version_no} · {getTranslatedRunStatus(t, latestArtifact.run.status)}
                                                    </p>
                                                ) : null}
                                            </div>

                                            <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-slate-950 p-5 text-slate-100">
                                                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">{t('studio.artifactContentTitle')}</p>
                                                <pre className="mt-3 max-h-[420px] overflow-auto whitespace-pre-wrap text-sm leading-7">
                                                    {latestArtifactContent || t('studio.artifactContentUnavailable')}
                                                </pre>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.86)] p-5">
                                    <p className="text-lg font-bold tracking-[-0.03em] text-slate-900">{t('studio.recentArtifactsTitle')}</p>
                                    <p className="mt-1 text-sm leading-6 text-slate-600">{t('studio.recentArtifactsDescription')}</p>

                                    {artifacts.length === 0 ? (
                                        <div className="mt-4 rounded-[18px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(248,243,237,0.54)] px-4 py-5 text-sm text-slate-600">
                                            {t('studio.noArtifacts')}
                                        </div>
                                    ) : (
                                        <div className="mt-4 space-y-3">
                                            {artifacts.map((artifact) => renderArtifactCard(artifact))}
                                        </div>
                                    )}
                                </div>
                            </>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
