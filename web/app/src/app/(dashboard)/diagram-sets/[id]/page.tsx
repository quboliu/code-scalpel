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
 *   · 写操作按 can_edit 隐藏；source_kind 只保留为来源 / builtin 徽标
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, CheckCircle2, FileCode2, FolderPlus, History, Lock, RotateCcw, Save } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Project } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { GraphRenderer, ENGINE_META, type GraphEngine } from '@/components/graph-renderer'
import { ParamPanel, serializeParams } from '@/components/graph-renderer/param-panel'
import { ParadigmBindingStatus } from '@/components/diagram-paradigm/ParadigmBindingStatus'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'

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
    const readOnlyLabel = locale === 'zh' ? '只读' : 'Read-only'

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
            <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
                <div className="space-y-5">
                    <div className="space-y-3 border-b border-black/[0.06] pb-4">
                        <div className="h-4 w-28 animate-pulse rounded bg-neutral-100" />
                        <div className="h-8 w-72 max-w-full animate-pulse rounded bg-neutral-100" />
                        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-neutral-100" />
                    </div>
                    <div className="grid gap-4 lg:grid-cols-2">
                        <CardSkeleton className="h-[420px]" />
                        <CardSkeleton className="h-[420px]" />
                    </div>
                    <CardSkeleton className="h-[132px]" />
                </div>
            </div>
        )
    }

    if (!diagram) {
        return (
            <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
                <EmptyState
                    icon={<FileCode2 className="h-10 w-10" />}
                    title={locale === 'zh' ? '未找到该图集' : 'Diagram set not found'}
                    description={locale === 'zh' ? '该图可能已被删除，或你没有访问权限。' : 'The diagram may have been deleted, or you may not have access.'}
                    action={
                        <Link
                            href="/diagram-sets"
                            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-medium text-neutral-700 hover:text-neutral-950"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            {locale === 'zh' ? '返回图列表' : 'Back to diagrams'}
                        </Link>
                    }
                />
            </div>
        )
    }

    const versions = versionsQuery.data?.versions || []

    return (
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
            <div className="space-y-5">
                <PageHeader
                    title={diagram.name}
                    count={
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                            <Tag label={`${meta.icon} ${meta.label}`} variant="engine" />
                            {isBuiltin && <Tag label={locale === 'zh' ? '内置' : 'Builtin'} variant="neutral" />}
                            {!canEdit && <Tag label={readOnlyLabel} variant="neutral" />}
                        </span>
                    }
                    description={
                        diagram.description ||
                        `${locale === 'zh' ? '更新于' : 'Updated'} ${formatDate(diagram.updated_at, locale)}${
                            diagram.latest_version_no ? ` · v${diagram.latest_version_no}` : ''
                        }`
                    }
                    action={
                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <Link
                                href="/diagram-sets"
                                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-medium text-neutral-600 transition-colors hover:text-neutral-950"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                {locale === 'zh' ? '图列表' : 'Diagrams'}
                            </Link>
                            <div className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-2.5 text-xs text-neutral-600">
                                <FolderPlus className="h-3.5 w-3.5 text-neutral-500" />
                                <select
                                    className="h-7 max-w-[180px] rounded-full border-0 bg-transparent px-1 text-[12px] font-medium text-neutral-800 outline-none"
                                    value={targetCodeset}
                                    onChange={(e) => {
                                        const pid = e.target.value
                                        setTargetCodeset(pid)
                                        if (pid) bindMutation.mutate(pid)
                                    }}
                                >
                                    <option value="">{locale === 'zh' ? '添加到 Codeset...' : 'Add to Codeset...'}</option>
                                    {projects.map((p: Project) => (
                                        <option key={p.id} value={p.id}>{p.name}</option>
                                    ))}
                                </select>
                            </div>

                            {showSaveDialog ? (
                                <div className="flex flex-wrap items-center justify-end gap-2">
                                    <input
                                        type="text"
                                        className="h-8 w-48 rounded-full border border-black/[0.08] bg-white px-3 text-[13px] text-neutral-900 outline-none transition-colors placeholder:text-neutral-400 focus:border-black/20 focus:ring-2 focus:ring-black/[0.05]"
                                        placeholder={locale === 'zh' ? '存档名称（可选）' : 'Checkpoint name (optional)'}
                                        value={saveName}
                                        onChange={(e) => setSaveName(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && saveMutation.mutate()}
                                        autoFocus
                                    />
                                    <Button size="sm" className="gap-1.5 rounded-full px-3.5" onClick={() => saveMutation.mutate()} isLoading={saveMutation.isPending}>
                                        <Save className="h-3.5 w-3.5" />
                                        {locale === 'zh' ? '确认' : 'Save'}
                                    </Button>
                                    <Button size="sm" variant="ghost" className="rounded-full" onClick={() => setShowSaveDialog(false)}>
                                        {locale === 'zh' ? '取消' : 'Cancel'}
                                    </Button>
                                </div>
                            ) : (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="gap-1.5 rounded-full px-3.5"
                                    onClick={() => setShowSaveDialog(true)}
                                    disabled={!canEdit}
                                    title={!canEdit ? (locale === 'zh' ? '只读：内置或非本人图集；在 Studio 创作并发布你自己的图' : 'Read-only: builtin or not yours. Create and publish your own in Studio') : ''}
                                >
                                    <Save className="h-3.5 w-3.5" />
                                    {locale === 'zh' ? '保存存档' : 'Save checkpoint'}
                                </Button>
                            )}
                        </div>
                    }
                />
                {isBuiltin && (
                    <div className="flex items-center gap-2 rounded-xl border border-black/[0.07] bg-neutral-50/80 px-4 py-2 text-xs text-neutral-600">
                        <Lock className="h-3.5 w-3.5 text-neutral-500" />
                        {locale === 'zh' ? '这是内置图集，当前以只读方式浏览。' : 'This is a built-in diagram set and is shown read-only.'}
                    </div>
                )}
                {saveError && (
                    <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive">
                        {saveError}
                    </div>
                )}

                <div className="grid gap-4 lg:grid-cols-2" style={{ minHeight: 420 }}>
                    <div className="flex flex-col overflow-hidden rounded-xl border border-black/[0.07] bg-white shadow-sm">
                        <div className="flex items-center justify-between border-b border-black/[0.06] bg-neutral-50/80 px-4 py-2">
                            <span className="text-xs font-semibold uppercase tracking-wide text-neutral-600">Source</span>
                            <span className="text-[11px] text-neutral-500">
                                {meta.label}{!canEdit && ` · ${readOnlyLabel}`}
                            </span>
                        </div>
                        <textarea
                            className="flex-1 resize-none bg-[#1e1e2e] p-4 font-mono text-[13px] leading-6 text-[#cdd6f4] outline-none placeholder:text-[#6c7086]"
                            value={userSource}
                            onChange={(e) => setUserSource(e.target.value)}
                            placeholder={locale === 'zh' ? `输入 ${meta.label} 源码...` : `Enter ${meta.label} source code...`}
                            spellCheck={false}
                            readOnly={!canEdit}
                        />
                    </div>

                    <div className="flex flex-col overflow-hidden rounded-xl border border-black/[0.07] bg-white shadow-sm">
                        <div className="flex items-center border-b border-black/[0.06] bg-neutral-50/80 px-4 py-2">
                            <span className="text-xs font-semibold uppercase tracking-wide text-neutral-600">Preview</span>
                        </div>
                        <GraphRenderer
                            engine={engineKey}
                            source={renderedSource}
                            className="min-h-[380px] flex-1 rounded-none border-0"
                        />
                    </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-black/[0.07] bg-white shadow-sm">
                    <div className="border-b border-black/[0.06] bg-neutral-50/80 px-4 py-2.5">
                        <span className="text-xs font-semibold uppercase tracking-wide text-neutral-600">
                            {meta.icon} {meta.label} {locale === 'zh' ? '属性参数' : 'Parameters'}
                        </span>
                    </div>
                    <div className="p-3">
                        <ParamPanel engine={engineKey} values={paramValues} onChange={handleParamChange} />
                    </div>
                </div>

                {canEdit && <ParadigmBindingStatus diagramSetId={diagram.id} />}

                <div className="overflow-hidden rounded-xl border border-black/[0.07] bg-white shadow-sm">
                    <div className="border-b border-black/[0.06] bg-neutral-50/80 px-4 py-2.5">
                        <span className="text-xs font-semibold uppercase tracking-wide text-neutral-600">
                            {locale === 'zh' ? '存档点' : 'Checkpoints'}
                        </span>
                    </div>
                    <div className="p-4">
                        {versions.length === 0 ? (
                            <EmptyState
                                icon={<History className="h-8 w-8" />}
                                title={locale === 'zh' ? '暂无存档' : 'No checkpoints'}
                                description={locale === 'zh' ? '保存后会在这里显示可恢复的存档点。' : 'Saved checkpoints will appear here for restore.'}
                                className="border-0 bg-neutral-50/70 py-10"
                            />
                        ) : (
                            <div className="relative space-y-0">
                                <div className="absolute bottom-3 left-[11px] top-3 w-px bg-black/[0.08]" />

                                {versions.map((version, idx) => (
                                    <div key={version.id} className="relative flex items-start gap-3 py-2.5">
                                        <div className={`relative z-10 mt-0.5 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 ${
                                            idx === 0
                                                ? 'border-primary bg-primary'
                                                : 'border-black/[0.08] bg-white'
                                        }`}>
                                            {idx === 0 && <CheckCircle2 className="h-3 w-3 text-white" />}
                                        </div>

                                        <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className={`truncate text-[13px] font-medium ${idx === 0 ? 'text-neutral-950' : 'text-neutral-600'}`}>
                                                    {version.title || `${locale === 'zh' ? '存档' : 'Checkpoint'} v${version.version_no}`}
                                                </p>
                                                <p className="text-[11px] text-neutral-400">
                                                    v{version.version_no} · {formatDate(version.created_at, locale)}
                                                </p>
                                            </div>

                                            {idx !== 0 && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="shrink-0 gap-1 rounded-full text-xs text-neutral-500 hover:text-neutral-950"
                                                    onClick={() => handleRestore(version.template_body)}
                                                >
                                                    <RotateCcw className="h-3 w-3" />
                                                    {locale === 'zh' ? '恢复' : 'Restore'}
                                                </Button>
                                            )}
                                            {idx === 0 && (
                                                <Tag label={locale === 'zh' ? '当前' : 'Current'} variant="neutral" className="shrink-0" />
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}
