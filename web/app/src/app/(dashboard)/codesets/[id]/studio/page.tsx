'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, FileText, GitBranch, PlayCircle, Sparkles, Workflow } from 'lucide-react'
import { toast } from 'sonner'
import { ApiError, api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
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
            toast.success(t('studio.generateSuccess'))
        },
        onError: (error) => {
            if (error instanceof ApiError) {
                toast.error(error.message || t('studio.generateError'))
                return
            }
            toast.error(error instanceof Error ? error.message : t('studio.generateError'))
        },
    })

    const cancelRunMutation = useMutation({
        mutationFn: (runId: string) => api.generation.cancel(runId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['generation-runs', projectId] })
            toast.success(t('studio.cancelSuccess'))
        },
        onError: (error) => {
            if (error instanceof ApiError) {
                toast.error(error.message || t('studio.cancelError'))
                return
            }
            toast.error(error instanceof Error ? error.message : t('studio.cancelError'))
        },
    })

    const retryRunMutation = useMutation({
        mutationFn: (runId: string) => api.generation.retry(runId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['generation-runs', projectId] })
            queryClient.invalidateQueries({ queryKey: ['artifacts', projectId] })
            toast.success(t('studio.retrySuccess'))
        },
        onError: (error) => {
            if (error instanceof ApiError) {
                toast.error(error.message || t('studio.retryError'))
                return
            }
            toast.error(error instanceof Error ? error.message : t('studio.retryError'))
        },
    })

    if (projectQuery.isLoading || templatesQuery.isLoading || runsQuery.isLoading || artifactsQuery.isLoading) {
        return (
            <div className="space-y-4 p-6">
                <Skeleton className="h-8 w-48" />
                <Skeleton className="h-4 w-96" />
                <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
                    <Skeleton className="h-96" />
                    <Skeleton className="h-96" />
                </div>
            </div>
        )
    }

    if (!projectQuery.data) {
        return (
            <div className="rounded-lg border border-destructive bg-destructive/10 p-6 text-sm font-medium text-destructive">
                {t('studio.projectMissing')}
            </div>
        )
    }

    const project = projectQuery.data

    return (
        <div className="space-y-6">
            <StudioTopNav
                backHref={`/codesets/${projectId}`}
                backLabel={t('common.backToCodeset')}
                title={t('studio.title')}
                subtitle={t('studio.subtitle')}
                badges={[project.name, project.language || t('common.notAvailable'), mode]}
            />

            <div className="grid gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
                <div className="space-y-4 xl:sticky xl:top-4 xl:self-start">
                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.composeHomeTitle')}</CardTitle>
                            <CardDescription>{t('studio.composeHomeDescription')}</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
                                <Select
                                    label={t('studio.fields.mode')}
                                    value={mode}
                                    onChange={(event) => setMode(event.target.value as 'document' | 'diagram')}
                                >
                                    <option value="document">{t('templates.kind.document')}</option>
                                    <option value="diagram">{t('templates.kind.diagram')}</option>
                                </Select>

                                <Select
                                    label={t('studio.fields.outputLanguage')}
                                    value={outputLanguage}
                                    onChange={(event) => setOutputLanguage(event.target.value)}
                                >
                                    <option value="zh">中文</option>
                                    <option value="en">English</option>
                                </Select>
                            </div>

                            <Select
                                label={t('studio.fields.template')}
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
                            </Select>

                            <Input
                                label={t('studio.fields.goal')}
                                value={goal}
                                onChange={(event) => setGoal(event.target.value)}
                                placeholder={t('studio.goalPlaceholder')}
                            />

                            <Textarea
                                label={t('studio.fields.scopeNotes')}
                                className="min-h-[132px]"
                                value={scopeNotes}
                                onChange={(event) => setScopeNotes(event.target.value)}
                                placeholder={t('studio.scopePlaceholder')}
                            />

                            <div className="flex flex-wrap gap-3">
                                <Button onClick={() => createRunMutation.mutate()} isLoading={createRunMutation.isPending} disabled={!canCreateRun} className="flex-1">
                                    <Sparkles className="mr-1.5 h-4 w-4" />
                                    {canCreateRun ? t('studio.generateAction') : t('studio.generateDisabled')}
                                </Button>
                                <Link href="/doc-templates">
                                    <Button variant="outline">{t('studio.manageTemplates')}</Button>
                                </Link>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.templateSnapshotTitle')}</CardTitle>
                            <CardDescription>{t('studio.templateSnapshotDescription')}</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {!selectedTemplate ? (
                                <div className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
                                    {t('studio.noTemplates')}
                                </div>
                            ) : (
                                <>
                                    <div className="rounded-md border bg-muted/50 p-4">
                                        <div className="flex items-start justify-between gap-3">
                                            <div>
                                                <p className="text-base font-semibold text-foreground">{selectedTemplate.name}</p>
                                                <p className="mt-1 text-sm text-muted-foreground">{selectedTemplate.summary || selectedTemplate.slug}</p>
                                            </div>
                                            <Link href={`/doc-templates/${selectedTemplate.id}`}>
                                                <Button size="sm" variant="outline">
                                                    <Eye className="mr-1.5 h-4 w-4" />
                                                    {t('studio.openTemplate')}
                                                </Button>
                                            </Link>
                                        </div>
                                        <div className="mt-3 flex flex-wrap gap-1.5">
                                            <Badge variant="outline">{selectedTemplate.kind}</Badge>
                                            <Badge variant="outline">{selectedTemplate.engine}</Badge>
                                            <Badge variant="secondary">
                                                {t('studio.defaultVersion')} {selectedTemplate.default_version ? `v${selectedTemplate.default_version.version_no}` : t('templateDetail.noVersions')}
                                            </Badge>
                                        </div>
                                    </div>

                                    <div className="rounded-md border bg-slate-950 p-4 text-slate-100">
                                        <p className="text-xs font-medium text-slate-400">{t('studio.previewBody')}</p>
                                        <pre className="mt-2 max-h-[220px] overflow-auto whitespace-pre-wrap text-sm leading-relaxed">
                                            {previewVersion?.template_body || t('studio.previewUnavailable')}
                                        </pre>
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-6">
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

                    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
                        <Card>
                            <CardHeader>
                                <CardTitle>{t('studio.recentRunsTitle')}</CardTitle>
                                <CardDescription>{t('studio.recentRunsDeckDescription')}</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                {runs.length === 0 ? (
                                    <div className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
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
                                    href={`/codesets/${projectId}/studio/runs/${latestRun.id}`}
                                    kicker={t('studio.latestRunTitle')}
                                    title={t('studio.runDetailCardTitle')}
                                    detail={`${latestRun.template?.name || latestRun.target_kind} · ${formatDate(latestRun.created_at, locale)}`}
                                    icon={<PlayCircle className="h-4 w-4" />}
                                />
                            ) : null}

                            {latestArtifact ? (
                                <QuickLinkCard
                                    href={`/codesets/${projectId}/studio/artifacts/${latestArtifact.id}`}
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
                            <CardDescription>{t('studio.recentArtifactsDescription')}</CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-3 lg:grid-cols-2">
                            {artifacts.length === 0 ? (
                                <div className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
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
