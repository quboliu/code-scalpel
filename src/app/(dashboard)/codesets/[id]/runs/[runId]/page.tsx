'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, PlayCircle } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { ConfirmDialog } from '@/components/hf/ConfirmDialog'
import { EmptyState } from '@/components/hf/EmptyState'
import { useI18n } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import { ResolvedReferencesIndicator } from '@/components/paradigms/ResolvedReferencesIndicator'
import {
    ArtifactListCard,
    RunSummaryBanner,
    StudioTopNav,
    WorkflowStepTimeline,
    canCancelRun,
    canRetryRun,
    parseWorkflowSteps,
    summarizeWorkflowSteps,
} from '../../_components'

export default function StudioRunDetailPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const runId = params.runId as string
    const queryClient = useQueryClient()
    const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false)

    const runQuery = useQuery({
        queryKey: ['generation-run', runId],
        queryFn: () => api.generation.get(runId),
        refetchInterval: (query) => {
            const status = query.state.data?.status
            return status === 'pending' || status === 'planning' || status === 'running' || status === 'validating'
                ? 3000
                : false
        },
    })

    const artifactsQuery = useQuery({
        queryKey: ['artifacts', projectId, 'run-detail'],
        queryFn: () => api.artifacts.list(projectId, { page: 1, page_size: 20 }),
        enabled: Boolean(projectId),
    })

    const cancelRunMutation = useMutation({
        mutationFn: (targetRunId: string) => api.generation.cancel(targetRunId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['generation-run', runId] })
            queryClient.invalidateQueries({ queryKey: ['generation-runs', projectId] })
            setCancelConfirmOpen(false)
        },
    })

    const retryRunMutation = useMutation({
        mutationFn: (targetRunId: string) => api.generation.retry(targetRunId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['generation-run', runId] })
            queryClient.invalidateQueries({ queryKey: ['generation-runs', projectId] })
            queryClient.invalidateQueries({ queryKey: ['artifacts', projectId] })
        },
    })

    if (runQuery.isLoading || artifactsQuery.isLoading) {
        return (
            <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
                <div className="space-y-5">
                    <div className="space-y-3 border-b border-black/[0.06] pb-4">
                        <div className="h-4 w-28 animate-pulse rounded bg-neutral-100" />
                        <div className="h-8 w-64 max-w-full animate-pulse rounded bg-neutral-100" />
                        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-neutral-100" />
                    </div>
                    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_380px]">
                        <CardSkeleton className="h-[360px]" />
                        <CardSkeleton className="h-[360px]" />
                    </div>
                </div>
            </div>
        )
    }

    if (!runQuery.data) {
        return (
            <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
                <EmptyState
                    icon={<PlayCircle className="h-10 w-10" />}
                    title={t('studio.runMissing')}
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

    const run = runQuery.data
    const workflow = summarizeWorkflowSteps(parseWorkflowSteps(run.context_plan))
    const relatedArtifacts = (artifactsQuery.data?.artifacts || []).filter((artifact) => artifact.generation_run_id === run.id)

    return (
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
            <div className="space-y-6">
                <StudioTopNav
                    backHref={`/codesets/${projectId}`}
                    backLabel={t('common.backToCodeset')}
                    title={t('studio.runDetailTitle')}
                    subtitle={t('studio.runDetailSubtitle')}
                    badges={[run.mode, run.status, run.diagram_set?.name || run.target_kind]}
                />

                <ResolvedReferencesIndicator
                    resolvedReferences={run.context_plan.resolved_references}
                />

                <RunSummaryBanner t={t} locale={locale} run={run} />

                <div className="flex flex-wrap gap-3">
                <Button
                    variant="outline"
                    className="rounded-full"
                    disabled={!canRetryRun(run.status)}
                    isLoading={retryRunMutation.isPending}
                    onClick={() => retryRunMutation.mutate(run.id)}
                >
                    {t('studio.retryAction')}
                </Button>
                <Button
                    variant="destructive"
                    className="rounded-full"
                    disabled={!canCancelRun(run.status)}
                    isLoading={cancelRunMutation.isPending}
                    onClick={() => setCancelConfirmOpen(true)}
                >
                    {t('studio.cancelAction')}
                </Button>
                </div>

                <div className="grid gap-6 xl:grid-cols-[minmax(0,1.05fr)_380px]">
                <div className="space-y-6">
                    <WorkflowStepTimeline
                        t={t}
                        locale={locale}
                        title={t('studio.workflowTitle')}
                        description={t('studio.workflowDescription')}
                        summary={workflow}
                    />

                    <Card className="border-black/[0.07] bg-white shadow-sm">
                        <CardHeader className="p-4">
                            <CardTitle>{t('studio.runRequestTitle')}</CardTitle>
                            <CardDescription>{t('studio.runRequestDescription')}</CardDescription>
                        </CardHeader>
                        <CardContent className="p-4 pt-0">
                            <pre className="overflow-auto rounded-xl border border-black/[0.08] bg-slate-950 p-4 text-sm leading-relaxed text-slate-100">
                                {JSON.stringify(run.request_config, null, 2)}
                            </pre>
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-4">
                    <Card className="border-black/[0.07] bg-white shadow-sm">
                        <CardHeader className="p-4">
                            <CardTitle>{t('studio.runArtifactsTitle')}</CardTitle>
                            <CardDescription>{t('studio.runArtifactsDescription')}</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3 p-4 pt-0">
                            {relatedArtifacts.length === 0 ? (
                                <div className="rounded-xl border border-dashed border-black/[0.08] bg-neutral-50/70 p-4 text-center text-sm text-neutral-500">
                                    {t('studio.runArtifactsEmpty')}
                                </div>
                            ) : (
                                relatedArtifacts.map((artifact) => (
                                    <ArtifactListCard key={artifact.id} t={t} locale={locale} projectId={projectId} artifact={artifact} />
                                ))
                            )}
                        </CardContent>
                    </Card>

                    <Card className="border-black/[0.07] bg-white shadow-sm">
                        <CardHeader className="p-4">
                            <CardTitle>{t('studio.runMetaTitle')}</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3 p-4 pt-0">
                            <div className="rounded-xl border border-black/[0.07] bg-neutral-50/70 p-3">
                                <p className="text-xs font-medium text-neutral-500">{t('studio.runSourceJob')}</p>
                                <p className="mt-1 break-all text-sm font-medium text-neutral-950">{run.source_job_id || t('common.notAvailable')}</p>
                            </div>
                            <div className="rounded-xl border border-black/[0.07] bg-neutral-50/70 p-3">
                                <p className="text-xs font-medium text-neutral-500">{t('studio.runSourceFingerprint')}</p>
                                <p className="mt-1 break-all text-sm font-medium text-neutral-950">{run.source_fingerprint}</p>
                            </div>
                            <div className="rounded-xl border border-black/[0.07] bg-neutral-50/70 p-3">
                                <p className="text-xs font-medium text-neutral-500">{t('studio.runUpdatedAt')}</p>
                                <p className="mt-1 break-all text-sm font-medium text-neutral-950">{formatDate(run.updated_at, locale)}</p>
                            </div>
                        </CardContent>
                    </Card>

                    {relatedArtifacts[0] ? (
                        <Link href={`/codesets/${projectId}/artifacts/${relatedArtifacts[0].id}`}>
                            <Button className="w-full rounded-full">
                                <FileText className="mr-1.5 h-4 w-4" />
                                {t('studio.openLatestArtifact')}
                            </Button>
                        </Link>
                    ) : (
                        <Link href={`/codesets/${projectId}`}>
                            <Button variant="outline" className="w-full rounded-full">
                                <PlayCircle className="mr-1.5 h-4 w-4" />
                                {t('common.backToCodeset')}
                            </Button>
                        </Link>
                    )}
                </div>
                </div>
            </div>
            <ConfirmDialog
                open={cancelConfirmOpen}
                title={t('studio.cancelConfirmTitle')}
                description={t('studio.cancelConfirmDescription')}
                confirmLabel={t('studio.cancelConfirmAction')}
                cancelLabel={t('common.cancel')}
                danger
                pending={cancelRunMutation.isPending}
                onConfirm={() => cancelRunMutation.mutate(run.id)}
                onCancel={() => setCancelConfirmOpen(false)}
            />
        </div>
    )
}
