'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, FileText, PlayCircle, XCircle } from 'lucide-react'
import { Highlight, themes } from 'prism-react-renderer'
import { api } from '@/lib/api'
import type { Artifact, GenerationRun } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { CodeBlock } from '@/components/hf/CodeBlock'
import { ConfirmDialog } from '@/components/hf/ConfirmDialog'
import { EmptyState } from '@/components/hf/EmptyState'
import { ErrorState } from '@/components/hf/ErrorState'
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
    getTranslatedRunStatus,
    parseWorkflowSteps,
    summarizeWorkflowSteps,
} from '../../_components'

const ARTIFACT_PAGE_SIZE = 20

// 关联产物完整性：artifacts.list 没有 generation_run_id 过滤参数（见 docs/backend-requests.md B3），
// 因此以真实 total 计算页数、并行拉全所有页，再按 artifact.id 去重后客户端过滤。
// 任一页失败都会让 Promise.all reject，查询进入错误态，绝不用不完整数据伪装空态。
async function listAllProjectArtifacts(projectId: string) {
    const first = await api.artifacts.list(projectId, { page: 1, page_size: ARTIFACT_PAGE_SIZE })
    const total = typeof first.total === 'number' ? first.total : (first.artifacts || []).length
    const pageCount = Math.max(1, Math.ceil(total / ARTIFACT_PAGE_SIZE))

    const pages = [first]
    if (pageCount > 1) {
        pages.push(
            ...(await Promise.all(
                Array.from({ length: pageCount - 1 }, (_, index) =>
                    api.artifacts.list(projectId, { page: index + 2, page_size: ARTIFACT_PAGE_SIZE })
                )
            ))
        )
    }

    const seen = new Set<string>()
    const artifacts: Artifact[] = []
    for (const page of pages) {
        for (const artifact of page.artifacts || []) {
            if (!seen.has(artifact.id)) {
                seen.add(artifact.id)
                artifacts.push(artifact)
            }
        }
    }
    return { artifacts, total }
}

function isActiveRunStatus(status: GenerationRun['status']) {
    return status === 'pending' || status === 'planning' || status === 'running' || status === 'validating'
}

// prism-react-renderer JSON 高亮；theme 仅提供 token 颜色，容器底色仍由 CodeBlock 的 --code-bg token 负责。
function renderJsonHighlight(code: string) {
    return (
        <Highlight code={code} language="json" theme={themes.vsDark}>
            {({ tokens, getLineProps, getTokenProps }) => (
                <>
                    {tokens.map((line, lineIndex) => (
                        <span key={lineIndex} {...getLineProps({ line })}>
                            {line.map((token, tokenIndex) => (
                                <span key={tokenIndex} {...getTokenProps({ token })} />
                            ))}
                            {lineIndex < tokens.length - 1 ? '\n' : null}
                        </span>
                    ))}
                </>
            )}
        </Highlight>
    )
}

