'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, ChevronUp, Eye, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Template, type WorkspaceBinding } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'
import { GraphRenderer, ENGINE_META, ALL_ENGINES, type GraphEngine } from '@/components/graph-renderer'
import { ParamPanel, serializeParams } from '@/components/graph-renderer/param-panel'

export default function StudioPage() {
    const { t } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const queryClient = useQueryClient()
    const fileInputRef = useRef<HTMLInputElement>(null)

    const [selectedBinding, setSelectedBinding] = useState<WorkspaceBinding | null>(null)
    const [source, setSource] = useState('')
    const [paramValues, setParamValues] = useState<Record<string, Record<string, any>>>({})
    const [previewMode, setPreviewMode] = useState(false)
    const [showGallery, setShowGallery] = useState(false)
    const [gallerySearch, setGallerySearch] = useState('')
    const [galleryEngine, setGalleryEngine] = useState<GraphEngine | null>(null)

    // ── Data fetching ──

    const bindingsQuery = useQuery({
        queryKey: ['workspace-bindings', projectId],
        queryFn: () => api.workspace.listBindings(projectId),
    })
    const bindings = bindingsQuery.data?.bindings || []

    const templatesQuery = useQuery({
        queryKey: ['templates'],
        queryFn: () => api.templates.list({ kind: 'diagram', page: 1, page_size: 100 }),
    })
    const allDiagramTemplates = useMemo(() =>
        (templatesQuery.data?.templates || []).filter((t) => t.kind === 'diagram'),
    [templatesQuery.data])

    // Gallery templates filtered
    const galleryTemplates = useMemo(() => {
        let filtered = allDiagramTemplates
        if (galleryEngine) filtered = filtered.filter((t) => t.engine === galleryEngine)
        const lower = gallerySearch.trim().toLowerCase()
        if (lower) {
            filtered = filtered.filter((t) =>
                [t.name, t.summary || '', t.engine].join(' ').toLowerCase().includes(lower)
            )
        }
        return filtered
    }, [allDiagramTemplates, galleryEngine, gallerySearch])

    // Already bound template IDs
    const boundIds = useMemo(() => new Set(bindings.map((b) => b.template_id)), [bindings])

    // Auto-select first binding
    useEffect(() => {
        if (bindings.length > 0 && !selectedBinding) setSelectedBinding(bindings[0])
    }, [bindings, selectedBinding])

    // Load template source
    const selectedTemplateId = selectedBinding?.template_id
    const templateQuery = useQuery({
        queryKey: ['template', selectedTemplateId],
        queryFn: () => api.templates.get(selectedTemplateId!),
        enabled: !!selectedTemplateId,
    })
    const versionsQuery = useQuery({
        queryKey: ['template-versions', selectedTemplateId],
        queryFn: () => api.templates.versions(selectedTemplateId!),
        enabled: !!selectedTemplateId,
    })

    useEffect(() => {
        if (!versionsQuery.data?.versions?.length) return
        const latest = versionsQuery.data.versions[0]
        if (latest?.template_body) { setSource(latest.template_body); setParamValues({}) }
    }, [versionsQuery.data])

    const engineKey = (templateQuery.data?.engine || 'mermaid') as GraphEngine
    const meta = ENGINE_META[engineKey] || ENGINE_META.mermaid
    const renderedSource = serializeParams(engineKey, paramValues) + source

    // ── Mutations ──

    const bindMutation = useMutation({
        mutationFn: (templateId: string) => api.workspace.bindTemplate(projectId, templateId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['workspace-bindings', projectId] })
            toast.success('已添加到工作台')
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : '添加失败'),
    })

    const unbindMutation = useMutation({
        mutationFn: (bindingId: string) => api.workspace.unbindTemplate(projectId, bindingId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['workspace-bindings', projectId] })
            setSelectedBinding(null); setSource('')
            toast.success('已移除')
        },
    })

    const uploadMutation = useMutation({
        mutationFn: (file: File) => api.workspace.uploadTemplate(projectId, file),
        onSuccess: (tmpl) => {
            api.workspace.bindTemplate(projectId, tmpl.id).then(() => {
                queryClient.invalidateQueries({ queryKey: ['workspace-bindings', projectId] })
                queryClient.invalidateQueries({ queryKey: ['templates'] })
                toast.success(`已上传: ${tmpl.name} (${tmpl.engine})`)
            })
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : '上传失败'),
    })

    const saveMutation = useMutation({
        mutationFn: () => {
            if (!selectedTemplateId) throw new Error('No template')
            return api.templates.createVersion(selectedTemplateId, {
                title: `存档 ${new Date().toLocaleString('zh-CN')}`,
                system_prompt: '', instruction_prompt: '',
                content_schema: {}, template_body: renderedSource,
                theme_config: { params: paramValues }, validation_rules: {},
                is_default: true,
            })
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['template-versions', selectedTemplateId] })
            toast.success('存档已保存')
        },
    })

    const handleParamChange = useCallback((groupId: string, key: string, value: any) => {
        setParamValues((prev) => ({ ...prev, [groupId]: { ...(prev[groupId] || {}), [key]: value } }))
    }, [])

    if (bindingsQuery.isLoading) {
        return <div className="grid gap-4 lg:grid-cols-[280px_1fr]"><Skeleton className="h-[500px]" /><Skeleton className="h-[500px]" /></div>
    }

    return (
        <div className="flex gap-4" style={{ minHeight: 'calc(100vh - 200px)' }}>
            {/* ── Left sidebar ── */}
            <div className="w-[280px] shrink-0 flex flex-col rounded-xl border border-border/70 bg-card overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-border/40 bg-muted/30 px-3 py-2.5">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">工作台模板</span>
                    <div className="flex gap-1">
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setShowGallery(!showGallery)} title="从画廊添加">
                            <Plus className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => fileInputRef.current?.click()} title="上传文件">
                            <Upload className="h-3.5 w-3.5" />
                        </Button>
                        <input ref={fileInputRef} type="file" className="hidden" accept=".mmd,.dot,.gv,.d2,.puml,.plantuml" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadMutation.mutate(f); e.target.value = '' }} />
                    </div>
                </div>

                {/* Bound templates */}
                <div className="flex-1 overflow-auto">
                    {bindings.length === 0 && !showGallery ? (
                        <div className="py-8 text-center text-sm text-muted-foreground/50">
                            <p>暂无模板</p>
                            <button onClick={() => setShowGallery(true)} className="mt-2 text-[12px] text-primary hover:underline">
                                从画廊添加
                            </button>
                        </div>
                    ) : (
                        <div className="p-2 space-y-1">
                            {bindings.map((b) => {
                                const eng = (b.template?.engine || 'mermaid') as GraphEngine
                                const m = ENGINE_META[eng] || ENGINE_META.mermaid
                                const isActive = selectedBinding?.id === b.id
                                return (
                                    <div
                                        key={b.id}
                                        onClick={() => { setSelectedBinding(b); setShowGallery(false) }}
                                        className={`group flex items-center gap-2.5 rounded-lg px-3 py-2 cursor-pointer transition-colors ${isActive ? 'bg-primary/10 border border-primary/20' : 'hover:bg-muted/50 border border-transparent'}`}
                                    >
                                        <span className="text-base">{m.icon}</span>
                                        <div className="min-w-0 flex-1">
                                            <p className={`truncate text-[13px] font-medium ${isActive ? 'text-foreground' : 'text-muted-foreground'}`}>
                                                {b.template?.name || 'Unknown'}
                                            </p>
                                            <p className="text-[10px] text-muted-foreground/50">{m.label}</p>
                                        </div>
                                        <button
                                            onClick={(e) => { e.stopPropagation(); unbindMutation.mutate(b.id) }}
                                            className="hidden group-hover:flex h-5 w-5 items-center justify-center rounded text-muted-foreground/40 hover:text-destructive"
                                        >
                                            <Trash2 className="h-3 w-3" />
                                        </button>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </div>

                {/* ── Gallery panel (collapsible) ── */}
                <div className="border-t border-border/40">
                    <button
                        onClick={() => setShowGallery(!showGallery)}
                        className="flex w-full items-center justify-between px-3 py-2 hover:bg-muted/30 transition-colors"
                    >
                        <span className="text-[11px] font-semibold text-muted-foreground uppercase">模板画廊</span>
                        {showGallery ? <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />}
                    </button>

                    {showGallery && (
                        <div className="border-t border-border/30">
                            {/* Gallery search + engine filter */}
                            <div className="px-2 pt-2 pb-1 space-y-1.5">
                                <div className="relative">
                                    <Search className="absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground/50" />
                                    <input
                                        type="text"
                                        className="h-7 w-full rounded-md border border-input bg-background pl-7 pr-2 text-[11px] outline-none focus:ring-1 focus:ring-ring/40"
                                        placeholder="搜索模板…"
                                        value={gallerySearch}
                                        onChange={(e) => setGallerySearch(e.target.value)}
                                    />
                                </div>
                                <div className="flex gap-1 flex-wrap">
                                    <button
                                        onClick={() => setGalleryEngine(null)}
                                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors ${!galleryEngine ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}
                                    >All</button>
                                    {ALL_ENGINES.map((eng) => {
                                        const m = ENGINE_META[eng]
                                        return (
                                            <button
                                                key={eng}
                                                onClick={() => setGalleryEngine(galleryEngine === eng ? null : eng)}
                                                className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors ${galleryEngine === eng ? `${m.pillBg} ${m.pillText}` : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}
                                            >{m.icon} {m.label}</button>
                                        )
                                    })}
                                </div>
                            </div>

                            {/* Gallery waterfall */}
                            <div className="max-h-[320px] overflow-auto px-2 pb-2 space-y-1.5">
                                {galleryTemplates.map((tmpl) => {
                                    const eng = tmpl.engine as GraphEngine
                                    const m = ENGINE_META[eng] || ENGINE_META.mermaid
                                    const alreadyBound = boundIds.has(tmpl.id)
                                    const previewBody = tmpl.default_version?.template_body || tmpl.latest_version?.template_body || ''

                                    return (
                                        <div key={tmpl.id} className="rounded-lg border border-border/50 bg-background overflow-hidden">
                                            {/* Mini preview */}
                                            {previewBody ? (
                                                <div className="h-[60px] overflow-hidden bg-gray-50/50 pointer-events-none">
                                                    <div className="origin-top-left scale-[0.3]">
                                                        <GraphRenderer engine={eng} source={previewBody} className="h-[200px] border-0 rounded-none" />
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className={`h-[8px] bg-gradient-to-r ${m.gradient}`} />
                                            )}
                                            {/* Info + add button */}
                                            <div className="flex items-center gap-2 px-2.5 py-1.5">
                                                <span className="text-xs">{m.icon}</span>
                                                <p className="truncate text-[11px] font-medium text-foreground flex-1">{tmpl.name}</p>
                                                {alreadyBound ? (
                                                    <span className="text-[10px] text-muted-foreground/50">已添加</span>
                                                ) : (
                                                    <button
                                                        onClick={() => bindMutation.mutate(tmpl.id)}
                                                        className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary hover:bg-primary/20 transition-colors"
                                                    >
                                                        <Plus className="h-2.5 w-2.5" />添加
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    )
                                })}
                                {galleryTemplates.length === 0 && (
                                    <p className="py-4 text-center text-[11px] text-muted-foreground/50">无匹配模板</p>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* ── Right: editor ── */}
            <div className="flex-1 flex flex-col gap-4 min-w-0">
                {!selectedBinding ? (
                    <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border/60 bg-muted/10">
                        <div className="text-center">
                            <Plus className="mx-auto h-8 w-8 text-muted-foreground/30" />
                            <p className="mt-2 text-sm text-muted-foreground/60">选择左侧模板或从画廊添加</p>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Toolbar */}
                        <div className="flex items-center gap-2">
                            <Badge className={`text-white ${meta.color}`}>{meta.icon} {meta.label}</Badge>
                            <h2 className="text-base font-semibold text-foreground">{selectedBinding.template?.name}</h2>
                            <div className="ml-auto flex gap-2">
                                <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setPreviewMode(!previewMode)}>
                                    {previewMode ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                    {previewMode ? '编辑' : '预览'}
                                </Button>
                                <Button size="sm" className="gap-1.5" onClick={() => saveMutation.mutate()} isLoading={saveMutation.isPending}>
                                    保存存档
                                </Button>
                            </div>
                        </div>

                        {previewMode ? (
                            <GraphRenderer engine={engineKey} source={renderedSource} className="flex-1 min-h-[500px]" />
                        ) : (
                            <>
                                <div className="grid gap-4 lg:grid-cols-2" style={{ minHeight: 380 }}>
                                    <div className="flex flex-col rounded-xl border border-border/70 overflow-hidden">
                                        <div className="border-b border-border/40 bg-muted/30 px-3 py-2">
                                            <span className="text-xs font-semibold text-muted-foreground uppercase">Source</span>
                                        </div>
                                        <textarea
                                            className="flex-1 resize-none bg-[#1e1e2e] p-4 font-mono text-[13px] leading-6 text-[#cdd6f4] outline-none"
                                            value={source}
                                            onChange={(e) => setSource(e.target.value)}
                                            spellCheck={false}
                                        />
                                    </div>
                                    <div className="flex flex-col rounded-xl border border-border/70 overflow-hidden">
                                        <div className="border-b border-border/40 bg-muted/30 px-3 py-2">
                                            <span className="text-xs font-semibold text-muted-foreground uppercase">Preview</span>
                                        </div>
                                        <GraphRenderer engine={engineKey} source={renderedSource} className="flex-1 border-0 rounded-none min-h-[340px]" />
                                    </div>
                                </div>
                                <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
                                    <div className="border-b border-border/40 bg-muted/30 px-3 py-2">
                                        <span className="text-xs font-semibold text-muted-foreground uppercase">{meta.icon} {meta.label} 属性参数</span>
                                    </div>
                                    <div className="p-3">
                                        <ParamPanel engine={engineKey} values={paramValues} onChange={handleParamChange} />
                                    </div>
                                </div>
                            </>
                        )}
                    </>
                )}
            </div>
        </div>
    )
}
