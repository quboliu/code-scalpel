'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, FileText } from 'lucide-react'
import { ApiError, api, type ArtifactFeedback } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useI18n } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import {
    ArtifactTabButtonGroup,
    EvidenceCoveragePanel,
    FeedbackList,
    StudioTopNav,
    WorkflowStepTimeline,
    getTranslatedRunStatus,
    summarizeWorkflowSteps,
    triggerBrowserDownload,
} from '../../_components'

export default function StudioArtifactDetailPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const artifactId = params.artifactId as string
    const queryClient = useQueryClient()

    const [tab, setTab] = useState<'content' | 'report' | 'activity'>('content')
    const [feedbackType, setFeedbackType] = useState<ArtifactFeedback['feedback_type']>('needs_revision')
    const [feedbackRating, setFeedbackRating] = useState('4')
    const [feedbackComment, setFeedbackComment] = useState('')
    const [revisionComment, setRevisionComment] = useState('')
    const [actionError, setActionError] = useState('')
    const [actionNotice, setActionNotice] = useState('')

    const artifactQuery = useQuery({
        queryKey: ['artifact', artifactId],
        queryFn: () => api.artifacts.get(artifactId),
    })

    const contentQuery = useQuery({
        queryKey: ['artifact-content', artifactId, 'detail'],
        queryFn: () => api.artifacts.getContent(artifactId),
        enabled: Boolean(artifactId),
    })

    const reportQuery = useQuery({
        queryKey: ['artifact-report', artifactId, 'detail'],
        queryFn: () => api.artifacts.getReport(artifactId),
        enabled: Boolean(artifactId),
    })

    const feedbackQuery = useQuery({
        queryKey: ['artifact-feedback', artifactId, 'detail'],
        queryFn: () => api.artifacts.listFeedback(artifactId),
        enabled: Boolean(artifactId),
    })

    const lineageQuery = useQuery({
        queryKey: ['artifact-lineage', artifactId, 'detail'],
        queryFn: () => api.artifacts.getLineage(artifactId),
        enabled: Boolean(artifactId),
    })

    const feedbackMutation = useMutation({
        mutationFn: () =>
            api.artifacts.createFeedback(artifactId, {
                feedback_type: feedbackType,
                rating: feedbackRating ? Number(feedbackRating) : undefined,
                comment: feedbackComment.trim() || undefined,
            }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['artifact-feedback', artifactId] })
            setFeedbackComment('')
            setActionError('')
            setActionNotice(t('studio.feedbackSuccess'))
        },
        onError: (error) => {
            if (error instanceof ApiError) {
                setActionError(error.message || t('studio.feedbackError'))
                return
            }
            setActionError(error instanceof Error ? error.message : t('studio.feedbackError'))
        },
    })

    const revisionMutation = useMutation({
        mutationFn: () =>
            api.artifacts.createRevision(artifactId, {
                comment: revisionComment.trim() || undefined,
            }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['artifacts', projectId] })
            setRevisionComment('')
            setActionError('')
            setActionNotice(t('studio.revisionSuccess'))
        },
        onError: (error) => {
            if (error instanceof ApiError) {
                setActionError(error.message || t('studio.revisionError'))
                return
            }
            setActionError(error instanceof Error ? error.message : t('studio.revisionError'))
        },
    })

    const workflow = summarizeWorkflowSteps(reportQuery.data?.workflow_steps || [])
    const lineage = lineageQuery.data?.artifacts || []
    const artifact = artifactQuery.data
    const feedback = feedbackQuery.data?.feedback || []
    const artifactLineageIndex = artifact ? lineage.findIndex((item) => item.id === artifact.id) : -1
    const artifactLineagePosition = artifactLineageIndex >= 0 ? `${artifactLineageIndex + 1}/${lineage.length}` : t('common.notAvailable')

    const currentLineageCard = useMemo(() => {
        return lineage.find((item) => item.id === artifactId)
    }, [artifactId, lineage])

    const handleDownloadArtifact = async () => {
        try {
            const result = await api.artifacts.download(artifactId)
            triggerBrowserDownload(result.blob, result.filename || `${artifactId}.txt`)
            setActionNotice(t('studio.downloadArtifactSuccess'))
            setActionError('')
        } catch (error) {
            if (error instanceof ApiError) {
                setActionError(error.message || t('studio.downloadArtifactError'))
                return
            }
            setActionError(error instanceof Error ? error.message : t('studio.downloadArtifactError'))
        }
    }

    const handleDownloadReport = async () => {
        try {
            const result = await api.artifacts.downloadReport(artifactId)
            triggerBrowserDownload(result.blob, result.filename || `${artifactId}-generation-report.md`)
            setActionNotice(t('studio.downloadReportSuccess'))
            setActionError('')
        } catch (error) {
            if (error instanceof ApiError) {
                setActionError(error.message || t('studio.downloadReportError'))
                return
            }
            setActionError(error instanceof Error ? error.message : t('studio.downloadReportError'))
        }
    }

    if (artifactQuery.isLoading || contentQuery.isLoading || reportQuery.isLoading || feedbackQuery.isLoading || lineageQuery.isLoading) {
        return (
            <div className="flex flex-1 items-center justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary-600" />
            </div>
        )
    }

    if (!artifact) {
        return (
            <div className="rounded-[24px] border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-700">
                {t('studio.artifactMissing')}
            </div>
        )
    }

    return (
        <div className="app-page gap-4">
            <StudioTopNav
                backHref={`/projects/${projectId}/studio`}
                backLabel={t('studio.backToStudio')}
                title={t('studio.artifactDetailTitle')}
                subtitle={t('studio.artifactDetailSubtitle')}
                badges={[artifact.engine, artifact.artifact_type, `v${artifact.version_no}`]}
            />

            {actionNotice ? (
                <div className="rounded-[22px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
                    {actionNotice}
                </div>
            ) : null}

            {actionError ? (
                <div className="rounded-[22px] border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                    {actionError}
                </div>
            ) : null}

            <div className="rounded-[24px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.84)] p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <p className="text-lg font-bold tracking-[-0.03em] text-slate-900">{artifact.title}</p>
                        <p className="mt-2 text-sm leading-6 text-slate-600">{artifact.summary || artifact.preview_text || artifact.id}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {artifact.run ? <span className="app-badge">{getTranslatedRunStatus(t, artifact.run.status)}</span> : null}
                        <span className="app-badge">{artifact.engine}</span>
                        <span className="app-badge">{artifactLineagePosition}</span>
                    </div>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                        { label: t('studio.artifactCreatedAt'), value: formatDate(artifact.created_at, locale) },
                        { label: t('studio.artifactRun'), value: artifact.run?.id || t('common.notAvailable') },
                        { label: t('studio.artifactParent'), value: artifact.parent_artifact_id || t('studio.lineageRootValue') },
                        { label: t('studio.lineagePath'), value: artifactLineagePosition },
                    ].map((item) => (
                        <div key={item.label} className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{item.label}</p>
                            <p className="mt-2 break-all text-sm font-semibold text-slate-900">{item.value}</p>
                        </div>
                    ))}
                </div>

                <div className="mt-5 flex flex-wrap gap-3">
                    <Button size="sm" variant="secondary" onClick={handleDownloadArtifact}>
                        <Download className="mr-1.5 h-4 w-4" />
                        {t('studio.downloadArtifactAction')}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleDownloadReport}>
                        <FileText className="mr-1.5 h-4 w-4" />
                        {t('studio.downloadReportAction')}
                    </Button>
                    {artifact.run ? (
                        <Link href={`/projects/${projectId}/studio/runs/${artifact.run.id}`}>
                            <Button size="sm" variant="outline">{t('studio.openRun')}</Button>
                        </Link>
                    ) : null}
                </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
                <div className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.lineageTitle')}</CardTitle>
                            <p className="text-sm leading-6 text-slate-600">{t('studio.lineageDescription')}</p>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            {lineage.map((item, index) => {
                                const isCurrent = currentLineageCard?.id === item.id
                                const isRoot = index === 0
                                const isLatest = index === lineage.length - 1
                                return (
                                    <Link
                                        key={item.id}
                                        href={`/projects/${projectId}/studio/artifacts/${item.id}`}
                                        className={[
                                            'block rounded-[18px] border p-4 transition',
                                            isCurrent
                                                ? 'border-[rgba(110,79,44,0.34)] bg-[rgba(255,248,240,0.92)] shadow-[0_12px_24px_rgba(21,33,42,0.08)]'
                                                : 'border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.72)] hover:bg-[rgba(255,252,247,0.92)]',
                                        ].join(' ')}
                                    >
                                        <div className="flex flex-wrap gap-2">
                                            <span className="app-badge">v{item.version_no}</span>
                                            {isRoot ? <span className="app-badge">{t('studio.lineageRootBadge')}</span> : null}
                                            {isLatest ? <span className="app-badge">{t('studio.lineageLatestBadge')}</span> : null}
                                            {isCurrent ? <span className="app-badge">{t('studio.lineageCurrentBadge')}</span> : null}
                                        </div>
                                        <p className="mt-3 text-sm font-semibold text-slate-900">{item.title}</p>
                                    </Link>
                                )
                            })}
                        </CardContent>
                    </Card>

                    <WorkflowStepTimeline
                        t={t}
                        locale={locale}
                        title={t('studio.workflowTitle')}
                        description={t('studio.workflowDescription')}
                        summary={workflow}
                    />
                </div>

                <div className="space-y-4">
                    <ArtifactTabButtonGroup t={t} tab={tab} onChange={setTab} />

                    {tab === 'content' ? (
                        <div className="rounded-[22px] border border-[rgba(148,121,92,0.18)] bg-slate-950 p-5 text-slate-100">
                            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">{t('studio.artifactContentTitle')}</p>
                            <pre className="mt-3 max-h-[780px] overflow-auto whitespace-pre-wrap text-sm leading-7">
                                {contentQuery.data?.inline_content || t('studio.artifactContentUnavailable')}
                            </pre>
                        </div>
                    ) : null}

                    {tab === 'report' ? (
                        <div className="space-y-4">
                            <EvidenceCoveragePanel t={t} evidence={reportQuery.data?.evidence_coverage} />
                            <Card>
                                <CardHeader>
                                    <CardTitle>{t('studio.reportBodyTitle')}</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <pre className="max-h-[780px] overflow-auto whitespace-pre-wrap rounded-[20px] border border-[rgba(148,121,92,0.18)] bg-slate-950 p-4 text-sm leading-7 text-slate-100">
                                        {reportQuery.data?.markdown || t('studio.reportUnavailable')}
                                    </pre>
                                </CardContent>
                            </Card>
                        </div>
                    ) : null}

                    {tab === 'activity' ? (
                        <div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                            <Card>
                                <CardHeader>
                                    <CardTitle>{t('studio.recentFeedbackTitle')}</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    {feedback.length === 0 ? (
                                        <div className="rounded-[20px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(248,243,237,0.54)] px-4 py-5 text-sm text-slate-600">
                                            {t('studio.noFeedback')}
                                        </div>
                                    ) : (
                                        <FeedbackList locale={locale} feedback={feedback} />
                                    )}
                                </CardContent>
                            </Card>

                            <div className="space-y-4">
                                <Card>
                                    <CardHeader>
                                        <CardTitle>{t('studio.feedbackTitle')}</CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <label>
                                            <span className="app-field-label">{t('studio.feedbackType')}</span>
                                            <select className="app-input-base h-12" value={feedbackType} onChange={(event) => setFeedbackType(event.target.value as ArtifactFeedback['feedback_type'])}>
                                                <option value="useful">{t('studio.feedbackTypes.useful')}</option>
                                                <option value="inaccurate">{t('studio.feedbackTypes.inaccurate')}</option>
                                                <option value="incomplete">{t('studio.feedbackTypes.incomplete')}</option>
                                                <option value="broken_format">{t('studio.feedbackTypes.broken_format')}</option>
                                                <option value="needs_revision">{t('studio.feedbackTypes.needs_revision')}</option>
                                            </select>
                                        </label>

                                        <label>
                                            <span className="app-field-label">{t('studio.feedbackRating')}</span>
                                            <select className="app-input-base h-12" value={feedbackRating} onChange={(event) => setFeedbackRating(event.target.value)}>
                                                {[1, 2, 3, 4, 5].map((rating) => (
                                                    <option key={rating} value={String(rating)}>
                                                        {rating}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>

                                        <label>
                                            <span className="app-field-label">{t('studio.feedbackComment')}</span>
                                            <textarea
                                                className="app-input-base min-h-[120px]"
                                                value={feedbackComment}
                                                onChange={(event) => setFeedbackComment(event.target.value)}
                                                placeholder={t('studio.feedbackCommentPlaceholder')}
                                            />
                                        </label>

                                        <Button className="w-full" isLoading={feedbackMutation.isPending} onClick={() => feedbackMutation.mutate()}>
                                            {t('studio.feedbackSubmit')}
                                        </Button>
                                    </CardContent>
                                </Card>

                                <Card>
                                    <CardHeader>
                                        <CardTitle>{t('studio.revisionCreateTitle')}</CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <Input
                                            label={t('studio.feedbackComment')}
                                            value={revisionComment}
                                            onChange={(event) => setRevisionComment(event.target.value)}
                                            placeholder={t('studio.revisionPlaceholder')}
                                        />
                                        <Button className="w-full" isLoading={revisionMutation.isPending} onClick={() => revisionMutation.mutate()}>
                                            {t('studio.revisionAction')}
                                        </Button>
                                    </CardContent>
                                </Card>
                            </div>
                        </div>
                    ) : null}
                </div>
            </div>
        </div>
    )
}
