'use client'

import { useEffect, useMemo, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    ArrowLeft,
    CircleCheck,
    CircleDot,
    CircleX,
    Eye,
    FileText,
    Layers,
    Loader2,
    PlayCircle,
    Sparkles,
    Wrench,
    X,
    Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, type Skill, type StrategyStep, type DiagramSetDetail, type DocumentItem } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'

const MAX_REFERENCE_DOCS = 5

function parseSteps(deck: Skill): StrategyStep[] {
    try { return JSON.parse(deck.steps || '[]') } catch { return [] }
}

interface LiveStep {
    step_number: number
    step_type: string
    tool_name?: string
    reasoning?: string
    status: string
    duration_ms?: number
}

export default function RunCardPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const router = useRouter()
    const projectId = params.id as string
    const deckSlug = params.slug as string
    const queryClient = useQueryClient()

    // ── Form state ──
    const [goal, setGoal] = useState('')
    const [scopeNotes, setScopeNotes] = useState('')
    const [outputLanguage, setOutputLanguage] = useState<'zh' | 'en'>('zh')
    const [selectedDiagramSetId, setSelectedDiagramSetId] = useState('')
    const [selectedVersionId, setSelectedVersionId] = useState('')
    const [selectedRefDocIds, setSelectedRefDocIds] = useState<string[]>([])

    // ── Execution state ──
    const [sessionId, setSessionId] = useState<string | null>(null)
    const [liveSteps, setLiveSteps] = useState<LiveStep[]>([])
    const [liveResult, setLiveResult] = useState<string | null>(null)
    const [liveStatus, setLiveStatus] = useState<string | null>(null)
    const [liveError, setLiveError] = useState<string | null>(null)
    const [isStreaming, setIsStreaming] = useState(false)
    const [artifactId, setArtifactId] = useState<string | null>(null)

    // ── Data fetching ──
    const { data: deck, isLoading: deckLoading } = useQuery({
        queryKey: ['card-deck', deckSlug],
        queryFn: () => api.agent.getSkill(deckSlug),
    })

    // task 202605191058: any generation-category deck (currently only `paper`)
    // needs a diagram_set + optional reference documents.
    const isGeneration = deck?.category === 'generation'
    const steps = deck ? parseSteps(deck) : []
    const needsDiagramSet = isGeneration || steps.some(s => s.args_template.includes('{{diagram_set_id}}'))

    // Load diagram-sets if needed
    const diagramSetsQuery = useQuery({
        queryKey: ['diagram-sets-all'],
        queryFn: () => api.diagramSets.list({ page: 1, page_size: 200 }),
        enabled: needsDiagramSet,
    })
    const diagramSets: DiagramSetDetail[] = useMemo(
        () => diagramSetsQuery.data?.items || [],
        [diagramSetsQuery.data]
    )

    const selectedDiagramSet = useMemo(
        () => diagramSets.find((d) => d.id === selectedDiagramSetId),
        [diagramSets, selectedDiagramSetId]
    )

    // Load documents (across all collections) if needed
    const documentsQuery = useQuery({
        queryKey: ['documents-all'],
        queryFn: async () => {
            const { collections } = await api.docCollections.list()
            const lists = await Promise.all(
                collections.map((c) => api.docCollections.listDocuments(c.id))
            )
            return lists.flatMap((r) => r.documents)
        },
        enabled: needsDiagramSet,
    })
    const allDocuments: DocumentItem[] = documentsQuery.data || []

    // Load versions for selected diagram-set
    const versionsQuery = useQuery({
        queryKey: ['diagram-set-versions', selectedDiagramSetId],
        queryFn: () => api.diagramSets.versions(selectedDiagramSetId),
        enabled: !!selectedDiagramSetId,
    })
    const versions = versionsQuery.data?.versions || []

    useEffect(() => {
        if (versions.length > 0 && !selectedVersionId) {
            const defaultV = versions.find((v) => v.is_default) || versions[0]
            setSelectedVersionId(defaultV.id)
        }
    }, [versions, selectedVersionId])

    useEffect(() => { setSelectedVersionId('') }, [selectedDiagramSetId])

    // Diagram-set preview
    const selectedVersion = useMemo(
        () => versions.find((v) => v.id === selectedVersionId),
        [versions, selectedVersionId]
    )
    const previewBody = selectedVersion?.template_body || ''
    const rawEngine = selectedDiagramSet?.engine || 'mermaid'
    const isGraphEngine = ['mermaid', 'graphviz', 'd2', 'plantuml'].includes(rawEngine)
    const engineKey = (isGraphEngine ? rawEngine : 'mermaid') as GraphEngine

    // Latest successful job
    const { data: jobsData } = useQuery({
        queryKey: ['jobs', projectId],
        queryFn: () => api.jobs.list(projectId),
    })
    const latestSuccessJob = (jobsData?.jobs || []).find((j: { status: string }) => j.status === 'success')

    // Session data (for non-streaming fallback)
    const { data: session } = useQuery({
        queryKey: ['agent-session', sessionId],
        queryFn: () => api.agent.getSession(sessionId!),
        enabled: !!sessionId && !isStreaming,
    })

    // ── SSE streaming ──
    const startStream = useCallback(async (sid: string) => {
        setSessionId(sid)
        setLiveSteps([])
        setLiveResult(null)
        setLiveError(null)
        setLiveStatus('running')
        setIsStreaming(true)

        try {
            for await (const { event, data } of api.agent.stream(sid)) {
                const d = data as Record<string, unknown>
                switch (event) {
                    case 'step_start':
                        setLiveSteps(prev => [...prev, {
                            step_number: d.step_number as number,
                            step_type: d.step_type as string,
                            tool_name: d.tool_name as string | undefined,
                            reasoning: d.reasoning as string | undefined,
                            status: 'running',
                        }])
                        break
                    case 'step_complete':
                        setLiveSteps(prev => prev.map(s =>
                            s.step_number === (d.step_number as number)
                                ? { ...s, status: d.status as string, duration_ms: d.duration_ms as number }
                                : s
                        ))
                        break
                    case 'session_done':
                        setLiveStatus(d.status as string)
                        if (d.result) setLiveResult(d.result as string)
                        if (d.error_message) setLiveError(d.error_message as string)
                        break
                    case 'error':
                        setLiveStatus('failed')
                        if (d.error_message) setLiveError(d.error_message as string)
                        break
                }
            }
        } catch { /* stream ended */ } finally {
            setIsStreaming(false)
            queryClient.invalidateQueries({ queryKey: ['agent-session', sid] })
            queryClient.invalidateQueries({ queryKey: ['agent-sessions', projectId] })
            const sess = await api.agent.getSession(sid)
            if (sess.artifact_id) setArtifactId(sess.artifact_id)
        }
    }, [projectId, queryClient])

    // ── Run mutation ──
    // task 202605191058: options carries diagram_set_id / version + comma-separated
    // reference_document_ids (engine.go parses CSV → vars["reference_document_ids"]
    // → generate_with_template tool's parseCommaSeparatedUUIDs).
    const runMutation = useMutation({
        mutationFn: () => {
            const options: Record<string, string> = {}
            if (selectedDiagramSetId) {
                options.diagram_set_id = selectedDiagramSetId
                options.diagram_set_version_id = selectedVersionId
            }
            if (selectedRefDocIds.length > 0) {
                options.reference_document_ids = selectedRefDocIds.join(',')
            }
            return api.agent.runSkill(projectId, {
                skill: deckSlug,
                goal: goal.trim(),
                source_job_id: latestSuccessJob?.id,
                output_language: outputLanguage,
                ...(Object.keys(options).length > 0 ? { options } : {}),
            })
        },
        onSuccess: (data) => startStream(data.session_id),
        onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed'),
    })

    const displayStatus = isStreaming ? (liveStatus || 'running') : (session?.status || null)
    const displayResult = isStreaming ? liveResult : session?.result
    const displayError = isStreaming ? liveError : session?.error_message
    const isActive = !!sessionId && (displayStatus === 'pending' || displayStatus === 'running')

    const canSubmit = goal.trim() && (!needsDiagramSet || (selectedDiagramSetId && selectedVersionId))
        && (isGeneration ? !!latestSuccessJob : true)

    const toggleRefDoc = (docId: string) => {
        setSelectedRefDocIds((prev) => {
            if (prev.includes(docId)) {
                return prev.filter((id) => id !== docId)
            }
            if (prev.length >= MAX_REFERENCE_DOCS) {
                toast.error(t('studio.tooManyRefDocs'))
                return prev
            }
            return [...prev, docId]
        })
    }

    if (deckLoading) {
        return (
            <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
                <div className="space-y-5">
                    <div className="space-y-3 border-b border-black/[0.06] pb-4">
                        <div className="h-4 w-28 animate-pulse rounded bg-neutral-100" />
                        <div className="h-8 w-72 max-w-full animate-pulse rounded bg-neutral-100" />
                        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-neutral-100" />
                    </div>
                    <div className="grid gap-4 xl:grid-cols-2">
                        <CardSkeleton className="h-[400px]" />
                        <CardSkeleton className="h-[400px]" />
                    </div>
                </div>
            </div>
        )
    }

    if (!deck) {
        return (
            <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
                <EmptyState
                    icon={<Layers className="h-10 w-10" />}
                    title={`Card deck not found: ${deckSlug}`}
                    action={
                        <button
                            type="button"
                            onClick={() => router.push(`/codesets/${projectId}/agent`)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-medium text-neutral-700 hover:text-neutral-950"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            {t('studio.backToAgent')}
                        </button>
                    }
                />
            </div>
        )
    }

    return (
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
            <div className="space-y-6">
                <PageHeader
                    title={
                        <span className="inline-flex items-center gap-2">
                            <Sparkles className="h-6 w-6" />
                            {deck.name}
                        </span>
                    }
                    count={
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                            <Tag label={deck.category} variant="category" value={deck.category} />
                            <Tag label={deck.execution_mode} variant="neutral" />
                        </span>
                    }
                    description={deck.description}
                    action={
                        <button
                            type="button"
                            onClick={() => router.push(`/codesets/${projectId}/agent`)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-medium text-neutral-700 hover:text-neutral-950"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            {t('studio.backToAgent')}
                        </button>
                    }
                />

            {/* Main: Config Form + Preview */}
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
                {/* Left: Configuration */}
                <Card className="border-black/[0.07] bg-white shadow-sm">
                    <CardHeader className="p-4">
                        <CardTitle className="flex items-center gap-2">
                            <Zap className="h-4 w-4" />
                            {locale === 'zh' ? '运行配置' : 'Run Configuration'}
                        </CardTitle>
                        <CardDescription>
                            {locale === 'zh' ? '配置参数后点击运行' : 'Configure parameters and run'}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5 p-4 pt-0">
                        {/* DiagramSet selection (for generation cards) */}
                        {needsDiagramSet && (
                            <>
                                <Select
                                    label={t('studio.fields.diagramSet')}
                                    value={selectedDiagramSetId}
                                    onChange={(e) => setSelectedDiagramSetId(e.target.value)}
                                >
                                    <option value="">{t('studio.diagramSetSelectPlaceholder')}</option>
                                    {diagramSets.map((ds) => (
                                        <option key={ds.id} value={ds.id}>
                                            {ds.name} ({ds.engine})
                                        </option>
                                    ))}
                                </Select>

                                {selectedDiagramSetId && versions.length > 0 && (
                                    <Select
                                        label={locale === 'zh' ? '版本' : 'Version'}
                                        value={selectedVersionId}
                                        onChange={(e) => setSelectedVersionId(e.target.value)}
                                    >
                                        {versions.map((v) => (
                                            <option key={v.id} value={v.id}>
                                                v{v.version_no} {v.title ? `- ${v.title}` : ''} {v.is_default ? '(default)' : ''}
                                            </option>
                                        ))}
                                    </Select>
                                )}

                                {/* D3: Reference documents */}
                                <div className="space-y-2">
                                    <label className="text-sm font-medium text-foreground">
                                        {t('studio.fields.referenceDocs')}
                                    </label>
                                    <p className="text-xs text-muted-foreground">{t('studio.referenceDocsHint')}</p>
                                    {selectedRefDocIds.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5">
                                            {selectedRefDocIds.map((docId) => {
                                                const doc = allDocuments.find((d) => d.id === docId)
                                                return (
                                                    <Badge key={docId} variant="secondary" className="gap-1">
                                                        {doc?.title || docId.slice(0, 8)}
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleRefDoc(docId)}
                                                            className="ml-0.5 inline-flex h-3 w-3 items-center justify-center rounded-full hover:bg-foreground/10"
                                                        >
                                                            <X className="h-3 w-3" />
                                                        </button>
                                                    </Badge>
                                                )
                                            })}
                                        </div>
                                    )}
                                    <Select
                                        label=""
                                        value=""
                                        onChange={(e) => {
                                            if (e.target.value) toggleRefDoc(e.target.value)
                                        }}
                                    >
                                        <option value="">
                                            {t('studio.referenceDocsAddPlaceholder', {
                                                max: MAX_REFERENCE_DOCS - selectedRefDocIds.length,
                                            })}
                                        </option>
                                        {allDocuments
                                            .filter((d) => !selectedRefDocIds.includes(d.id))
                                            .map((d) => (
                                                <option key={d.id} value={d.id}>
                                                    {d.title}
                                                </option>
                                            ))}
                                    </Select>
                                </div>
                            </>
                        )}

                        {/* Goal */}
                        <Textarea
                            label={locale === 'zh' ? '目标 / 提示词' : 'Goal / Prompt'}
                            className="min-h-[100px]"
                            value={goal}
                            onChange={(e) => setGoal(e.target.value)}
                            placeholder={locale === 'zh' ? '描述你想要生成或分析的内容...' : 'Describe what you want to generate or analyze...'}
                        />

                        {/* Scope Notes */}
                        <Textarea
                            label={locale === 'zh' ? '范围说明（可选）' : 'Scope Notes (optional)'}
                            className="min-h-[60px]"
                            value={scopeNotes}
                            onChange={(e) => setScopeNotes(e.target.value)}
                            placeholder={locale === 'zh' ? '限定范围、重点关注的模块或文件...' : 'Limit scope, focus on specific modules or files...'}
                        />

                        {/* Output Language */}
                        <Select
                            label={locale === 'zh' ? '输出语言' : 'Output Language'}
                            value={outputLanguage}
                            onChange={(e) => setOutputLanguage(e.target.value as 'zh' | 'en')}
                        >
                            <option value="zh">中文</option>
                            <option value="en">English</option>
                        </Select>

                        {/* Submit */}
                        <Button
                            className="w-full gap-2 rounded-full"
                            disabled={!canSubmit || isActive}
                            isLoading={runMutation.isPending}
                            onClick={() => runMutation.mutate()}
                        >
                            <PlayCircle className="h-4 w-4" />
                            {locale === 'zh' ? '运行' : 'Run'}
                        </Button>

                        {isGeneration && !latestSuccessJob && (
                            <p className="rounded-full border border-black/[0.08] bg-neutral-50 px-3 py-1.5 text-center text-xs text-neutral-500">
                                {locale === 'zh' ? '需要先完成至少一次代码分析' : 'A completed analysis job is required'}
                            </p>
                        )}
                    </CardContent>
                </Card>

                {/* Right: Preview / Steps info */}
                <Card className="border-black/[0.07] bg-white shadow-sm">
                    <CardHeader className="p-4">
                        <CardTitle className="flex items-center gap-2">
                            <Eye className="h-4 w-4" />
                            {needsDiagramSet
                                ? t('studio.previewTitle')
                                : (locale === 'zh' ? '执行步骤预览' : 'Steps Preview')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                        {needsDiagramSet ? (
                            /* Diagram-set preview */
                            !selectedDiagramSetId ? (
                                <div className="flex h-[300px] items-center justify-center rounded-xl border border-dashed border-black/[0.08] bg-neutral-50/70">
                                    <div className="text-center">
                                        <FileText className="mx-auto h-8 w-8 text-neutral-300" />
                                        <p className="mt-2 text-sm text-neutral-500">
                                            {t('studio.previewSelectDiagramSet')}
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <Badge variant="outline">{selectedDiagramSet?.engine}</Badge>
                                        <Badge variant="secondary">{selectedDiagramSet?.source_kind}</Badge>
                                        {selectedDiagramSet?.tags?.slice(0, 3).map((tag) => (
                                            <Badge key={tag.tag} variant="secondary" className="text-[10px]">{tag.tag}</Badge>
                                        ))}
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-neutral-950">{selectedDiagramSet?.name}</p>
                                        {selectedDiagramSet?.summary && (
                                            <p className="mt-0.5 text-xs text-neutral-500">{selectedDiagramSet.summary}</p>
                                        )}
                                    </div>
                                    {previewBody ? (
                                        isGraphEngine ? (
                                            <div className="overflow-hidden rounded-xl border border-black/[0.08]">
                                                <GraphRenderer engine={engineKey} source={previewBody} className="min-h-[260px]" />
                                            </div>
                                        ) : (
                                            <div className="max-h-[340px] overflow-auto rounded-xl border border-black/[0.08] bg-slate-950 p-4">
                                                <pre className="whitespace-pre-wrap text-xs leading-relaxed text-slate-200 font-mono">{previewBody}</pre>
                                            </div>
                                        )
                                    ) : (
                                        <p className="text-xs text-neutral-500">{locale === 'zh' ? '无预览' : 'No preview available'}</p>
                                    )}
                                </div>
                            )
                        ) : (
                            /* Steps preview for analysis cards */
                            <div className="space-y-2">
                                {steps.length === 0 ? (
                                    <div className="flex h-[300px] items-center justify-center rounded-xl border border-dashed border-black/[0.08] bg-neutral-50/70">
                                        <div className="text-center">
                                            <Layers className="mx-auto h-8 w-8 text-neutral-300" />
                                            <p className="mt-2 text-sm text-neutral-500">
                                                {deck.execution_mode === 'freeform'
                                                    ? (locale === 'zh' ? '自由模式：LLM 将自主决策执行步骤' : 'Freeform: LLM decides execution steps')
                                                    : (locale === 'zh' ? '无预定义步骤' : 'No predefined steps')}
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    steps.map((step, i) => (
                                        <div key={i} className="rounded-xl border border-black/[0.07] bg-white p-3">
                                            <div className="flex items-center gap-2 mb-1">
                                                <span className="font-mono text-xs text-neutral-500">#{i + 1}</span>
                                                <Badge variant="outline" className="text-[10px]">{step.tool_name}</Badge>
                                            </div>
                                            <p className="text-xs text-neutral-500">{step.description}</p>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Execution Results */}
            {sessionId && (
                <div className="space-y-4">
                    {/* Live steps */}
                    {liveSteps.length > 0 && (
                        <Card className="border-black/[0.07] bg-white shadow-sm">
                            <CardHeader className="p-4">
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <Wrench className="h-4 w-4" />
                                    {locale === 'zh' ? '执行步骤' : 'Execution Steps'}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-1 p-4 pt-0">
                                {liveSteps.map((step) => {
                                    const StepIcon = step.status === 'success' ? CircleCheck
                                        : step.status === 'failed' ? CircleX
                                        : step.status === 'running' ? Loader2
                                        : CircleDot
                                    return (
                                        <div key={step.step_number} className="flex items-center gap-2 rounded-xl border border-black/[0.07] bg-white px-3 py-2">
                                            <StepIcon className={cn('h-3.5 w-3.5 shrink-0',
                                                step.status === 'success' && 'text-green-600',
                                                step.status === 'failed' && 'text-destructive',
                                                step.status === 'running' && 'text-blue-600 animate-spin',
                                            )} />
                                            <span className="font-mono text-xs text-neutral-500">#{step.step_number}</span>
                                            <span className="text-xs font-medium text-neutral-950">{step.tool_name || 'reasoning'}</span>
                                            {(step.duration_ms ?? 0) > 0 && (
                                                <span className="ml-auto text-xs text-neutral-500">{step.duration_ms}ms</span>
                                            )}
                                        </div>
                                    )
                                })}
                            </CardContent>
                        </Card>
                    )}

                    {/* Running indicator */}
                    {isActive && (
                        <div className="flex items-center gap-2 rounded-xl border border-black/[0.08] bg-neutral-50 px-4 py-3 text-sm text-neutral-500">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            {locale === 'zh' ? '执行中...' : 'Running...'}
                        </div>
                    )}

                    {/* Success: Report or Artifact */}
                    {displayStatus === 'success' && (
                        <div className="space-y-3">
                            {artifactId && (
                                <Button variant="outline" className="gap-2 rounded-full"
                                    onClick={() => router.push(`/codesets/${projectId}/artifacts/${artifactId}`)}>
                                    <FileText className="h-4 w-4" />
                                    {locale === 'zh' ? '查看产物' : 'View Artifact'}
                                </Button>
                            )}
                            {displayResult && (
                                <Card className="border-black/[0.07] bg-white shadow-sm">
                                    <CardContent className="p-5">
                                        <MarkdownView markdown={displayResult} compact />
                                    </CardContent>
                                </Card>
                            )}
                            {!displayResult && !artifactId && (
                                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                                    {locale === 'zh' ? '执行成功' : 'Completed successfully'}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Error */}
                    {displayStatus === 'failed' && displayError && (
                        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                            {displayError}
                        </div>
                    )}
                </div>
            )}
            </div>
        </div>
    )
}
