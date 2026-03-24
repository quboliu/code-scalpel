'use client'

import { useEffect, useMemo, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
    ArrowLeft,
    ChevronDown,
    ChevronRight,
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
    Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, type CardDeck, type StrategyStep, type AgentStep, type Template } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'

function parseSteps(deck: CardDeck): StrategyStep[] {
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
    const [selectedTemplateId, setSelectedTemplateId] = useState('')
    const [selectedVersionId, setSelectedVersionId] = useState('')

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
        queryFn: () => api.agent.getCardDeck(deckSlug),
    })

    const isGeneration = deck?.category === 'generation'
    const steps = deck ? parseSteps(deck) : []
    const needsTemplate = isGeneration || steps.some(s => s.args_template.includes('{{template_id}}'))

    // Load templates if needed
    const docTemplatesQuery = useQuery({
        queryKey: ['templates', 'document'],
        queryFn: () => api.templates.list({ kind: 'document', page: 1, page_size: 100 }),
        enabled: needsTemplate,
    })
    const diagramTemplatesQuery = useQuery({
        queryKey: ['templates', 'diagram'],
        queryFn: () => api.templates.list({ kind: 'diagram', page: 1, page_size: 100 }),
        enabled: needsTemplate,
    })

    const templates = useMemo(() => {
        const docs = (docTemplatesQuery.data?.templates || []).filter((t: Template) => t.kind === 'document')
        const diagrams = (diagramTemplatesQuery.data?.templates || []).filter((t: Template) => t.kind === 'diagram')
        if (deckSlug === 'gen-diagram') return diagrams
        if (deckSlug === 'gen-document') return docs
        return [...docs, ...diagrams]
    }, [docTemplatesQuery.data, diagramTemplatesQuery.data, deckSlug])

    const selectedTemplate = useMemo(
        () => templates.find((t: Template) => t.id === selectedTemplateId),
        [templates, selectedTemplateId]
    )

    // Load versions for selected template
    const versionsQuery = useQuery({
        queryKey: ['template-versions', selectedTemplateId],
        queryFn: () => api.templates.versions(selectedTemplateId),
        enabled: !!selectedTemplateId,
    })
    const versions = versionsQuery.data?.versions || []

    useEffect(() => {
        if (versions.length > 0 && !selectedVersionId) {
            const defaultV = versions.find((v: { is_default: boolean }) => v.is_default) || versions[0]
            setSelectedVersionId(defaultV.id)
        }
    }, [versions, selectedVersionId])

    useEffect(() => { setSelectedVersionId('') }, [selectedTemplateId])

    // Template preview
    const selectedVersion = useMemo(
        () => versions.find((v: { id: string }) => v.id === selectedVersionId),
        [versions, selectedVersionId]
    )
    const previewBody = selectedVersion?.template_body
        || selectedTemplate?.default_version?.template_body
        || selectedTemplate?.latest_version?.template_body
        || ''
    const engineKey = (selectedTemplate?.engine || 'mermaid') as GraphEngine
    const isGraphEngine = ['mermaid', 'graphviz', 'd2', 'plantuml'].includes(engineKey)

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
            // Check for artifact
            const sess = await api.agent.getSession(sid)
            if (sess.artifact_id) setArtifactId(sess.artifact_id)
        }
    }, [projectId, queryClient])

    // ── Run mutation ──
    const runMutation = useMutation({
        mutationFn: () =>
            api.agent.runCard(projectId, {
                card_deck: deckSlug,
                goal: goal.trim(),
                source_job_id: latestSuccessJob?.id,
                output_language: outputLanguage,
                ...(selectedTemplateId ? { options: { template_id: selectedTemplateId, template_version_id: selectedVersionId } } : {}),
            }),
        onSuccess: (data) => startStream(data.session_id),
        onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed'),
    })

    const displayStatus = isStreaming ? (liveStatus || 'running') : (session?.status || null)
    const displayResult = isStreaming ? liveResult : session?.result
    const displayError = isStreaming ? liveError : session?.error_message
    const isActive = !!sessionId && (displayStatus === 'pending' || displayStatus === 'running')

    const canSubmit = goal.trim() && (!needsTemplate || (selectedTemplateId && selectedVersionId))
        && (isGeneration ? !!latestSuccessJob : true)

    if (deckLoading) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-8 w-48" />
                <div className="grid gap-6 xl:grid-cols-2">
                    <Skeleton className="h-[400px]" />
                    <Skeleton className="h-[400px]" />
                </div>
            </div>
        )
    }

    if (!deck) {
        return <div className="py-12 text-center text-muted-foreground">Card deck not found: {deckSlug}</div>
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div>
                <div className="flex items-center gap-2">
                    <button onClick={() => router.push(`/codesets/${projectId}/agent`)} className="text-muted-foreground hover:text-foreground">
                        <ArrowLeft className="h-5 w-5" />
                    </button>
                    <Sparkles className="h-5 w-5 text-primary" />
                    <h1 className="text-xl font-semibold tracking-tight text-foreground">{deck.name}</h1>
                    <Badge variant="outline">{deck.category}</Badge>
                    <Badge variant="secondary">{deck.execution_mode}</Badge>
                </div>
                <p className="mt-1 ml-12 text-sm text-muted-foreground">{deck.description}</p>
            </div>

            <Separator />

            {/* Main: Config Form + Preview */}
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
                {/* Left: Configuration */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Zap className="h-4 w-4" />
                            {locale === 'zh' ? '运行配置' : 'Run Configuration'}
                        </CardTitle>
                        <CardDescription>
                            {locale === 'zh' ? '配置参数后点击运行' : 'Configure parameters and run'}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5">
                        {/* Template selection (for generation cards) */}
                        {needsTemplate && (
                            <>
                                <Select
                                    label={locale === 'zh' ? '模板' : 'Template'}
                                    value={selectedTemplateId}
                                    onChange={(e) => setSelectedTemplateId(e.target.value)}
                                >
                                    <option value="">{locale === 'zh' ? '选择模板...' : 'Select template...'}</option>
                                    {templates.map((tmpl: Template) => (
                                        <option key={tmpl.id} value={tmpl.id}>
                                            {tmpl.name} ({tmpl.engine})
                                        </option>
                                    ))}
                                </Select>

                                {selectedTemplateId && versions.length > 0 && (
                                    <Select
                                        label={locale === 'zh' ? '模板版本' : 'Template Version'}
                                        value={selectedVersionId}
                                        onChange={(e) => setSelectedVersionId(e.target.value)}
                                    >
                                        {versions.map((v: { id: string; version_no: number; title?: string; is_default: boolean }) => (
                                            <option key={v.id} value={v.id}>
                                                v{v.version_no} {v.title ? `- ${v.title}` : ''} {v.is_default ? '(default)' : ''}
                                            </option>
                                        ))}
                                    </Select>
                                )}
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
                            className="w-full gap-2"
                            disabled={!canSubmit || isActive}
                            isLoading={runMutation.isPending}
                            onClick={() => runMutation.mutate()}
                        >
                            <PlayCircle className="h-4 w-4" />
                            {locale === 'zh' ? '运行' : 'Run'}
                        </Button>

                        {isGeneration && !latestSuccessJob && (
                            <p className="text-center text-xs text-muted-foreground">
                                {locale === 'zh' ? '需要先完成至少一次代码分析' : 'A completed analysis job is required'}
                            </p>
                        )}
                    </CardContent>
                </Card>

                {/* Right: Preview / Steps info */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Eye className="h-4 w-4" />
                            {needsTemplate
                                ? (locale === 'zh' ? '模板预览' : 'Template Preview')
                                : (locale === 'zh' ? '执行步骤预览' : 'Steps Preview')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        {needsTemplate ? (
                            /* Template preview */
                            !selectedTemplateId ? (
                                <div className="flex h-[300px] items-center justify-center rounded-lg border border-dashed border-border/60 bg-muted/10">
                                    <div className="text-center">
                                        <FileText className="mx-auto h-8 w-8 text-muted-foreground/30" />
                                        <p className="mt-2 text-sm text-muted-foreground/60">
                                            {locale === 'zh' ? '选择模板后显示预览' : 'Select a template to preview'}
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <Badge variant="outline">{selectedTemplate?.engine}</Badge>
                                        <Badge variant="secondary">{selectedTemplate?.kind}</Badge>
                                        {selectedTemplate?.tags?.slice(0, 3).map((tag: string) => (
                                            <Badge key={tag} variant="secondary" className="text-[10px]">{tag}</Badge>
                                        ))}
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-foreground">{selectedTemplate?.name}</p>
                                        {selectedTemplate?.summary && (
                                            <p className="mt-0.5 text-xs text-muted-foreground">{selectedTemplate.summary}</p>
                                        )}
                                    </div>
                                    {previewBody ? (
                                        isGraphEngine ? (
                                            <div className="rounded-lg border border-border/50 overflow-hidden">
                                                <GraphRenderer engine={engineKey} source={previewBody} className="min-h-[260px]" />
                                            </div>
                                        ) : (
                                            <div className="max-h-[340px] overflow-auto rounded-lg border bg-slate-950 p-4">
                                                <pre className="whitespace-pre-wrap text-xs leading-relaxed text-slate-200 font-mono">{previewBody}</pre>
                                            </div>
                                        )
                                    ) : (
                                        <p className="text-xs text-muted-foreground">{locale === 'zh' ? '无预览' : 'No preview available'}</p>
                                    )}
                                </div>
                            )
                        ) : (
                            /* Steps preview for analysis cards */
                            <div className="space-y-2">
                                {steps.length === 0 ? (
                                    <div className="flex h-[300px] items-center justify-center rounded-lg border border-dashed border-border/60 bg-muted/10">
                                        <div className="text-center">
                                            <Layers className="mx-auto h-8 w-8 text-muted-foreground/30" />
                                            <p className="mt-2 text-sm text-muted-foreground/60">
                                                {deck.execution_mode === 'freeform'
                                                    ? (locale === 'zh' ? '自由模式：LLM 将自主决策执行步骤' : 'Freeform: LLM decides execution steps')
                                                    : (locale === 'zh' ? '无预定义步骤' : 'No predefined steps')}
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    steps.map((step, i) => (
                                        <div key={i} className="rounded-lg border border-border/50 p-3">
                                            <div className="flex items-center gap-2 mb-1">
                                                <span className="text-xs text-muted-foreground font-mono">#{i + 1}</span>
                                                <Badge variant="outline" className="text-[10px]">{step.tool_name}</Badge>
                                            </div>
                                            <p className="text-xs text-muted-foreground">{step.description}</p>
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
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <Wrench className="h-4 w-4" />
                                    {locale === 'zh' ? '执行步骤' : 'Execution Steps'}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-1">
                                {liveSteps.map((step) => {
                                    const StepIcon = step.status === 'success' ? CircleCheck
                                        : step.status === 'failed' ? CircleX
                                        : step.status === 'running' ? Loader2
                                        : CircleDot
                                    return (
                                        <div key={step.step_number} className="flex items-center gap-2 rounded-lg border border-border/50 px-3 py-2">
                                            <StepIcon className={cn('h-3.5 w-3.5 shrink-0',
                                                step.status === 'success' && 'text-green-600',
                                                step.status === 'failed' && 'text-destructive',
                                                step.status === 'running' && 'text-blue-600 animate-spin',
                                            )} />
                                            <span className="font-mono text-xs text-muted-foreground">#{step.step_number}</span>
                                            <span className="text-xs font-medium text-foreground">{step.tool_name || 'reasoning'}</span>
                                            {(step.duration_ms ?? 0) > 0 && (
                                                <span className="ml-auto text-xs text-muted-foreground">{step.duration_ms}ms</span>
                                            )}
                                        </div>
                                    )
                                })}
                            </CardContent>
                        </Card>
                    )}

                    {/* Running indicator */}
                    {isActive && (
                        <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            {locale === 'zh' ? '执行中...' : 'Running...'}
                        </div>
                    )}

                    {/* Success: Report or Artifact */}
                    {displayStatus === 'success' && (
                        <div className="space-y-3">
                            {artifactId && (
                                <Button variant="outline" className="gap-2"
                                    onClick={() => router.push(`/codesets/${projectId}/studio/artifacts/${artifactId}`)}>
                                    <FileText className="h-4 w-4" />
                                    {locale === 'zh' ? '查看产物' : 'View Artifact'}
                                </Button>
                            )}
                            {displayResult && (
                                <Card>
                                    <CardContent className="p-5">
                                        <div className="prose prose-sm max-w-none text-foreground prose-headings:text-foreground prose-strong:text-foreground prose-code:text-foreground prose-code:bg-muted/50 prose-code:rounded prose-code:px-1 prose-pre:bg-muted/50 prose-pre:text-foreground">
                                            <ReactMarkdown remarkPlugins={[remarkGfm]}>{displayResult}</ReactMarkdown>
                                        </div>
                                    </CardContent>
                                </Card>
                            )}
                            {!displayResult && !artifactId && (
                                <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                                    {locale === 'zh' ? '执行成功' : 'Completed successfully'}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Error */}
                    {displayStatus === 'failed' && displayError && (
                        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                            {displayError}
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}
