'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, PlayCircle } from 'lucide-react'
import { ApiError, api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useI18n } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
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

    const runQuery = useQuery({
        queryKey: ['generation-run', runId],
        queryFn: () => api.generation.get(runId),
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
            <div className="flex flex-1 items-center justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary-600" />
            </div>
        )
    }

    if (!runQuery.data) {
        return (
            <div className="rounded-[24px] border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-700">
                {t('studio.runMissing')}
            </div>
        )
    }

    const run = runQuery.data
    const workflow = summarizeWorkflowSteps(parseWorkflowSteps(run.context_plan))
    const relatedArtifacts = (artifactsQuery.data?.artifacts || []).filter((artifact) => artifact.generation_run_id === run.id)

    return (
        <div className="app-page gap-4">
            <StudioTopNav
                backHref={`/projects/${projectId}/studio`}
                backLabel={t('studio.backToStudio')}
                title={t('studio.runDetailTitle')}
                subtitle={t('studio.runDetailSubtitle')}
                badges={[run.mode, run.status, run.template?.name || run.target_kind]}
            />

            <RunSummaryBanner t={t} locale={locale} run={run} />

            <div className="flex flex-wrap gap-3">
                <Button
                    variant="outline"
                    disabled={!canRetryRun(run.status)}
                    isLoading={retryRunMutation.isPending}
                    onClick={() => retryRunMutation.mutate(run.id)}
                >
                    {t('studio.retryAction')}
                </Button>
                <Button
                    variant="destructive"
                    disabled={!canCancelRun(run.status)}
                    isLoading={cancelRunMutation.isPending}
                    onClick={() => cancelRunMutation.mutate(run.id)}
                >
                    {t('studio.cancelAction')}
                </Button>
            </div>

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_380px]">
                <div className="space-y-4">
                    <WorkflowStepTimeline
                        t={t}
                        locale={locale}
                        title={t('studio.workflowTitle')}
                        description={t('studio.workflowDescription')}
                        summary={workflow}
                    />

                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.runRequestTitle')}</CardTitle>
                            <p className="text-sm leading-6 text-slate-600">{t('studio.runRequestDescription')}</p>
                        </CardHeader>
                        <CardContent>
                            <pre className="overflow-auto rounded-[20px] border border-[rgba(148,121,92,0.18)] bg-slate-950 p-4 text-sm leading-7 text-slate-100">
                                {JSON.stringify(run.request_config, null, 2)}
                            </pre>
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.runArtifactsTitle')}</CardTitle>
                            <p className="text-sm leading-6 text-slate-600">{t('studio.runArtifactsDescription')}</p>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            {relatedArtifacts.length === 0 ? (
                                <div className="rounded-[20px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(248,243,237,0.54)] px-4 py-5 text-sm text-slate-600">
                                    {t('studio.runArtifactsEmpty')}
                                </div>
                            ) : (
                                relatedArtifacts.map((artifact) => (
                                    <ArtifactListCard key={artifact.id} t={t} locale={locale} projectId={projectId} artifact={artifact} />
                                ))
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.runMetaTitle')}</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <div className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{t('studio.runSourceJob')}</p>
                                <p className="mt-2 break-all text-sm font-semibold text-slate-900">{run.source_job_id || t('common.notAvailable')}</p>
                            </div>
                            <div className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{t('studio.runSourceFingerprint')}</p>
                                <p className="mt-2 break-all text-sm font-semibold text-slate-900">{run.source_fingerprint}</p>
                            </div>
                            <div className="rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(248,243,237,0.6)] p-4">
                                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{t('studio.runUpdatedAt')}</p>
                                <p className="mt-2 break-all text-sm font-semibold text-slate-900">{formatDate(run.updated_at, locale)}</p>
                            </div>
                        </CardContent>
                    </Card>

                    {relatedArtifacts[0] ? (
                        <Link href={`/projects/${projectId}/studio/artifacts/${relatedArtifacts[0].id}`}>
                            <Button className="w-full">
                                <FileText className="mr-1.5 h-4 w-4" />
                                {t('studio.openLatestArtifact')}
                            </Button>
                        </Link>
                    ) : (
                        <Link href={`/projects/${projectId}/studio`}>
                            <Button variant="outline" className="w-full">
                                <PlayCircle className="mr-1.5 h-4 w-4" />
                                {t('studio.backToStudio')}
                            </Button>
                        </Link>
                    )}
                </div>
            </div>
        </div>
    )
}
