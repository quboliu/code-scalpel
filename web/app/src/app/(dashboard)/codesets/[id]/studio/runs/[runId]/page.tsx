'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, PlayCircle } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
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
            <div className="space-y-4 p-6">
                <Skeleton className="h-8 w-48" />
                <Skeleton className="h-4 w-96" />
                <Skeleton className="h-64" />
            </div>
        )
    }

    if (!runQuery.data) {
        return (
            <div className="rounded-lg border border-destructive bg-destructive/10 p-6 text-sm font-medium text-destructive">
                {t('studio.runMissing')}
            </div>
        )
    }

    const run = runQuery.data
    const workflow = summarizeWorkflowSteps(parseWorkflowSteps(run.context_plan))
    const relatedArtifacts = (artifactsQuery.data?.artifacts || []).filter((artifact) => artifact.generation_run_id === run.id)

    return (
        <div className="space-y-6">
            <StudioTopNav
                backHref={`/codesets/${projectId}/studio`}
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

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.05fr)_380px]">
                <div className="space-y-6">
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
                            <CardDescription>{t('studio.runRequestDescription')}</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <pre className="overflow-auto rounded-md border bg-slate-950 p-4 text-sm leading-relaxed text-slate-100">
                                {JSON.stringify(run.request_config, null, 2)}
                            </pre>
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.runArtifactsTitle')}</CardTitle>
                            <CardDescription>{t('studio.runArtifactsDescription')}</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            {relatedArtifacts.length === 0 ? (
                                <div className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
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
                            <div className="rounded-md border bg-muted/50 p-3">
                                <p className="text-xs font-medium text-muted-foreground">{t('studio.runSourceJob')}</p>
                                <p className="mt-1 break-all text-sm font-medium text-foreground">{run.source_job_id || t('common.notAvailable')}</p>
                            </div>
                            <div className="rounded-md border bg-muted/50 p-3">
                                <p className="text-xs font-medium text-muted-foreground">{t('studio.runSourceFingerprint')}</p>
                                <p className="mt-1 break-all text-sm font-medium text-foreground">{run.source_fingerprint}</p>
                            </div>
                            <div className="rounded-md border bg-muted/50 p-3">
                                <p className="text-xs font-medium text-muted-foreground">{t('studio.runUpdatedAt')}</p>
                                <p className="mt-1 break-all text-sm font-medium text-foreground">{formatDate(run.updated_at, locale)}</p>
                            </div>
                        </CardContent>
                    </Card>

                    {relatedArtifacts[0] ? (
                        <Link href={`/codesets/${projectId}/studio/artifacts/${relatedArtifacts[0].id}`}>
                            <Button className="w-full">
                                <FileText className="mr-1.5 h-4 w-4" />
                                {t('studio.openLatestArtifact')}
                            </Button>
                        </Link>
                    ) : (
                        <Link href={`/codesets/${projectId}/studio`}>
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
