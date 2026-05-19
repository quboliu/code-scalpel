'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    Eye,
    FileText,
    PlayCircle,
    Sparkles,
    Zap,
    X,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, type DiagramSetDetail, type DiagramSetVersion, type DocumentItem } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useI18n } from '@/lib/i18n'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'
import {
    ArtifactListCard,
    RunListCard,
} from './_components'

const MAX_REFERENCE_DOCS = 5

export default function StudioPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const queryClient = useQueryClient()

    // ── Form state ──
    // task 202605191058: mode 是输出形态（diagram = 出图, document = 出文档）
    // 但「模板」永远是 diagram_set —— DiagramSet 的 engine 决定产物形态。
    // documents 仅作为「参考资料」附入 prompt（D3 模型）。
    const [selectedDiagramSetId, setSelectedDiagramSetId] = useState('')
    const [selectedVersionId, setSelectedVersionId] = useState('')
    const [selectedRefDocIds, setSelectedRefDocIds] = useState<string[]>([])
    const [goal, setGoal] = useState('')
    const [scopeNotes, setScopeNotes] = useState('')
    const [outputLanguage, setOutputLanguage] = useState<'zh' | 'en'>('zh')

    // ── Data fetching ──

    // diagram-sets list (replaces api.templates.list)
    const diagramSetsQuery = useQuery({
        queryKey: ['diagram-sets-all'],
        queryFn: () => api.diagramSets.list({ page: 1, page_size: 200 }),
    })
    const diagramSets: DiagramSetDetail[] = useMemo(
        () => diagramSetsQuery.data?.items || [],
        [diagramSetsQuery.data]
    )

    // documents (across all collections) — flatten doc-collections → documents
    const documentsQuery = useQuery({
        queryKey: ['documents-all'],
        queryFn: async () => {
            const { collections } = await api.docCollections.list()
            const lists = await Promise.all(
                collections.map((c) => api.docCollections.listDocuments(c.id))
            )
            return lists.flatMap((r) => r.documents)
        },
    })
    const allDocuments: DocumentItem[] = documentsQuery.data || []

    // Load versions for selected diagram-set
    const versionsQuery = useQuery({
        queryKey: ['diagram-set-versions', selectedDiagramSetId],
        queryFn: () => api.diagramSets.versions(selectedDiagramSetId),
        enabled: !!selectedDiagramSetId,
    })

    const versions: DiagramSetVersion[] = versionsQuery.data?.versions || []
    const selectedDiagramSet = useMemo(
        () => diagramSets.find((d) => d.id === selectedDiagramSetId),
        [diagramSets, selectedDiagramSetId]
    )

    // Auto-select default version when versions load
    useEffect(() => {
        if (versions.length > 0 && !selectedVersionId) {
            const defaultV = versions.find((v) => v.is_default) || versions[0]
            setSelectedVersionId(defaultV.id)
        }
    }, [versions, selectedVersionId])

    // Reset version when diagram-set changes
    useEffect(() => {
        setSelectedVersionId('')
    }, [selectedDiagramSetId])

    // Load generation runs
    const runsQuery = useQuery({
        queryKey: ['generation-runs', projectId],
        queryFn: () => api.generation.list(projectId),
        refetchInterval: 5000,
    })
    const runs = runsQuery.data?.runs || []

    // Load artifacts
    const artifactsQuery = useQuery({
        queryKey: ['artifacts', projectId],
        queryFn: () => api.artifacts.list(projectId, { page: 1, page_size: 20 }),
    })
    const artifacts = artifactsQuery.data?.artifacts || []

    // ── Diagram-set preview ──
    const selectedVersion = useMemo(
        () => versions.find((v) => v.id === selectedVersionId),
        [versions, selectedVersionId]
    )
    const previewBody = selectedVersion?.template_body || ''
    const rawEngine = selectedDiagramSet?.engine || 'mermaid'
    const isGraphEngine = ['mermaid', 'graphviz', 'd2', 'plantuml'].includes(rawEngine)
    // engineKey is only used when feeding GraphRenderer, which only accepts the
    // 4 graph engines; non-graph engines render template_body as text instead.
    const engineKey = (isGraphEngine ? rawEngine : 'mermaid') as GraphEngine

    // Output target_kind/mode is derived from the diagram_set's engine.
    // markdown engine = document output, anything else = diagram output.
    const derivedMode: 'document' | 'diagram' = rawEngine === 'markdown' ? 'document' : 'diagram'

    // ── Mutations ──

    const generateMutation = useMutation({
        mutationFn: () =>
            api.generation.create(projectId, {
                mode: derivedMode,
                target_kind: derivedMode,
                diagram_set_id: selectedDiagramSetId,
                diagram_set_version_id: selectedVersionId,
                reference_document_ids: selectedRefDocIds,
                output_language: outputLanguage,
                request_config: {
                    goal: goal.trim(),
                    scope_notes: scopeNotes.trim() || undefined,
                },
            }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['generation-runs', projectId] })
            queryClient.invalidateQueries({ queryKey: ['artifacts', projectId] })
            toast.success(t('studio.generateSuccess'))
        },
        onError: (err) => {
            toast.error(err instanceof Error ? err.message : t('studio.generateError'))
        },
    })

    const cancelMutation = useMutation({
        mutationFn: (runId: string) => api.generation.cancel(runId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['generation-runs', projectId] })
            toast.success(t('studio.cancelSuccess'))
        },
    })

    const retryMutation = useMutation({
        mutationFn: (runId: string) => api.generation.retry(runId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['generation-runs', projectId] })
            queryClient.invalidateQueries({ queryKey: ['artifacts', projectId] })
            toast.success(t('studio.retrySuccess'))
        },
    })

    const canSubmit = selectedDiagramSetId && selectedVersionId && goal.trim()

    const isLoading = diagramSetsQuery.isLoading || documentsQuery.isLoading

    // D3 ref docs handlers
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

    if (isLoading) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-8 w-48" />
                <Skeleton className="h-4 w-96" />
                <div className="grid gap-6 xl:grid-cols-2">
                    <Skeleton className="h-[400px]" />
                    <Skeleton className="h-[400px]" />
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* ── Header ── */}
            <div>
                <div className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-primary" />
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                        {t('studio.title')}
                    </h1>
                </div>
                <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
                    {t('studio.subtitle')}
                </p>
            </div>

            <Separator />

            {/* ── Top: Generation Form + Diagram-Set Preview ── */}
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
                {/* Left: Configuration form */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Zap className="h-4 w-4" />
                            {t('studio.configureTitle')}
                        </CardTitle>
                        <CardDescription>{t('studio.configureDescription')}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5">
                        {/* Diagram Set */}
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

                        {diagramSets.length === 0 && (
                            <p className="text-xs text-muted-foreground">{t('studio.noDiagramSets')}</p>
                        )}

                        {/* Version (if diagram-set selected) */}
                        {selectedDiagramSetId && versions.length > 0 && (
                            <Select
                                label={t('studio.fields.version')}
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

                        {/* D3: Reference documents multi-select */}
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

                        {/* Goal */}
                        <Textarea
                            label={t('studio.fields.goal')}
                            className="min-h-[100px]"
                            value={goal}
                            onChange={(e) => setGoal(e.target.value)}
                            placeholder={t('studio.goalPlaceholder')}
                        />

                        {/* Scope Notes */}
                        <Textarea
                            label={t('studio.fields.scopeNotes')}
                            className="min-h-[60px]"
                            value={scopeNotes}
                            onChange={(e) => setScopeNotes(e.target.value)}
                            placeholder={t('studio.scopePlaceholder')}
                        />

                        {/* Output Language */}
                        <Select
                            label={t('studio.fields.outputLanguage')}
                            value={outputLanguage}
                            onChange={(e) => setOutputLanguage(e.target.value as 'zh' | 'en')}
                        >
                            <option value="zh">中文</option>
                            <option value="en">English</option>
                        </Select>

                        {/* Submit */}
                        <Button
                            className="w-full gap-2"
                            disabled={!canSubmit}
                            isLoading={generateMutation.isPending}
                            onClick={() => generateMutation.mutate()}
                        >
                            <PlayCircle className="h-4 w-4" />
                            {t('studio.generateAction')}
                        </Button>

                        {!canSubmit && (
                            <p className="text-center text-xs text-muted-foreground">
                                {t('studio.generateDisabled')}
                            </p>
                        )}
                    </CardContent>
                </Card>

                {/* Right: Diagram-set preview */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Eye className="h-4 w-4" />
                            {t('studio.previewTitle')}
                        </CardTitle>
                        <CardDescription>{t('studio.previewDescription')}</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {!selectedDiagramSetId ? (
                            <div className="flex h-[300px] items-center justify-center rounded-lg border border-dashed border-border/60 bg-muted/10">
                                <div className="text-center">
                                    <FileText className="mx-auto h-8 w-8 text-muted-foreground/30" />
                                    <p className="mt-2 text-sm text-muted-foreground/60">
                                        {t('studio.previewSelectDiagramSet')}
                                    </p>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {/* Info badge row */}
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <Badge variant="outline">{selectedDiagramSet?.engine}</Badge>
                                    <Badge variant="secondary">{selectedDiagramSet?.source_kind}</Badge>
                                    {selectedDiagramSet?.tags?.slice(0, 3).map((tag) => (
                                        <Badge key={tag.tag} variant="secondary" className="text-[10px]">{tag.tag}</Badge>
                                    ))}
                                </div>

                                {/* Name and summary */}
                                <div>
                                    <p className="text-sm font-semibold text-foreground">{selectedDiagramSet?.name}</p>
                                    {selectedDiagramSet?.summary && (
                                        <p className="mt-0.5 text-xs text-muted-foreground">{selectedDiagramSet.summary}</p>
                                    )}
                                </div>

                                {/* Preview rendering */}
                                {previewBody ? (
                                    isGraphEngine ? (
                                        <div className="rounded-lg border border-border/50 overflow-hidden">
                                            <GraphRenderer
                                                engine={engineKey}
                                                source={previewBody}
                                                className="min-h-[260px]"
                                            />
                                        </div>
                                    ) : (
                                        <div className="max-h-[340px] overflow-auto rounded-lg border bg-slate-950 p-4">
                                            <pre className="whitespace-pre-wrap text-xs leading-relaxed text-slate-200 font-mono">
                                                {previewBody}
                                            </pre>
                                        </div>
                                    )
                                ) : (
                                    <p className="text-xs text-muted-foreground">{t('studio.previewUnavailable')}</p>
                                )}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* ── Execution info banner ── */}
            <Card className="border-primary/20 bg-primary/5">
                <CardContent className="flex items-start gap-3 p-4">
                    <Zap className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div>
                        <p className="text-sm font-medium text-foreground">{t('studio.executionPendingTitle')}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{t('studio.executionPendingDescription')}</p>
                    </div>
                </CardContent>
            </Card>

            {/* ── Bottom: Runs & Artifacts tabs ── */}
            <Tabs defaultValue="runs">
                <TabsList>
                    <TabsTrigger value="runs" className="gap-1.5">
                        <PlayCircle className="h-4 w-4" />
                        {t('studio.recentRunsTitle')}
                        {runs.length > 0 && (
                            <Badge variant="secondary" className="ml-1 text-[10px]">{runs.length}</Badge>
                        )}
                    </TabsTrigger>
                    <TabsTrigger value="artifacts" className="gap-1.5">
                        <FileText className="h-4 w-4" />
                        {t('studio.recentArtifactsTitle')}
                        {artifacts.length > 0 && (
                            <Badge variant="secondary" className="ml-1 text-[10px]">{artifacts.length}</Badge>
                        )}
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="runs">
                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.recentRunsTitle')}</CardTitle>
                            <CardDescription>{t('studio.recentRunsDeckDescription')}</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            {runsQuery.isLoading ? (
                                <div className="space-y-3">
                                    <Skeleton className="h-24" />
                                    <Skeleton className="h-24" />
                                </div>
                            ) : runs.length === 0 ? (
                                <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                                    {t('studio.noRuns')}
                                </div>
                            ) : (
                                runs.map((run) => (
                                    <RunListCard
                                        key={run.id}
                                        t={t}
                                        locale={locale}
                                        projectId={projectId}
                                        run={run}
                                        onRetry={(id) => retryMutation.mutate(id)}
                                        onCancel={(id) => cancelMutation.mutate(id)}
                                        retryPending={retryMutation.isPending}
                                        cancelPending={cancelMutation.isPending}
                                    />
                                ))
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="artifacts">
                    <Card>
                        <CardHeader>
                            <CardTitle>{t('studio.recentArtifactsTitle')}</CardTitle>
                            <CardDescription>{t('studio.recentArtifactsDescription')}</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            {artifactsQuery.isLoading ? (
                                <div className="space-y-3">
                                    <Skeleton className="h-20" />
                                    <Skeleton className="h-20" />
                                </div>
                            ) : artifacts.length === 0 ? (
                                <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                                    {t('studio.noArtifacts')}
                                </div>
                            ) : (
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {artifacts.map((artifact) => (
                                        <ArtifactListCard
                                            key={artifact.id}
                                            t={t}
                                            locale={locale}
                                            projectId={projectId}
                                            artifact={artifact}
                                        />
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    )
}
