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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { ConfirmDialog } from '@/components/hf/ConfirmDialog'
import { EmptyState } from '@/components/hf/EmptyState'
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
    const [revisionConfirmOpen, setRevisionConfirmOpen] = useState(false)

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
            setRevisionConfirmOpen(false)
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
            <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
                <div className="space-y-5">
                    <div className="space-y-3 border-b border-black/[0.06] pb-4">
                        <div className="h-4 w-28 animate-pulse rounded bg-neutral-100" />
                        <div className="h-8 w-72 max-w-full animate-pulse rounded bg-neutral-100" />
                        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-neutral-100" />
                    </div>
                    <CardSkeleton className="h-[168px]" />
                    <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
                        <CardSkeleton className="h-[360px]" />
                        <CardSkeleton className="h-[360px]" />
                    </div>
                </div>
            </div>
        )
    }

    if (!artifact) {
        return (
            <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
                <EmptyState
                    icon={<FileText className="h-10 w-10" />}
                    title={t('studio.artifactMissing')}
                    action={
                        <Link
                            href={`/codesets/${projectId}`}
                            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-medium text-neutral-700 hover:text-neutral-950"
                        >
                            {t('common.backToCodeset')}
                        </Link>
                    }
                />
            </div>
        )
    }

    return (
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
            <div className="space-y-6">
                <StudioTopNav
                    backHref={`/codesets/${projectId}`}
                    backLabel={t('common.backToCodeset')}
                    title={t('studio.artifactDetailTitle')}
                    subtitle={t('studio.artifactDetailSubtitle')}
                    badges={[artifact.engine, artifact.artifact_type, `v${artifact.version_no}`]}
                />

            <Card className="border-black/[0.07] bg-white shadow-sm">
                <CardContent className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <p className="text-lg font-semibold text-neutral-950">{artifact.title}</p>
                            <p className="mt-1 text-sm text-neutral-500">{artifact.summary || artifact.preview_text || artifact.id}</p>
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
                            <div key={item.label} className="rounded-xl border border-black/[0.07] bg-neutral-50/70 p-3">
                                <p className="text-xs font-medium text-neutral-500">{item.label}</p>
                                <p className="mt-1 break-all text-sm font-medium text-neutral-950">{item.value}</p>
                            </div>
                        ))}
                    </div>

                    <div className="mt-4 flex flex-wrap gap-3">
                        <Button size="sm" variant="outline" className="rounded-full" onClick={handleDownloadArtifact}>
                            <Download className="mr-1.5 h-4 w-4" />
                            {t('studio.downloadArtifactAction')}
                        </Button>
                        <Button size="sm" variant="outline" className="rounded-full" onClick={handleDownloadReport}>
                            <FileText className="mr-1.5 h-4 w-4" />
                            {t('studio.downloadReportAction')}
                        </Button>
                        {artifact.run ? (
                            <Link href={`/codesets/${projectId}/runs/${artifact.run.id}`}>
                                <Button size="sm" variant="outline" className="rounded-full">{t('studio.openRun')}</Button>
                            </Link>
                        ) : null}
                    </div>
                </CardContent>
            </Card>

            <div className="grid gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
                <div className="space-y-4">
                    <Card className="border-black/[0.07] bg-white shadow-sm">
                        <CardHeader className="p-4">
                            <CardTitle>{t('studio.lineageTitle')}</CardTitle>
                            <p className="text-sm text-neutral-500">{t('studio.lineageDescription')}</p>
                        </CardHeader>
                        <CardContent className="space-y-2 p-4 pt-0">
                            {lineage.map((item, index) => {
                                const isCurrent = currentLineageCard?.id === item.id
                                const isRoot = index === 0
                                const isLatest = index === lineage.length - 1
                                return (
                                    <Link
                                        key={item.id}
                                        href={`/codesets/${projectId}/artifacts/${item.id}`}
                                        className={cn(
                                            'block rounded-xl border p-3 transition-colors',
                                            isCurrent
                                                ? 'border-black bg-neutral-50 shadow-sm'
                                                : 'border-black/[0.07] bg-white hover:border-black/15 hover:bg-neutral-50'
                                        )}
                                    >
                                        <div className="flex flex-wrap gap-1.5">
                                            <Badge variant="outline">v{item.version_no}</Badge>
                                            {isRoot ? <Badge variant="secondary">{t('studio.lineageRootBadge')}</Badge> : null}
                                            {isLatest ? <Badge variant="secondary">{t('studio.lineageLatestBadge')}</Badge> : null}
                                            {isCurrent ? <Badge variant="default">{t('studio.lineageCurrentBadge')}</Badge> : null}
                                        </div>
                                        <p className="mt-2 text-sm font-medium text-neutral-950">{item.title}</p>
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
                    <TabsList className="rounded-full border border-black/[0.08] bg-white p-0.5">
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
                        <Card className="border-black/[0.07] bg-white shadow-sm">
                            <CardContent className="p-0">
                                <div className="rounded-xl bg-slate-950 p-5 text-slate-100">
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
                        <Card className="border-black/[0.07] bg-white shadow-sm">
                            <CardHeader className="p-4">
                                <CardTitle>{t('studio.reportBodyTitle')}</CardTitle>
                            </CardHeader>
                            <CardContent className="p-4 pt-0">
                                <pre className="max-h-[780px] overflow-auto whitespace-pre-wrap rounded-xl border border-black/[0.08] bg-slate-950 p-4 text-sm leading-relaxed text-slate-100">
                                    {reportQuery.data?.markdown || t('studio.reportUnavailable')}
                                </pre>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="activity">
                        <div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                            <Card className="border-black/[0.07] bg-white shadow-sm">
                                <CardHeader className="p-4">
                                    <CardTitle>{t('studio.recentFeedbackTitle')}</CardTitle>
                                </CardHeader>
                                <CardContent className="p-4 pt-0">
                                    {feedback.length === 0 ? (
                                        <div className="rounded-xl border border-dashed border-black/[0.08] bg-neutral-50/70 p-4 text-center text-sm text-neutral-500">
                                            {t('studio.noFeedback')}
                                        </div>
                                    ) : (
                                        <FeedbackList locale={locale} feedback={feedback} />
                                    )}
                                </CardContent>
                            </Card>

                            <div className="space-y-4">
                                <Card className="border-black/[0.07] bg-white shadow-sm">
                                    <CardHeader className="p-4">
                                        <CardTitle>{t('studio.feedbackTitle')}</CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-4 p-4 pt-0">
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

                                        <Button className="w-full rounded-full" isLoading={feedbackMutation.isPending} onClick={() => feedbackMutation.mutate()}>
                                            {t('studio.feedbackSubmit')}
                                        </Button>
                                    </CardContent>
                                </Card>

                                <Card className="border-black/[0.07] bg-white shadow-sm">
                                    <CardHeader className="p-4">
                                        <CardTitle>{t('studio.revisionCreateTitle')}</CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-4 p-4 pt-0">
                                        <Input
                                            label={t('studio.feedbackComment')}
                                            value={revisionComment}
                                            onChange={(event) => setRevisionComment(event.target.value)}
                                            placeholder={t('studio.revisionPlaceholder')}
                                        />
                                        <Button className="w-full rounded-full" isLoading={revisionMutation.isPending} onClick={() => setRevisionConfirmOpen(true)}>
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
            <ConfirmDialog
                open={revisionConfirmOpen}
                title={t('studio.revisionConfirmTitle')}
                description={t('studio.revisionConfirmDescription')}
                confirmLabel={t('studio.revisionConfirmAction')}
                cancelLabel={t('common.cancel')}
                pending={revisionMutation.isPending}
                onConfirm={() => revisionMutation.mutate()}
                onCancel={() => setRevisionConfirmOpen(false)}
            />
        </div>
    )
}
