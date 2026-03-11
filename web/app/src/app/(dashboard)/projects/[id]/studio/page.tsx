'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, FileText, GitBranch, PlayCircle, Sparkles, Workflow } from 'lucide-react'
import { ApiError, api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useI18n } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import {
    ArtifactListCard,
    QuickLinkCard,
    RunListCard,
    StudioTopNav,
    SummaryTile,
    WorkflowStepTimeline,
    parseWorkflowSteps,
    summarizeWorkflowSteps,
} from './_components'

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
        queryKey: ['templates', 'studio-home'],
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
        queryKey: ['template', selectedTemplateId, 'studio-home'],
        queryFn: () => api.templates.get(selectedTemplateId),
        enabled: Boolean(selectedTemplateId),
    })

    const previewVersionId =
        selectedTemplateQuery.data?.default_version?.id ||
        selectedTemplateQuery.data?.latest_version?.id ||
        ''

    const previewVersionQuery = useQuery({
        queryKey: ['template-version', selectedTemplateId, previewVersionId, 'studio-home'],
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
    const artifacts = artifactsQuery.data?.artifacts || []
    const latestRun = runs[0]
    const latestRunWorkflow = summarizeWorkflowSteps(parseWorkflowSteps(latestRun?.context_plan))
    const latestArtifact = artifacts[0]
    const canCreateRun = Boolean(selectedTemplate && previewVersionId && goal.trim())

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

    return (
        <div className="app-page gap-4">
            <StudioTopNav
                backHref={`/projects/${projectId}`}
                backLabel={t('common.backToProject')}
                title={t('studio.title')}
                subtitle={t('studio.subtitle')}
                badges={[project.name, project.language || t('common.notAvailable'), mode]}
            />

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

            <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
                <div className="space-y-4 xl:sticky xl:top-4 xl:self-start">
                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.composeHomeTitle')}</CardTitle>
                            <p className="text-sm leading-6 text-slate-600">{t('studio.composeHomeDescription')}</p>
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

                            <div className="flex flex-wrap gap-3">
                                <Button onClick={() => createRunMutation.mutate()} isLoading={createRunMutation.isPending} disabled={!canCreateRun} className="flex-1">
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
                            <CardTitle>{t('studio.templateSnapshotTitle')}</CardTitle>
                            <p className="text-sm leading-6 text-slate-600">{t('studio.templateSnapshotDescription')}</p>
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
                                        <pre className="mt-3 max-h-[220px] overflow-auto whitespace-pre-wrap text-sm leading-7">
                                            {previewVersion?.template_body || t('studio.previewUnavailable')}
                                        </pre>
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-4">
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                        <SummaryTile
                            kicker={t('studio.summaryLatestRun')}
                            value={latestRun ? formatDate(latestRun.created_at, locale) : t('studio.noRuns')}
                            detail={latestRun ? t(`studio.status.${latestRun.status}`) : t('studio.summaryNoRunDetail')}
                            icon={<PlayCircle className="h-4 w-4" />}
                        />
                        <SummaryTile
                            kicker={t('studio.summaryArtifacts')}
                            value={String(artifacts.length)}
                            detail={latestArtifact ? latestArtifact.title : t('studio.noArtifacts')}
                            icon={<FileText className="h-4 w-4" />}
                        />
                        <SummaryTile
                            kicker={t('studio.summarySelectedArtifact')}
                            value={latestArtifact ? `v${latestArtifact.version_no}` : t('common.notAvailable')}
                            detail={latestArtifact?.parent_artifact_id ? t('studio.revisionBadge') : t('studio.summaryPrimaryArtifact')}
                            icon={<GitBranch className="h-4 w-4" />}
                        />
                        <SummaryTile
                            kicker={t('studio.summaryWorkflow')}
                            value={latestRunWorkflow.steps.length > 0 ? latestRunWorkflow.steps[latestRunWorkflow.steps.length - 1]?.label || t('common.notAvailable') : t('studio.workflowEmpty')}
                            detail={latestRunWorkflow.steps.length > 0 ? t('studio.workflowDuration', { duration: latestRunWorkflow.totalDurationMs }) : t('studio.summaryWorkflowDetail')}
                            icon={<Workflow className="h-4 w-4" />}
                        />
                    </div>

                    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
                        <Card>
                            <CardHeader>
                                <CardTitle>{t('studio.recentRunsTitle')}</CardTitle>
                                <p className="text-sm leading-6 text-slate-600">{t('studio.recentRunsDeckDescription')}</p>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                {runs.length === 0 ? (
                                    <div className="rounded-[20px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(248,243,237,0.54)] px-4 py-5 text-sm text-slate-600">
                                        {t('studio.noRuns')}
                                    </div>
                                ) : (
                                    runs.slice(0, 4).map((run) => (
                                        <RunListCard
                                            key={run.id}
                                            t={t}
                                            locale={locale}
                                            projectId={projectId}
                                            run={run}
                                            onRetry={(runId) => retryRunMutation.mutate(runId)}
                                            onCancel={(runId) => cancelRunMutation.mutate(runId)}
                                            retryPending={retryRunMutation.isPending}
                                            cancelPending={cancelRunMutation.isPending}
                                        />
                                    ))
                                )}
                            </CardContent>
                        </Card>

                        <div className="space-y-4">
                            {latestRun ? (
                                <QuickLinkCard
                                    href={`/projects/${projectId}/studio/runs/${latestRun.id}`}
                                    kicker={t('studio.latestRunTitle')}
                                    title={t('studio.runDetailCardTitle')}
                                    detail={`${latestRun.template?.name || latestRun.target_kind} · ${formatDate(latestRun.created_at, locale)}`}
                                    icon={<PlayCircle className="h-4 w-4" />}
                                />
                            ) : null}

                            {latestArtifact ? (
                                <QuickLinkCard
                                    href={`/projects/${projectId}/studio/artifacts/${latestArtifact.id}`}
                                    kicker={t('studio.currentArtifactTitle')}
                                    title={t('studio.artifactDetailCardTitle')}
                                    detail={`${latestArtifact.title} · v${latestArtifact.version_no}`}
                                    icon={<FileText className="h-4 w-4" />}
                                />
                            ) : null}

                            <WorkflowStepTimeline
                                t={t}
                                locale={locale}
                                title={t('studio.latestRunWorkflowTitle')}
                                description={t('studio.latestRunWorkflowDescription')}
                                summary={latestRunWorkflow}
                            />
                        </div>
                    </div>

                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.recentArtifactsTitle')}</CardTitle>
                            <p className="text-sm leading-6 text-slate-600">{t('studio.recentArtifactsDescription')}</p>
                        </CardHeader>
                        <CardContent className="grid gap-3 lg:grid-cols-2">
                            {artifacts.length === 0 ? (
                                <div className="rounded-[20px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(248,243,237,0.54)] px-4 py-5 text-sm text-slate-600">
                                    {t('studio.noArtifacts')}
                                </div>
                            ) : (
                                artifacts.slice(0, 6).map((artifact) => (
                                    <ArtifactListCard key={artifact.id} t={t} locale={locale} projectId={projectId} artifact={artifact} />
                                ))
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    )
}
