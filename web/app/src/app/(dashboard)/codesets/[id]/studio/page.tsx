'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { api, type WorkspaceBinding } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'
import { GraphRenderer, ENGINE_META, type GraphEngine } from '@/components/graph-renderer'
import { ParamPanel, serializeParams } from '@/components/graph-renderer/param-panel'

export default function StudioPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const queryClient = useQueryClient()
    const fileInputRef = useRef<HTMLInputElement>(null)

    // State
    const [selectedBinding, setSelectedBinding] = useState<WorkspaceBinding | null>(null)
    const [source, setSource] = useState('')
    const [paramValues, setParamValues] = useState<Record<string, Record<string, any>>>({})
    const [previewMode, setPreviewMode] = useState(false)

    // Fetch workspace bindings
    const bindingsQuery = useQuery({
        queryKey: ['workspace-bindings', projectId],
        queryFn: () => api.workspace.listBindings(projectId),
    })

    const bindings = bindingsQuery.data?.bindings || []

    // Auto-select first binding
    useEffect(() => {
        if (bindings.length > 0 && !selectedBinding) {
            setSelectedBinding(bindings[0])
        }
    }, [bindings, selectedBinding])

    // Load template source when binding changes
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
        if (latest?.template_body) {
            setSource(latest.template_body)
            setParamValues({})
        }
    }, [versionsQuery.data])

    const engineKey = (templateQuery.data?.engine || 'mermaid') as GraphEngine
    const meta = ENGINE_META[engineKey] || ENGINE_META.mermaid
    const paramPreamble = serializeParams(engineKey, paramValues)
    const renderedSource = paramPreamble + source

    // Unbind
    const unbindMutation = useMutation({
        mutationFn: (bindingId: string) => api.workspace.unbindTemplate(projectId, bindingId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['workspace-bindings', projectId] })
            setSelectedBinding(null)
            setSource('')
            toast.success('已移除模板')
        },
    })

    // Upload file
    const uploadMutation = useMutation({
        mutationFn: (file: File) => api.workspace.uploadTemplate(projectId, file),
        onSuccess: (tmpl) => {
            // Auto-bind
            api.workspace.bindTemplate(projectId, tmpl.id).then(() => {
                queryClient.invalidateQueries({ queryKey: ['workspace-bindings', projectId] })
                toast.success(`已上传并添加: ${tmpl.name} (${tmpl.engine})`)
            })
        },
        onError: (err) => {
            toast.error(err instanceof Error ? err.message : '上传失败')
        },
    })

    const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (file) uploadMutation.mutate(file)
        e.target.value = ''
    }, [uploadMutation])

    // Save checkpoint
    const saveMutation = useMutation({
        mutationFn: () => {
            if (!selectedTemplateId) throw new Error('No template selected')
            return api.templates.createVersion(selectedTemplateId, {
                title: `存档 ${new Date().toLocaleString('zh-CN')}`,
                system_prompt: '',
                instruction_prompt: '',
                content_schema: {},
                template_body: renderedSource,
                theme_config: { params: paramValues },
                validation_rules: {},
                is_default: true,
            })
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['template-versions', selectedTemplateId] })
            toast.success('存档已保存')
        },
    })

    const handleParamChange = useCallback((groupId: string, key: string, value: any) => {
        setParamValues((prev) => ({
            ...prev,
            [groupId]: { ...(prev[groupId] || {}), [key]: value },
        }))
    }, [])

    if (bindingsQuery.isLoading) {
        return (
            <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
                <Skeleton className="h-[500px]" />
                <Skeleton className="h-[500px]" />
            </div>
        )
    }

    return (
        <div className="flex gap-4" style={{ minHeight: 'calc(100vh - 200px)' }}>
            {/* ── Left sidebar: bound templates ── */}
            <div className="w-[260px] shrink-0 flex flex-col rounded-xl border border-border/70 bg-card overflow-hidden">
                <div className="flex items-center justify-between border-b border-border/40 bg-muted/30 px-3 py-2.5">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">工作台模板</span>
                    <div className="flex gap-1">
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => fileInputRef.current?.click()}>
                            <Upload className="h-3.5 w-3.5" />
                        </Button>
                        <input ref={fileInputRef} type="file" className="hidden" accept=".mmd,.dot,.gv,.d2,.puml,.plantuml" onChange={handleFileUpload} />
                    </div>
                </div>

                <div className="flex-1 overflow-auto p-2 space-y-1.5">
                    {bindings.length === 0 ? (
                        <div className="py-8 text-center text-sm text-muted-foreground/50">
                            <p>暂无模板</p>
                            <p className="mt-1 text-[11px]">到图形模板画廊添加</p>
                        </div>
                    ) : (
                        bindings.map((b) => {
                            const eng = (b.template?.engine || 'mermaid') as GraphEngine
                            const m = ENGINE_META[eng] || ENGINE_META.mermaid
                            const isActive = selectedBinding?.id === b.id

                            return (
                                <div
                                    key={b.id}
                                    onClick={() => setSelectedBinding(b)}
                                    className={`group relative flex items-center gap-2.5 rounded-lg px-3 py-2.5 cursor-pointer transition-colors ${
                                        isActive
                                            ? 'bg-primary/10 border border-primary/20'
                                            : 'hover:bg-muted/50 border border-transparent'
                                    }`}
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
                                        className="hidden group-hover:flex h-5 w-5 items-center justify-center rounded text-muted-foreground/40 hover:text-destructive hover:bg-destructive/10"
                                    >
                                        <Trash2 className="h-3 w-3" />
                                    </button>
                                </div>
                            )
                        })
                    )}
                </div>
            </div>

            {/* ── Right: editor area ── */}
            <div className="flex-1 flex flex-col gap-4 min-w-0">
                {!selectedBinding ? (
                    <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border/60 bg-muted/10">
                        <div className="text-center">
                            <Plus className="mx-auto h-8 w-8 text-muted-foreground/30" />
                            <p className="mt-2 text-sm text-muted-foreground/60">从图形模板画廊选择模板添加到工作台</p>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Toolbar */}
                        <div className="flex items-center gap-2">
                            <Badge className={`text-white ${meta.color}`}>{meta.icon} {meta.label}</Badge>
                            <h2 className="text-base font-semibold text-foreground">{selectedBinding.template?.name}</h2>
                            <div className="ml-auto flex gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="gap-1.5"
                                    onClick={() => setPreviewMode(!previewMode)}
                                >
                                    {previewMode ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                    {previewMode ? '编辑' : '预览'}
                                </Button>
                                <Button size="sm" className="gap-1.5" onClick={() => saveMutation.mutate()} isLoading={saveMutation.isPending}>
                                    保存存档
                                </Button>
                            </div>
                        </div>

                        {previewMode ? (
                            /* Full preview mode */
                            <GraphRenderer
                                engine={engineKey}
                                source={renderedSource}
                                className="flex-1 min-h-[500px]"
                            />
                        ) : (
                            <>
                                {/* Editor + Preview split */}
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

                                {/* Param panel */}
                                <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
                                    <div className="border-b border-border/40 bg-muted/30 px-3 py-2">
                                        <span className="text-xs font-semibold text-muted-foreground uppercase">
                                            {meta.icon} {meta.label} 属性参数
                                        </span>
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