export default function StudioRunDetailPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const runId = params.runId as string
    const queryClient = useQueryClient()
    const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false)
    const [fingerprintCopyState, setFingerprintCopyState] = useState<'idle' | 'success' | 'error'>('idle')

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
        queryFn: () => listAllProjectArtifacts(projectId),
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

    const run = runQuery.data
    const requestConfigJson = useMemo(
        () => (run ? JSON.stringify(run.request_config, null, 2) : ''),
        [run]
    )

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

    if (!run) {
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

    const workflow = summarizeWorkflowSteps(parseWorkflowSteps(run.context_plan))
    const relatedArtifacts = (artifactsQuery.data?.artifacts || []).filter((artifact) => artifact.generation_run_id === run.id)
    const latestArtifact = relatedArtifacts[0]
    const retryEnabled = canRetryRun(run.status)
    const cancelEnabled = canCancelRun(run.status)
    const translatedStatus = getTranslatedRunStatus(t, run.status)
    const sourceFingerprint = run.source_fingerprint

    async function copyFingerprint() {
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(sourceFingerprint)
            } else {
                // 安全 fallback：clipboard API 不可用时走隐藏 textarea + execCommand；
                // finally 保证 execCommand 返回 false 或直接抛异常时临时节点都清理；错误继续外抛，不静默假成功。
                const textarea = document.createElement('textarea')
                textarea.value = sourceFingerprint
                textarea.style.position = 'fixed'
                textarea.style.opacity = '0'
                document.body.appendChild(textarea)
                textarea.select()
                try {
                    const succeeded = document.execCommand('copy')
                    if (!succeeded) {
                        throw new Error('execCommand copy failed')
                    }
                } finally {
                    textarea.remove()
                }
            }
            setFingerprintCopyState('success')
        } catch {
            setFingerprintCopyState('error')
        }
    }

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

                <RunSummaryBanner t={t} locale={locale} run={run} isActive={isActiveRunStatus(run.status)} />

                <div className="flex flex-wrap gap-3">
                <div>
                    <Button
                        variant="outline"
                        className="rounded-full"
                        disabled={!retryEnabled}
                        isLoading={retryRunMutation.isPending}
                        aria-describedby={retryEnabled ? undefined : 'run-retry-disabled-reason'}
                        onClick={() => retryRunMutation.mutate(run.id)}
                    >
                        {t('studio.retryAction')}
                    </Button>
                    {!retryEnabled ? (
                        <p id="run-retry-disabled-reason" className="mt-1.5 max-w-56 text-xs text-neutral-500">
                            {t('studio.runRetryDisabledReason', { status: translatedStatus })}
                        </p>
                    ) : null}
                </div>
                <div>
                    <Button
                        variant="destructive"
                        className="rounded-full"
                        disabled={!cancelEnabled}
                        isLoading={cancelRunMutation.isPending}
                        aria-describedby={cancelEnabled ? undefined : 'run-cancel-disabled-reason'}
                        onClick={() => setCancelConfirmOpen(true)}
                    >
                        {t('studio.cancelAction')}
                    </Button>
                    {!cancelEnabled ? (
                        <p id="run-cancel-disabled-reason" className="mt-1.5 max-w-56 text-xs text-neutral-500">
                            {t('studio.runCancelDisabledReason', { status: translatedStatus })}
                        </p>
                    ) : null}
                </div>
                </div>

                <div className="grid gap-6 xl:grid-cols-[minmax(0,1.05fr)_380px]">
                <div className="space-y-6">
                    <Card className="border-black/[0.07] bg-white shadow-sm">
                        <CardHeader className="p-4">
                            <CardTitle>{t('studio.runArtifactsTitle')}</CardTitle>
                            <CardDescription>{t('studio.runArtifactsDescription')}</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3 p-4 pt-0">
                            {artifactsQuery.isError ? (
                                <ErrorState
                                    variant="inline"
                                    title={t('studio.runArtifactsLoadError')}
                                    error={artifactsQuery.error}
                                    onRetry={() => artifactsQuery.refetch()}
                                    retryLabel={t('common.retry')}
                                />
                            ) : (
                                <>
                                    <p className="text-xs text-neutral-500">
                                        {t('studio.runArtifactsScanSummary', {
                                            scanned: artifactsQuery.data?.total ?? 0,
                                            matched: relatedArtifacts.length,
                                        })}
                                    </p>
                                    {relatedArtifacts.length === 0 ? (
                                        <div className="rounded-xl border border-dashed border-black/[0.08] bg-neutral-50/70 p-4 text-center text-sm text-neutral-500">
                                            {t('studio.runArtifactsEmpty')}
                                        </div>
                                    ) : (
                                        relatedArtifacts.map((artifact) => (
                                            <ArtifactListCard key={artifact.id} t={t} locale={locale} projectId={projectId} artifact={artifact} />
                                        ))
                                    )}
                                </>
                            )}
                        </CardContent>
                    </Card>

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
                            <CodeBlock
                                content={requestConfigJson}
                                language="json"
                                maxHeight={420}
                                ariaLabel={t('studio.runRequestTitle')}
                                renderContent={renderJsonHighlight}
                            />
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-4">
                    <Card className="border-black/[0.07] bg-white shadow-sm">
                        <CardHeader className="p-4">
                            <CardTitle>{t('studio.runMetaTitle')}</CardTitle>
                        </CardHeader>
                        <CardContent className="p-4 pt-0">
                            <dl className="space-y-3">
                                <div className="rounded-xl border border-black/[0.07] bg-neutral-50/70 p-3">
                                    <dt className="text-xs font-medium text-neutral-500">{t('studio.runSourceJob')}</dt>
                                    <dd
                                        className="mt-1 truncate font-mono text-sm font-medium text-neutral-950"
                                        title={run.source_job_id || undefined}
                                    >
                                        {run.source_job_id || t('common.notAvailable')}
                                    </dd>
                                </div>
                                <div className="rounded-xl border border-black/[0.07] bg-neutral-50/70 p-3">
                                    <dt className="text-xs font-medium text-neutral-500">{t('studio.runSourceFingerprint')}</dt>
                                    <dd className="mt-1 flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={copyFingerprint}
                                            aria-label={t('studio.runCopyFingerprint')}
                                            title={run.source_fingerprint}
                                            className="inline-flex min-w-0 flex-1 items-center gap-1.5 rounded-md text-left font-mono text-sm font-medium text-neutral-950 transition-colors hover:text-neutral-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                        >
                                            <span className="truncate">{run.source_fingerprint}</span>
                                            {fingerprintCopyState === 'success' ? (
                                                <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                            ) : fingerprintCopyState === 'error' ? (
                                                <XCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-destructive" />
                                            ) : (
                                                <Copy aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                                            )}
                                        </button>
                                        <span
                                            role="status"
                                            className={
                                                fingerprintCopyState === 'error'
                                                    ? 'shrink-0 text-xs text-destructive'
                                                    : 'shrink-0 text-xs text-emerald-600'
                                            }
                                        >
                                            {fingerprintCopyState === 'success'
                                                ? t('studio.runCopySuccess')
                                                : fingerprintCopyState === 'error'
                                                    ? t('studio.runCopyError')
                                                    : ''}
                                        </span>
                                    </dd>
                                </div>
                                <div className="rounded-xl border border-black/[0.07] bg-neutral-50/70 p-3">
                                    <dt className="text-xs font-medium text-neutral-500">{t('studio.runUpdatedAt')}</dt>
                                    <dd className="mt-1 break-all text-sm font-medium text-neutral-950">{formatDate(run.updated_at, locale)}</dd>
                                </div>
                            </dl>
                        </CardContent>
                    </Card>

                    <Card className="border-black/[0.07] bg-white shadow-sm">
                        <CardHeader className="p-4">
                            <CardTitle>{t('studio.runNextStepTitle')}</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2 p-4 pt-0">
                            {run.status === 'success' && latestArtifact ? (
                                <Link href={`/codesets/${projectId}/artifacts/${latestArtifact.id}`}>
                                    <Button className="w-full rounded-full">
                                        <FileText className="mr-1.5 h-4 w-4" />
                                        {t('studio.openLatestArtifact')}
                                    </Button>
                                </Link>
                            ) : null}
                            {retryEnabled && run.status !== 'success' ? (
                                <Button
                                    className="w-full rounded-full"
                                    isLoading={retryRunMutation.isPending}
                                    onClick={() => retryRunMutation.mutate(run.id)}
                                >
                                    <PlayCircle className="mr-1.5 h-4 w-4" />
                                    {t('studio.runRetryNextStep')}
                                </Button>
                            ) : null}
                            <Link href={`/codesets/${projectId}`}>
                                <Button variant="outline" className="w-full rounded-full">
                                    {t('common.backToCodeset')}
                                </Button>
                            </Link>
                        </CardContent>
                    </Card>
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
