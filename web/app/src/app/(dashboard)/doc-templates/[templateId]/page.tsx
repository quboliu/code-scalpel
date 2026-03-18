'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, CheckCircle2, FolderPlus, RotateCcw, Save, FileText } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Project } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { GraphRenderer, ENGINE_META, type GraphEngine } from '@/components/graph-renderer'
import { ParamPanel, serializeParams } from '@/components/graph-renderer/param-panel'

const DOC_ENGINE_META: Record<string, { label: string; color: string; icon: string }> = {
    markdown: { label: 'Markdown', color: 'bg-slate-500', icon: '📝' },
    mermaid: ENGINE_META.mermaid,
}

export default function TemplateDetailPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const templateId = params.templateId as string
    const queryClient = useQueryClient()

    // Source code state
    const [userSource, setUserSource] = useState('')
    const [paramValues, setParamValues] = useState<Record<string, Record<string, any>>>({})
    const [saveError, setSaveError] = useState('')
    const [saveName, setSaveName] = useState('')
    const [showSaveDialog, setShowSaveDialog] = useState(false)
    const [targetCodeset, setTargetCodeset] = useState('')

    // Fetch projects for "add to codeset"
    const projectsQuery = useQuery({
        queryKey: ['projects'],
        queryFn: () => api.projects.list(),
    })
    const projects = projectsQuery.data?.projects || []

    const bindMutation = useMutation({
        mutationFn: (projectId: string) => api.workspace.bindTemplate(projectId, templateId),
        onSuccess: () => {
            toast.success(locale === 'zh' ? '已添加到工作台' : 'Added to workspace')
            setTargetCodeset('')
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : (locale === 'zh' ? '添加失败' : 'Failed to add')),
    })

    const templateQuery = useQuery({
        queryKey: ['template', templateId],
        queryFn: () => api.templates.get(templateId),
    })

    const versionsQuery = useQuery({
        queryKey: ['template-versions', templateId],
        queryFn: () => api.templates.versions(templateId),
    })

    // Load initial source from latest version
    useEffect(() => {
        if (!versionsQuery.data?.versions?.length) return
        if (userSource) return // don't overwrite user edits
        const latest = versionsQuery.data.versions[0]
        if (latest?.template_body) setUserSource(latest.template_body)
    }, [versionsQuery.data]) // eslint-disable-line react-hooks/exhaustive-deps

    // Compute rendered source = param preamble + user source
    const engineKey = templateQuery.data?.engine || 'markdown'
    const isMermaid = engineKey === 'mermaid'
    const meta = DOC_ENGINE_META[engineKey] || DOC_ENGINE_META.markdown
    const paramPreamble = useMemo(
        () => isMermaid ? serializeParams(engineKey as GraphEngine, paramValues) : '',
        [engineKey, isMermaid, paramValues],
    )
    const renderedSource = paramPreamble + userSource

    // Handle param change
    const handleParamChange = useCallback((groupId: string, key: string, value: any) => {
        setParamValues((prev) => ({
            ...prev,
            [groupId]: { ...(prev[groupId] || {}), [key]: value },
        }))
    }, [])

    // Save checkpoint
    const saveMutation = useMutation({
        mutationFn: () =>
            api.templates.createVersion(templateId, {
                title: saveName.trim() || `${locale === 'zh' ? '存档' : 'Checkpoint'} ${new Date().toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US')}`,
                system_prompt: '',
                instruction_prompt: '',
                content_schema: {},
                template_body: renderedSource,
                theme_config: isMermaid ? { params: paramValues } : {},
                validation_rules: {},
                is_default: true,
            }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['template-versions', templateId] })
            queryClient.invalidateQueries({ queryKey: ['template', templateId] })
            queryClient.invalidateQueries({ queryKey: ['templates'] })
            setSaveError('')
            setSaveName('')
            setShowSaveDialog(false)
        },
        onError: (err) => {
            setSaveError(err instanceof Error ? err.message : (locale === 'zh' ? '保存失败' : 'Save failed'))
        },
    })

    // Restore checkpoint
    const handleRestore = useCallback((body: string) => {
        setUserSource(body)
        setParamValues({})
    }, [])

    if (templateQuery.isLoading || versionsQuery.isLoading) {
        return (
            <div className="space-y-4 p-6">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-8 w-64" />
                <div className="grid gap-4 lg:grid-cols-2">
                    <Skeleton className="h-[400px]" />
                    <Skeleton className="h-[400px]" />
                </div>
            </div>
        )
    }

    if (!templateQuery.data) {
        return (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm font-medium text-destructive">
                {t('templateDetail.notFound')}
            </div>
        )
    }

    const template = templateQuery.data
    const versions = versionsQuery.data?.versions || []

    return (
        <div className="space-y-5 p-6">
            {/* ── Header ── */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <Link
                        href="/doc-templates"
                        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                    </Link>
                    <h1 className="text-xl font-bold tracking-tight text-foreground">{template.name}</h1>
                    <Badge className={`text-white ${meta.color}`}>{meta.icon} {meta.label}</Badge>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    {/* Add to codeset */}
                    <div className="flex items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/5 px-2.5 py-1">
                        <FolderPlus className="h-3.5 w-3.5 text-primary" />
                        <select
                            className="h-7 rounded border border-primary/20 bg-background px-2 text-[12px] font-medium text-foreground outline-none focus:ring-1 focus:ring-primary/40"
                            value={targetCodeset}
                            onChange={(e) => {
                                const pid = e.target.value
                                setTargetCodeset(pid)
                                if (pid) bindMutation.mutate(pid)
                            }}
                        >
                            <option value="">{locale === 'zh' ? '添加到 Codeset…' : 'Add to Codeset…'}</option>
                            {projects.map((p: Project) => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                        </select>
                    </div>

                    {showSaveDialog ? (
                        <div className="flex items-center gap-2">
                            <input
                                type="text"
                                className="h-8 w-48 rounded-md border border-input bg-background px-2.5 text-[13px] outline-none focus:ring-1 focus:ring-ring/40"
                                placeholder={locale === 'zh' ? '存档名称（可选）' : 'Checkpoint name (optional)'}
                                value={saveName}
                                onChange={(e) => setSaveName(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && saveMutation.mutate()}
                                autoFocus
                            />
                            <Button size="sm" onClick={() => saveMutation.mutate()} isLoading={saveMutation.isPending}>
                                <Save className="mr-1 h-3.5 w-3.5" />
                                {locale === 'zh' ? '确认' : 'Save'}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setShowSaveDialog(false)}>
                                {t('common.cancel')}
                            </Button>
                        </div>
                    ) : (
                        <Button size="sm" variant="outline" onClick={() => setShowSaveDialog(true)}>
                            <Save className="mr-1.5 h-3.5 w-3.5" />
                            {locale === 'zh' ? '保存存档' : 'Save Checkpoint'}
                        </Button>
                    )}
                </div>
            </div>
            {saveError && <p className="text-sm text-destructive">{saveError}</p>}

            {/* ── Editor + Preview ── */}
            <div className="grid gap-4 lg:grid-cols-2" style={{ minHeight: 420 }}>
                {/* Left: source editor */}
                <div className="flex flex-col rounded-xl border border-border/70 bg-card overflow-hidden">
                    <div className="flex items-center justify-between border-b border-border/40 bg-muted/30 px-4 py-2">
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Source</span>
                        <span className="text-[11px] text-muted-foreground">{meta.label}</span>
                    </div>
                    <textarea
                        className="flex-1 resize-none bg-[#1e1e2e] p-4 font-mono text-[13px] leading-6 text-[#cdd6f4] outline-none placeholder:text-[#6c7086]"
                        value={userSource}
                        onChange={(e) => setUserSource(e.target.value)}
                        placeholder={`${locale === 'zh' ? '输入' : 'Enter'} ${meta.label} ${locale === 'zh' ? '源码...' : 'source code...'}`}
                        spellCheck={false}
                    />
                </div>

                {/* Right: render preview */}
                <div className="flex flex-col rounded-xl border border-border/70 bg-card overflow-hidden">
                    <div className="flex items-center border-b border-border/40 bg-muted/30 px-4 py-2">
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Preview</span>
                    </div>
                    {isMermaid ? (
                        <GraphRenderer
                            engine="mermaid"
                            source={renderedSource}
                            className="flex-1 border-0 rounded-none min-h-[380px]"
                        />
                    ) : (
                        <div className="flex-1 overflow-auto bg-white p-6 min-h-[380px]">
                            {renderedSource.trim() ? (
                                <pre className="whitespace-pre-wrap font-mono text-[13px] leading-7 text-slate-800">{renderedSource}</pre>
                            ) : (
                                <div className="flex flex-col items-center justify-center h-full text-muted-foreground/40">
                                    <FileText className="h-10 w-10 mb-2" />
                                    <span className="text-sm">No preview</span>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* ── Parameter Panel (mermaid only) ── */}
            {isMermaid && (
                <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
                    <div className="border-b border-border/40 bg-muted/30 px-4 py-2.5">
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            {meta.icon} {meta.label} {locale === 'zh' ? '属性参数' : 'Parameters'}
                        </span>
                    </div>
                    <div className="p-3">
                        <ParamPanel engine="mermaid" values={paramValues} onChange={handleParamChange} />
                    </div>
                </div>
            )}

            {/* ── Checkpoints ── */}
            <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
                <div className="border-b border-border/40 bg-muted/30 px-4 py-2.5">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        {locale === 'zh' ? '存档点' : 'Checkpoints'}
                    </span>
                </div>
                <div className="p-4">
                    {versions.length === 0 ? (
                        <p className="text-sm text-muted-foreground/60 text-center py-4">
                            {locale === 'zh' ? '暂无存档' : 'No checkpoints yet'}
                        </p>
                    ) : (
                        <div className="relative space-y-0">
                            {/* Timeline line */}
                            <div className="absolute left-[11px] top-3 bottom-3 w-px bg-border/50" />

                            {versions.map((version, idx) => (
                                <div key={version.id} className="relative flex items-start gap-3 py-2.5">
                                    {/* Dot */}
                                    <div className={`relative z-10 mt-0.5 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 ${
                                        idx === 0
                                            ? 'border-primary bg-primary'
                                            : 'border-border bg-background'
                                    }`}>
                                        {idx === 0 && <CheckCircle2 className="h-3 w-3 text-white" />}
                                    </div>

                                    {/* Content */}
                                    <div className="flex flex-1 items-center justify-between gap-3 min-w-0">
                                        <div className="min-w-0">
                                            <p className={`text-[13px] font-medium truncate ${idx === 0 ? 'text-foreground' : 'text-muted-foreground'}`}>
                                                {version.title || `${locale === 'zh' ? '存档' : 'Checkpoint'} v${version.version_no}`}
                                            </p>
                                            <p className="text-[11px] text-muted-foreground/60">
                                                v{version.version_no} · {formatDate(version.created_at, locale)}
                                            </p>
                                        </div>

                                        {idx !== 0 && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="shrink-0 text-xs gap-1 text-muted-foreground hover:text-foreground"
                                                onClick={() => handleRestore(version.template_body)}
                                            >
                                                <RotateCcw className="h-3 w-3" />
                                                {locale === 'zh' ? '恢复' : 'Restore'}
                                            </Button>
                                        )}
                                        {idx === 0 && (
                                            <Badge variant="success" className="shrink-0 text-[10px]">
                                                {locale === 'zh' ? '当前' : 'Current'}
                                            </Badge>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
