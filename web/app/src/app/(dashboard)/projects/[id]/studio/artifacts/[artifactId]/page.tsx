'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, FileText, MessageSquareText, Workflow } from 'lucide-react'
import { toast } from 'sonner'
import { ApiError, api, type ArtifactFeedback } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import {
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

    const [feedbackType, setFeedbackType] = useState<ArtifactFeedback['feedback_type']>('needs_revision')
    const [feedbackRating, setFeedbackRating] = useState('4')
    const [feedbackComment, setFeedbackComment] = useState('')
    const [revisionComment, setRevisionComment] = useState('')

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
            toast.success(t('studio.feedbackSuccess'))
        },
        onError: (error) => {
            if (error instanceof ApiError) {
                toast.error(error.message || t('studio.feedbackError'))
                return
            }
            toast.error(error instanceof Error ? error.message : t('studio.feedbackError'))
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
            toast.success(t('studio.revisionSuccess'))
        },
        onError: (error) => {
            if (error instanceof ApiError) {
                toast.error(error.message || t('studio.revisionError'))
                return
            }
            toast.error(error instanceof Error ? error.message : t('studio.revisionError'))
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
            toast.success(t('studio.downloadArtifactSuccess'))
        } catch (error) {
            if (error instanceof ApiError) {
                toast.error(error.message || t('studio.downloadArtifactError'))
                return
            }
            toast.error(error instanceof Error ? error.message : t('studio.downloadArtifactError'))
        }
    }

    const handleDownloadReport = async () => {
        try {
            const result = await api.artifacts.downloadReport(artifactId)
            triggerBrowserDownload(result.blob, result.filename || `${artifactId}-generation-report.md`)
            toast.success(t('studio.downloadReportSuccess'))
        } catch (error) {
            if (error instanceof ApiError) {
                toast.error(error.message || t('studio.downloadReportError'))
                return
            }
            toast.error(error instanceof Error ? error.message : t('studio.downloadReportError'))
        }
    }

    if (artifactQuery.isLoading || contentQuery.isLoading || reportQuery.isLoading || feedbackQuery.isLoading || lineageQuery.isLoading) {
        return (
            <div className="space-y-4 p-6">
                <Skeleton className="h-8 w-48" />
                <Skeleton className="h-4 w-96" />
                <Skeleton className="h-64" />
            </div>
        )
    }

    if (!artifact) {
        return (
            <div className="rounded-lg border border-destructive bg-destructive/10 p-6 text-sm font-medium text-destructive">
                {t('studio.artifactMissing')}
            </div>
        )
    }

    return (
        <div className="space-y-6">
            <StudioTopNav
                backHref={`/projects/${projectId}/studio`}
                backLabel={t('studio.backToStudio')}
                title={t('studio.artifactDetailTitle')}
                subtitle={t('studio.artifactDetailSubtitle')}
                badges={[artifact.engine, artifact.artifact_type, `v${artifact.version_no}`]}
            />

            <Card>
                <CardContent className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <p className="text-lg font-semibold text-foreground">{artifact.title}</p>
                            <p className="mt-1 text-sm text-muted-foreground">{artifact.summary || artifact.preview_text || artifact.id}</p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {artifact.run ? <Badge variant="outline">{getTranslatedRunStatus(t, artifact.run.status)}</Badge> : null}
                            <Badge variant="outline">{artifact.engine}</Badge>
                            <Badge variant="secondary">{artifactLineagePosition}</Badge>
                        </div>
                    </div>

                    <Separator className="my-4" />

                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        {[
                            { label: t('studio.artifactCreatedAt'), value: formatDate(artifact.created_at, locale) },
                            { label: t('studio.artifactRun'), value: artifact.run?.id || t('common.notAvailable') },
                            { label: t('studio.artifactParent'), value: artifact.parent_artifact_id || t('studio.lineageRootValue') },
                            { label: t('studio.lineagePath'), value: artifactLineagePosition },
                        ].map((item) => (
                            <div key={item.label} className="rounded-md border bg-muted/50 p-3">
                                <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
                                <p className="mt-1 break-all text-sm font-medium text-foreground">{item.value}</p>
                            </div>
                        ))}
                    </div>

                    <div className="mt-4 flex flex-wrap gap-3">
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
                </CardContent>
            </Card>

            <div className="grid gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
                <div className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.lineageTitle')}</CardTitle>
                            <p className="text-sm text-muted-foreground">{t('studio.lineageDescription')}</p>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            {lineage.map((item, index) => {
                                const isCurrent = currentLineageCard?.id === item.id
                                const isRoot = index === 0
                                const isLatest = index === lineage.length - 1
                                return (
                                    <Link
                                        key={item.id}
                                        href={`/projects/${projectId}/studio/artifacts/${item.id}`}
                                        className={cn(
                                            'block rounded-md border p-3 transition-colors',
                                            isCurrent
                                                ? 'border-primary bg-primary/5 shadow-sm'
                                                : 'hover:bg-accent'
                                        )}
                                    >
                                        <div className="flex flex-wrap gap-1.5">
                                            <Badge variant="outline">v{item.version_no}</Badge>
                                            {isRoot ? <Badge variant="secondary">{t('studio.lineageRootBadge')}</Badge> : null}
                                            {isLatest ? <Badge variant="secondary">{t('studio.lineageLatestBadge')}</Badge> : null}
                                            {isCurrent ? <Badge variant="default">{t('studio.lineageCurrentBadge')}</Badge> : null}
                                        </div>
                                        <p className="mt-2 text-sm font-medium text-foreground">{item.title}</p>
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

                <Tabs defaultValue="content">
                    <TabsList>
                        <TabsTrigger value="content" className="gap-1.5">
                            <FileText className="h-4 w-4" />
                            {t('studio.tabContent')}
                        </TabsTrigger>
                        <TabsTrigger value="report" className="gap-1.5">
                            <Workflow className="h-4 w-4" />
                            {t('studio.tabReport')}
                        </TabsTrigger>
                        <TabsTrigger value="activity" className="gap-1.5">
                            <MessageSquareText className="h-4 w-4" />
                            {t('studio.tabActivity')}
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="content">
                        <Card>
                            <CardContent className="p-0">
                                <div className="rounded-md bg-slate-950 p-5 text-slate-100">
                                    <p className="text-xs font-medium text-slate-400">{t('studio.artifactContentTitle')}</p>
                                    <pre className="mt-2 max-h-[780px] overflow-auto whitespace-pre-wrap text-sm leading-relaxed">
                                        {contentQuery.data?.inline_content || t('studio.artifactContentUnavailable')}
                                    </pre>
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="report" className="space-y-4">
                        <EvidenceCoveragePanel t={t} evidence={reportQuery.data?.evidence_coverage} />
                        <Card>
                            <CardHeader>
                                <CardTitle>{t('studio.reportBodyTitle')}</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <pre className="max-h-[780px] overflow-auto whitespace-pre-wrap rounded-md border bg-slate-950 p-4 text-sm leading-relaxed text-slate-100">
                                    {reportQuery.data?.markdown || t('studio.reportUnavailable')}
                                </pre>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="activity">
                        <div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                            <Card>
                                <CardHeader>
                                    <CardTitle>{t('studio.recentFeedbackTitle')}</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    {feedback.length === 0 ? (
                                        <div className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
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
                                        <Select
                                            label={t('studio.feedbackType')}
                                            value={feedbackType}
                                            onChange={(event) => setFeedbackType(event.target.value as ArtifactFeedback['feedback_type'])}
                                        >
                                            <option value="useful">{t('studio.feedbackTypes.useful')}</option>
                                            <option value="inaccurate">{t('studio.feedbackTypes.inaccurate')}</option>
                                            <option value="incomplete">{t('studio.feedbackTypes.incomplete')}</option>
                                            <option value="broken_format">{t('studio.feedbackTypes.broken_format')}</option>
                                            <option value="needs_revision">{t('studio.feedbackTypes.needs_revision')}</option>
                                        </Select>

                                        <Select
                                            label={t('studio.feedbackRating')}
                                            value={feedbackRating}
                                            onChange={(event) => setFeedbackRating(event.target.value)}
                                        >
                                            {[1, 2, 3, 4, 5].map((rating) => (
                                                <option key={rating} value={String(rating)}>
                                                    {rating}
                                                </option>
                                            ))}
                                        </Select>

                                        <Textarea
                                            label={t('studio.feedbackComment')}
                                            className="min-h-[120px]"
                                            value={feedbackComment}
                                            onChange={(event) => setFeedbackComment(event.target.value)}
                                            placeholder={t('studio.feedbackCommentPlaceholder')}
                                        />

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
                    </TabsContent>
                </Tabs>
            </div>
        </div>
    )
}
