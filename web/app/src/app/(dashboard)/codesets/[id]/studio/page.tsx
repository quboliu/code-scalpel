'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    Eye,
    FileText,
    Loader2,
    PlayCircle,
    Sparkles,
    Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, type Template, type TemplateVersion } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useI18n } from '@/lib/i18n'
import { GraphRenderer, ENGINE_META, type GraphEngine } from '@/components/graph-renderer'
import {
    ArtifactListCard,
    RunListCard,
    canCancelRun,
    canRetryRun,
    getGenerationStatusIcon,
    getTranslatedRunStatus,
} from './_components'

export default function StudioPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const queryClient = useQueryClient()

    // ── Form state ──
    const [mode, setMode] = useState<'document' | 'diagram'>('document')
    const [selectedTemplateId, setSelectedTemplateId] = useState('')
    const [selectedVersionId, setSelectedVersionId] = useState('')
    const [goal, setGoal] = useState('')
    const [scopeNotes, setScopeNotes] = useState('')
    const [outputLanguage, setOutputLanguage] = useState<'zh' | 'en'>('zh')

    // ── Data fetching ──

    // Load all templates (both document and diagram)
    const docTemplatesQuery = useQuery({
        queryKey: ['templates', 'document'],
        queryFn: () => api.templates.list({ kind: 'document', page: 1, page_size: 100 }),
    })
    const diagramTemplatesQuery = useQuery({
        queryKey: ['templates', 'diagram'],
        queryFn: () => api.templates.list({ kind: 'diagram', page: 1, page_size: 100 }),
    })

    const templates = useMemo(() => {
        const docs = (docTemplatesQuery.data?.templates || []).filter((t) => t.kind === 'document')
        const diagrams = (diagramTemplatesQuery.data?.templates || []).filter((t) => t.kind === 'diagram')
        return mode === 'document' ? docs : diagrams
    }, [docTemplatesQuery.data, diagramTemplatesQuery.data, mode])

    // Load versions for selected template
    const versionsQuery = useQuery({
        queryKey: ['template-versions', selectedTemplateId],
        queryFn: () => api.templates.versions(selectedTemplateId),
        enabled: !!selectedTemplateId,
    })

    const versions = versionsQuery.data?.versions || []
    const selectedTemplate = useMemo(
        () => templates.find((t) => t.id === selectedTemplateId),
        [templates, selectedTemplateId]
    )

    // Auto-select default version when versions load
    useEffect(() => {
        if (versions.length > 0 && !selectedVersionId) {
            const defaultV = versions.find((v) => v.is_default) || versions[0]
            setSelectedVersionId(defaultV.id)
        }
    }, [versions, selectedVersionId])

    // Reset version when template changes
    useEffect(() => {
        setSelectedVersionId('')
    }, [selectedTemplateId])

    // Reset template when mode changes
    useEffect(() => {
        setSelectedTemplateId('')
        setSelectedVersionId('')
    }, [mode])

    // Load generation runs
    const runsQuery = useQuery({
        queryKey: ['generation-runs', projectId],
        queryFn: () => api.generation.list(projectId),
        refetchInterval: 5000, // poll every 5s for status updates
    })
    const runs = runsQuery.data?.runs || []

    // Load artifacts
    const artifactsQuery = useQuery({
        queryKey: ['artifacts', projectId],
        queryFn: () => api.artifacts.list(projectId, { page: 1, page_size: 20 }),
    })
    const artifacts = artifactsQuery.data?.artifacts || []

    // ── Template preview ──
    const selectedVersion = useMemo(
        () => versions.find((v) => v.id === selectedVersionId),
        [versions, selectedVersionId]
    )
    const previewBody = selectedVersion?.template_body
        || selectedTemplate?.default_version?.template_body
        || selectedTemplate?.latest_version?.template_body
        || ''
    const engineKey = (selectedTemplate?.engine || 'mermaid') as GraphEngine
    const isGraphEngine = ['mermaid', 'graphviz', 'd2', 'plantuml'].includes(engineKey)

    // ── Mutations ──

    const generateMutation = useMutation({
        mutationFn: () =>
            api.generation.create(projectId, {
                mode,
                target_kind: mode === 'document' ? 'document' : 'diagram',
                template_id: selectedTemplateId,
                template_version_id: selectedVersionId,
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

    const canSubmit = selectedTemplateId && selectedVersionId && goal.trim()

    const isLoading = docTemplatesQuery.isLoading || diagramTemplatesQuery.isLoading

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

            {/* ── Top: Generation Form + Template Preview ── */}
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
                        {/* Mode */}
                        <Select
                            label={t('studio.fields.mode')}
                            value={mode}
                            onChange={(e) => setMode(e.target.value as 'document' | 'diagram')}
                        >
                            <option value="document">📝 {t('studio.modeDocument')}</option>
                            <option value="diagram">📊 {t('studio.modeDiagram')}</option>
                        </Select>

                        {/* Template */}
                        <Select
                            label={t('studio.fields.template')}
                            value={selectedTemplateId}
                            onChange={(e) => setSelectedTemplateId(e.target.value)}
                        >
                            <option value="">{t('studio.templateSelectPlaceholder')}</option>
                            {templates.map((tmpl) => (
                                <option key={tmpl.id} value={tmpl.id}>
                                    {tmpl.name} ({tmpl.engine})
                                </option>
                            ))}
                        </Select>

                        {templates.length === 0 && (
                            <p className="text-xs text-muted-foreground">{t('studio.noTemplates')}</p>
                        )}

                        {/* Version (if template selected) */}
                        {selectedTemplateId && versions.length > 0 && (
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

                        {/* Goal (prompt) */}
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

                {/* Right: Template preview */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Eye className="h-4 w-4" />
                            {t('studio.previewTitle')}
                        </CardTitle>
                        <CardDescription>{t('studio.previewDescription')}</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {!selectedTemplateId ? (
                            <div className="flex h-[300px] items-center justify-center rounded-lg border border-dashed border-border/60 bg-muted/10">
                                <div className="text-center">
                                    <FileText className="mx-auto h-8 w-8 text-muted-foreground/30" />
                                    <p className="mt-2 text-sm text-muted-foreground/60">
                                        {t('studio.previewSelectTemplate')}
                                    </p>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {/* Template info badge row */}
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <Badge variant="outline">{selectedTemplate?.engine}</Badge>
                                    <Badge variant="secondary">{selectedTemplate?.kind}</Badge>
                                    {selectedTemplate?.tags?.slice(0, 3).map((tag) => (
                                        <Badge key={tag} variant="secondary" className="text-[10px]">{tag}</Badge>
                                    ))}
                                </div>

                                {/* Template name and summary */}
                                <div>
                                    <p className="text-sm font-semibold text-foreground">{selectedTemplate?.name}</p>
                                    {selectedTemplate?.summary && (
                                        <p className="mt-0.5 text-xs text-muted-foreground">{selectedTemplate.summary}</p>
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
