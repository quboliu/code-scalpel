'use client'

/**
 * /diagram-sets/[id] —— DiagramSet 全屏详情页。
 *
 * templates → diagram-sets 融合 M4（task 202605182307）：
 * 取代旧 /graph-templates/[templateId] 的全部能力（参数化预览 + 版本时间线 + 添加到
 * Codeset + 保存存档），但承载在 diagram_sets 体系上。/diagram-sets 列表卡片点
 * "打开完整编辑器"或 navbar 旧 URL 重定向都会落到这里。
 *
 * 与旧页面差别：
 *   · API 全部走 api.diagramSets.*（versions/createVersion）和 api.workspace.bindDiagramSet
 *   · builtin 行（source_kind=='builtin'）禁用"保存存档"和源码编辑，提示用户先「复制为我的」
 *     （复制流程在抽屉的"在 Draw 中打开"里走，此页不做）
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, CheckCircle2, FolderPlus, Lock, RotateCcw, Save } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Project } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { GraphRenderer, ENGINE_META, type GraphEngine } from '@/components/graph-renderer'
import { ParamPanel, serializeParams } from '@/components/graph-renderer/param-panel'
import { ParadigmBindingStatus } from '@/components/diagram-paradigm/ParadigmBindingStatus'

export default function DiagramSetDetailPage() {
    const { locale } = useI18n()
    const params = useParams()
    const diagramSetId = params.id as string
    const queryClient = useQueryClient()

    const [userSource, setUserSource] = useState('')
    const [paramValues, setParamValues] = useState<Record<string, Record<string, any>>>({})
    const [saveError, setSaveError] = useState('')
    const [saveName, setSaveName] = useState('')
    const [showSaveDialog, setShowSaveDialog] = useState(false)
    const [targetCodeset, setTargetCodeset] = useState('')

    const projectsQuery = useQuery({
        queryKey: ['projects'],
        queryFn: () => api.projects.list(),
    })
    const projects = projectsQuery.data?.projects || []

    const bindMutation = useMutation({
        mutationFn: (projectId: string) => api.workspace.bindDiagramSet(projectId, diagramSetId),
        onSuccess: () => {
            toast.success(locale === 'zh' ? '已添加到工作台' : 'Added to workspace')
            setTargetCodeset('')
        },
        onError: (err) =>
            toast.error(err instanceof Error ? err.message : (locale === 'zh' ? '添加失败' : 'Bind failed')),
    })

    const diagramQuery = useQuery({
        queryKey: ['diagram-set', diagramSetId],
        queryFn: () => api.diagramSets.get(diagramSetId),
    })

    const versionsQuery = useQuery({
        queryKey: ['diagram-set-versions', diagramSetId],
        queryFn: () => api.diagramSets.versions(diagramSetId),
    })

    useEffect(() => {
        if (!versionsQuery.data?.versions?.length) return
        if (userSource) return
        const latest = versionsQuery.data.versions[0]
        if (latest?.template_body) setUserSource(latest.template_body)
    }, [versionsQuery.data]) // eslint-disable-line react-hooks/exhaustive-deps

    const diagram = diagramQuery.data
    const isBuiltin = diagram?.source_kind === 'builtin'
    // Studio task 202606010014：公共图库点进来的非 owner 不应看到会 403 的编辑/保存。
    // can_edit 由 GET /diagrams/:id 按「owner 且非 builtin」算好；缺省（旧响应）按
    // 非 builtin 兜底，避免 owner 自己的图被误锁。
    const canEdit = diagram?.can_edit ?? !isBuiltin

    const engineKey = (diagram?.engine || 'mermaid') as GraphEngine
    const meta = ENGINE_META[engineKey] || ENGINE_META.mermaid
    const paramPreamble = useMemo(() => serializeParams(engineKey, paramValues), [engineKey, paramValues])
    const renderedSource = paramPreamble + userSource

    const handleParamChange = useCallback((groupId: string, key: string, value: any) => {
        setParamValues((prev) => ({
            ...prev,
            [groupId]: { ...(prev[groupId] || {}), [key]: value },
        }))
    }, [])

    const saveMutation = useMutation({
        mutationFn: () =>
            api.diagramSets.createVersion(diagramSetId, {
                title: saveName.trim() || `${locale === 'zh' ? '存档' : 'Checkpoint'} ${new Date().toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US')}`,
                system_prompt: '',
                instruction_prompt: '',
                content_schema: {},
                template_body: renderedSource,
                theme_config: { params: paramValues },
                validation_rules: {},
                is_default: true,
            }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['diagram-set-versions', diagramSetId] })
            queryClient.invalidateQueries({ queryKey: ['diagram-set', diagramSetId] })
            setSaveError('')
            setSaveName('')
            setShowSaveDialog(false)
        },
        onError: (err) => {
            setSaveError(err instanceof Error ? err.message : (locale === 'zh' ? '保存失败' : 'Save failed'))
        },
    })

    const handleRestore = useCallback((body: string) => {
        setUserSource(body)
        setParamValues({})
    }, [])

    if (diagramQuery.isLoading || versionsQuery.isLoading) {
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

    if (!diagram) {
        return (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm font-medium text-destructive">
                {locale === 'zh' ? '未找到该图集' : 'Diagram set not found'}
            </div>
        )
    }

    const versions = versionsQuery.data?.versions || []

    return (
        <div className="space-y-5 p-6">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <Link
                        href="/diagram-sets"
                        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                    </Link>
                    <h1 className="text-xl font-bold tracking-tight text-foreground">{diagram.name}</h1>
                    <Badge className={`text-white ${meta.color}`}>{meta.icon} {meta.label}</Badge>
                    {isBuiltin && (
                        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            <Lock className="mr-1 h-3 w-3" /> {locale === 'zh' ? '内置' : 'Builtin'}
                        </Badge>
                    )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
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
                                {locale === 'zh' ? '取消' : 'Cancel'}
                            </Button>
                        </div>
                    ) : (
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setShowSaveDialog(true)}
                            disabled={!canEdit}
                            title={!canEdit ? (locale === 'zh' ? '只读：内置或非本人图集；在 Studio 创作并发布你自己的图' : 'Read-only: builtin or not yours. Create and publish your own in Studio') : ''}
                        >
                            <Save className="mr-1.5 h-3.5 w-3.5" />
                            {locale === 'zh' ? '保存存档' : 'Save checkpoint'}
                        </Button>
                    )}
                </div>
            </div>
            {saveError && <p className="text-sm text-destructive">{saveError}</p>}

            <div className="grid gap-4 lg:grid-cols-2" style={{ minHeight: 420 }}>
                <div className="flex flex-col rounded-xl border border-border/70 bg-card overflow-hidden">
                    <div className="flex items-center justify-between border-b border-border/40 bg-muted/30 px-4 py-2">
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Source</span>
                        <span className="text-[11px] text-muted-foreground">{meta.label}{!canEdit && ' · readonly'}</span>
                    </div>
                    <textarea
                        className="flex-1 resize-none bg-[#1e1e2e] p-4 font-mono text-[13px] leading-6 text-[#cdd6f4] outline-none placeholder:text-[#6c7086]"
                        value={userSource}
                        onChange={(e) => setUserSource(e.target.value)}
                        placeholder={`Enter ${meta.label} source code...`}
                        spellCheck={false}
                        readOnly={!canEdit}
                    />
                </div>

                <div className="flex flex-col rounded-xl border border-border/70 bg-card overflow-hidden">
                    <div className="flex items-center border-b border-border/40 bg-muted/30 px-4 py-2">
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Preview</span>
                    </div>
                    <GraphRenderer
                        engine={engineKey}
                        source={renderedSource}
                        className="flex-1 border-0 rounded-none min-h-[380px]"
                    />
                </div>
            </div>

            <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
                <div className="border-b border-border/40 bg-muted/30 px-4 py-2.5">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        {meta.icon} {meta.label} {locale === 'zh' ? '属性参数' : 'Parameters'}
                    </span>
                </div>
                <div className="p-3">
                    <ParamPanel engine={engineKey} values={paramValues} onChange={handleParamChange} />
                </div>
            </div>

            {canEdit && <ParadigmBindingStatus diagramSetId={diagram.id} />}

            <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
                <div className="border-b border-border/40 bg-muted/30 px-4 py-2.5">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        {locale === 'zh' ? '存档点' : 'Checkpoints'}
                    </span>
                </div>
                <div className="p-4">
                    {versions.length === 0 ? (
                        <p className="text-sm text-muted-foreground/60 text-center py-4">
                            {locale === 'zh' ? '暂无存档' : 'No checkpoints'}
                        </p>
                    ) : (
                        <div className="relative space-y-0">
                            <div className="absolute left-[11px] top-3 bottom-3 w-px bg-border/50" />

                            {versions.map((version, idx) => (
                                <div key={version.id} className="relative flex items-start gap-3 py-2.5">
                                    <div className={`relative z-10 mt-0.5 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 ${
                                        idx === 0
                                            ? 'border-primary bg-primary'
                                            : 'border-border bg-background'
                                    }`}>
                                        {idx === 0 && <CheckCircle2 className="h-3 w-3 text-white" />}
                                    </div>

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
