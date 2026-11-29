'use client'

/**
 * /diagram-sets/[id] —— DiagramSet 全屏详情页。
 *
 * templates → diagram-sets 融合 M4（task 202605182307）：
 * 取代旧图模板详情页的全部能力（参数化预览 + 版本时间线 + 添加到
 * Codeset + 保存存档），但承载在 diagram_sets 体系上。/diagram-sets 列表卡片点
 * "打开完整编辑器"或 navbar 旧 URL 重定向都会落到这里。
 *
 * 与旧页面差别：
 *   · API 全部走 api.diagramSets.*（versions/createVersion）和 api.workspace.bindDiagramSet
 *   · 写操作按 can_edit 隐藏；source_kind 只保留为来源 / builtin 徽标
 *
 * T7-J（task 202607192147，P14 #1—#7）：
 *   · #1 Source 草稿即时、渲染预览 350ms debounce（源码与参数共用同一语义）；
 *   · #2 添加到 Codeset 选择只进 ConfirmDialog，确认才 bind；
 *   · #3 以最新版本 template_body + 安全解析的 theme_config.params 为 dirty 基线，
 *        beforeunload + 页内离开 ConfirmDialog 双保护；
 *   · #4 恢复存档同时恢复源码与参数；
 *   · #5 保存存档改用 ui/dialog，错误留在 dialog 内；
 *   · #6 代码面消费 --code-bg/--code-fg token，textarea 带 i18n aria-label；
 *   · #7 <lg 为可键盘操作的 Source/Preview tabs，lg+ 保持并列双栏。
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, CheckCircle2, FileCode2, FolderPlus, History, Lock, RotateCcw, Save } from 'lucide-react'
import { toast } from 'sonner'
import { api, type DiagramSetVersion, type Project } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/hf/ConfirmDialog'
import { cn, formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { ENGINE_META, type GraphEngine } from '@/components/graph-renderer'
import { LibraryDiagramPreview, isNativePreview, nativePreviewLabels } from '../components/LibraryDiagramPreview'
import { ParamPanel, serializeParams } from '@/components/graph-renderer/param-panel'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { Tag } from '@/components/hf/Tag'
import { ParadigmSoulStrip } from '@/components/paradigms/ParadigmSoulStrip'

/** 预览渲染 debounce（毫秒）：Source/参数草稿即时，GraphRenderer 输入滞后一档。 */
const PREVIEW_DEBOUNCE_MS = 350

type ParamValues = Record<string, Record<string, any>>

interface DraftBaseline {
    source: string
    params: ParamValues
}

/**
 * DiagramSetVersion.theme_config 是不受信任的 object：仅当它是 record 且
 * params 也是 record 时才恢复为参数对象，其他形状安全回退 {}。
 */
function readThemeParams(themeConfig: unknown): ParamValues {
    if (!themeConfig || typeof themeConfig !== 'object' || Array.isArray(themeConfig)) return {}
    const params = (themeConfig as Record<string, unknown>).params
    if (!params || typeof params !== 'object' || Array.isArray(params)) return {}
    return params as ParamValues
}

/** key 排序的稳定序列化，供 dirty 基线比较（参数对象键序不应影响 dirty 判定）。 */
function stableStringify(value: unknown): string {
    if (value === null || typeof value !== 'object') return JSON.stringify(value)
    if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
    const entries = Object.keys(value as Record<string, unknown>)
        .sort()
        .map((key) => `${JSON.stringify(key)}:${stableStringify((value as Record<string, unknown>)[key])}`)
    return `{${entries.join(',')}}`
}

export default function DiagramSetDetailPage() {
    const { locale, t } = useI18n()
    const params = useParams()
    const router = useRouter()
    const diagramSetId = params.id as string
    const queryClient = useQueryClient()

    const [userSource, setUserSource] = useState('')
    const [paramValues, setParamValues] = useState<ParamValues>({})
    // debounced 后传入 GraphRenderer 的完整 rendered source（参数前缀 + 源码）
    const [previewSource, setPreviewSource] = useState('')
    const [saveError, setSaveError] = useState('')
    const [saveName, setSaveName] = useState('')
    const [showSaveDialog, setShowSaveDialog] = useState(false)
    const [targetCodeset, setTargetCodeset] = useState('')
    // #2：选择只记录待确认目标，ConfirmDialog 确认后才发 bind mutation。
    const [confirmCodesetId, setConfirmCodesetId] = useState<string | null>(null)
    // #3：页内离开（返回图列表）确认。
    const [showLeaveConfirm, setShowLeaveConfirm] = useState(false)
    // #7：<lg 的 Source/Preview tab，默认 Source。
    const [activeTab, setActiveTab] = useState<'source' | 'preview'>('source')
    const sourceTabRef = useRef<HTMLButtonElement>(null)
    const previewTabRef = useRef<HTMLButtonElement>(null)
    // #3：dirty 基线，初始加载完成后建立一次，存档成功后前移。
    const baselineRef = useRef<DraftBaseline | null>(null)
    const seededRef = useRef(false)

    const projectsQuery = useQuery({
        queryKey: ['projects'],
        queryFn: () => api.projects.list(),
    })
    const projects = projectsQuery.data?.projects || []

    const bindMutation = useMutation({
        mutationFn: (projectId: string) => api.workspace.bindDiagramSet(projectId, diagramSetId),
        onSuccess: () => {
            toast.success(t('diagramSets.detail.bindSuccess'))
            setTargetCodeset('')
            setConfirmCodesetId(null)
        },
        onError: (err) => {
            toast.error(err instanceof Error ? err.message : t('diagramSets.detail.bindFailed'))
            // 失败可重选：清空选择，不遗留“已添加”假象。
            setTargetCodeset('')
            setConfirmCodesetId(null)
        },
    })

    const diagramQuery = useQuery({
        queryKey: ['diagram-set', diagramSetId],
        queryFn: () => api.diagramSets.get(diagramSetId),
    })

    const versionsQuery = useQuery({
        queryKey: ['diagram-set-versions', diagramSetId],
        queryFn: () => api.diagramSets.versions(diagramSetId),
    })

    const diagram = diagramQuery.data
    const isBuiltin = diagram?.source_kind === 'builtin'
    // Studio task 202606010014：公共图库点进来的非 owner 不应看到会 403 的编辑/保存。
    // can_edit 由 GET /diagrams/:id 按「owner 且非 builtin」算好；缺省（旧响应）按
    // 非 builtin 兜底，避免 owner 自己的图被误锁。
    const canEdit = diagram?.can_edit ?? !isBuiltin

    const engine = diagram?.engine || 'mermaid'
    const engineKey = engine as GraphEngine
    const native = isNativePreview(engine)
    const meta = native ? { label: nativePreviewLabels[engine], icon: '' } : ENGINE_META[engineKey] || ENGINE_META.mermaid
    const paramPreamble = useMemo(() => native ? '' : serializeParams(engineKey, paramValues), [engineKey, native, paramValues])
    const renderedSource = paramPreamble + userSource

    // 初始加载完成后建立基线并播种草稿：源码 + 安全解析的 theme_config.params。
    // 只播种一次（seededRef），query refetch / locale 切换不会重置草稿或误报 dirty。
    useEffect(() => {
        if (seededRef.current) return
        if (!versionsQuery.data || !diagram) return
        const latest = versionsQuery.data.versions?.[0]
        const source = latest?.template_body || diagram.source || ''
        const seedParams = readThemeParams(latest?.theme_config)
        seededRef.current = true
        baselineRef.current = { source, params: seedParams }
        setUserSource(source)
        setParamValues(seedParams)
        // 初始内容立即可预览，不额外等 350ms debounce。
        setPreviewSource((native ? '' : serializeParams(engineKey, seedParams)) + source)
    }, [versionsQuery.data, diagram, engineKey, native])

    // #1：完整 rendered source（参数前缀 + 源码）350ms debounce 后再喂给 GraphRenderer；
    // 参数改动经由 paramPreamble 进入同一 debounce。替换/取消 timer，卸载后不再 set state。
    useEffect(() => {
        const timer = setTimeout(() => setPreviewSource(renderedSource), PREVIEW_DEBOUNCE_MS)
        return () => clearTimeout(timer)
    }, [renderedSource])

    const previewStale = previewSource !== renderedSource

    const baseline = baselineRef.current
    const isDirty =
        baseline !== null &&
        (userSource !== baseline.source || stableStringify(paramValues) !== stableStringify(baseline.params))

    // #3：dirty 时的浏览器级离开保护；依赖变化/卸载都会清理 listener。
    useEffect(() => {
        if (!isDirty) return
        const handler = (event: BeforeUnloadEvent) => {
            event.preventDefault()
            event.returnValue = ''
        }
        window.addEventListener('beforeunload', handler)
        return () => window.removeEventListener('beforeunload', handler)
    }, [isDirty])

    const handleParamChange = useCallback((groupId: string, key: string, value: any) => {
        setParamValues((prev) => ({
            ...prev,
            [groupId]: { ...(prev[groupId] || {}), [key]: value },
        }))
    }, [])

    const saveMutation = useMutation({
        mutationFn: () =>
            api.diagramSets.createVersion(diagramSetId, {
                title: saveName.trim() || t('diagramSets.detail.checkpointDefaultName', { date: new Date().toLocaleString(locale) }),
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
            // #3：存档成功，把刚保存的 source/params 设为新 dirty 基线。
            baselineRef.current = { source: userSource, params: paramValues }
            setSaveError('')
            setSaveName('')
            setShowSaveDialog(false)
        },
        onError: (err) => {
            // #5：错误留在 dialog 内可感知；保留名称与草稿便于修正/重试。
            setSaveError(err instanceof Error ? err.message : t('diagramSets.detail.saveFailed'))
        },
    })

    // #4：恢复存档同时恢复 template_body 与安全读取的 theme_config.params。
    const handleRestore = useCallback((version: DiagramSetVersion) => {
        setUserSource(version.template_body ?? '')
        setParamValues(readThemeParams(version.theme_config))
        toast.success(t('diagramSets.detail.restoreSuccess'))
    }, [t])

    // #3：页内“返回图列表”在 dirty 时先经 ConfirmDialog；干净时让 Link 正常导航。
    const handleBackClick = useCallback((event: React.MouseEvent<HTMLAnchorElement>) => {
        if (!isDirty) return
        event.preventDefault()
        setShowLeaveConfirm(true)
    }, [isDirty])

    // #7：tab 键盘导航（roving tabindex，方向键/Home/End，聚焦即激活）。
    const handleTabKeyDown = useCallback((event: React.KeyboardEvent<HTMLButtonElement>) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return
        event.preventDefault()
        const next =
            event.key === 'Home' ? 'source'
            : event.key === 'End' ? 'preview'
            : activeTab === 'source' ? 'preview' : 'source'
        setActiveTab(next)
        ;(next === 'source' ? sourceTabRef : previewTabRef).current?.focus()
    }, [activeTab])

    const handleSaveSubmit = useCallback(() => {
        if (saveMutation.isPending) return
        saveMutation.mutate()
    }, [saveMutation])

    const closeSaveDialog = useCallback(() => {
        if (saveMutation.isPending) return
        setShowSaveDialog(false)
        setSaveError('')
    }, [saveMutation.isPending])

    if (diagramQuery.isLoading || versionsQuery.isLoading) {
        return (
            <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
            <div className="container mx-auto px-4 py-6">
                <div className="space-y-5">
                    <div className="space-y-3 border-b border-gray-100 pb-4 dark:border-gray-800">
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
            </main>
        )
    }

    if (!diagram) {
        return (
            <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
            <div className="container mx-auto px-4 py-6">
                <EmptyState
                    icon={<FileCode2 className="h-10 w-10" />}
                    title={t('diagramSets.detail.notFound')}
                    description={t('diagramSets.detail.notFoundHint')}
                    action={
                        <Link
                            href="/diagram-sets"
                            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-medium text-neutral-700 hover:text-neutral-950"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            {t('diagramSets.detail.backToDiagrams')}
                        </Link>
                    }
                />
            </div>
            </main>
        )
    }

    const versions = versionsQuery.data?.versions || []
    const confirmProject = projects.find((p: Project) => p.id === confirmCodesetId)
    const diagramMeta =
        diagram.description ||
        `${t('diagramSets.detail.updatedAt', { date: formatDate(diagram.updated_at, locale) })}${
            diagram.latest_version_no ? ` · v${diagram.latest_version_no}` : ''
        }`

    return (
        <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
        <div className="container mx-auto px-4 py-6">
            <div className="space-y-5">
                <header className="flex flex-col gap-3 border-b border-gray-100 pb-4 dark:border-gray-800 lg:flex-row lg:flex-wrap lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 flex-wrap items-baseline gap-2">
                            <h1 className="truncate text-xl font-semibold text-gray-950 dark:text-gray-100">{diagram.name}</h1>
                            <Tag label={`${meta.icon} ${meta.label}`} variant="engine" />
                            {isBuiltin && <Tag label={t('diagramSets.detail.builtin')} variant="neutral" />}
                            {!canEdit && <Tag label={t('diagramSets.detail.readOnly')} variant="neutral" />}
                        </div>
                        <p className="mt-1 text-sm text-gray-500">{diagramMeta}</p>
                    </div>
                    <div className="flex shrink-0 items-center lg:justify-end">
                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <Link
                                href="/diagram-sets"
                                className="btn rounded-full"
                                onClick={handleBackClick}
                            >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                {t('diagramSets.detail.backToList')}
                            </Link>
                            <div className="inline-flex h-8 items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2.5 text-xs text-gray-500 dark:border-gray-700 dark:bg-gray-950">
                                <FolderPlus className="h-3.5 w-3.5 text-neutral-500" />
                                <select
                                    aria-label={t('diagramSets.detail.addToCodeset')}
                                    className="h-7 max-w-[180px] rounded-full border-0 bg-transparent px-1 text-[12px] font-medium text-gray-800 outline-none dark:text-gray-200"
                                    value={targetCodeset}
                                    onChange={(e) => {
                                        const pid = e.target.value
                                        setTargetCodeset(pid)
                                        // #2：选择只选择，绝不直接发 bind mutation。
                                        if (pid) setConfirmCodesetId(pid)
                                    }}
                                >
                                    <option value="">{t('diagramSets.detail.addToCodeset')}</option>
                                    {projects.map((p: Project) => (
                                        <option key={p.id} value={p.id}>{p.name}</option>
                                    ))}
                                </select>
                            </div>

                            <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 rounded-full px-3.5"
                                onClick={() => {
                                    setSaveError('')
                                    setShowSaveDialog(true)
                                }}
                                disabled={!canEdit}
                                title={!canEdit ? t('diagramSets.detail.saveReadonlyTitle') : ''}
                            >
                                <Save className="h-3.5 w-3.5" />
                                {t('diagramSets.detail.saveCheckpoint')}
                            </Button>
                        </div>
                    </div>
                    <div className="w-full basis-full empty:hidden">
                        <ParadigmSoulStrip assetKind="diagram" assetId={diagram.id} variant="compact" />
                    </div>
                </header>
                {isBuiltin && (
                    <div className="flex items-center gap-2 rounded-lg border border-gray-100 bg-gray-50 px-4 py-2 text-xs text-gray-600 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300">
                        <Lock className="h-3.5 w-3.5 text-neutral-500" />
                        {t('diagramSets.detail.builtinNotice')}
                    </div>
                )}

                <div className="grid gap-4 lg:grid-cols-2">
                    {/* #7：<lg 的 Source/Preview tab 栏；lg+ 隐藏，双栏并列。 */}
                    <div
                        role="tablist"
                        aria-label={t('diagramSets.detail.workspaceTabs')}
                        className="flex gap-1 rounded-full border border-gray-200 bg-gray-50 p-1 dark:border-gray-700 dark:bg-gray-900 lg:hidden"
                    >
                        <button
                            ref={sourceTabRef}
                            type="button"
                            role="tab"
                            id="diagram-set-tab-source"
                            aria-selected={activeTab === 'source'}
                            aria-controls="diagram-set-panel-source"
                            tabIndex={activeTab === 'source' ? 0 : -1}
                            onClick={() => setActiveTab('source')}
                            onKeyDown={handleTabKeyDown}
                            className={cn(
                                'flex-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                                activeTab === 'source'
                                    ? 'bg-white text-gray-950 shadow-sm dark:bg-gray-950 dark:text-gray-100'
                                    : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-300',
                            )}
                        >
                            {t('diagramSets.detail.sourceTab')}
                        </button>
                        <button
                            ref={previewTabRef}
                            type="button"
                            role="tab"
                            id="diagram-set-tab-preview"
                            aria-selected={activeTab === 'preview'}
                            aria-controls="diagram-set-panel-preview"
                            tabIndex={activeTab === 'preview' ? 0 : -1}
                            onClick={() => setActiveTab('preview')}
                            onKeyDown={handleTabKeyDown}
                            className={cn(
                                'flex-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                                activeTab === 'preview'
                                    ? 'bg-white text-gray-950 shadow-sm dark:bg-gray-950 dark:text-gray-100'
                                    : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-300',
                            )}
                        >
                            {t('diagramSets.detail.previewTab')}
                        </button>
                    </div>

                    <section
                        role="tabpanel"
                        id="diagram-set-panel-source"
                        aria-labelledby="diagram-set-tab-source"
                        className={cn(
                            'min-h-[420px] flex-col overflow-hidden rounded-lg border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-950',
                            activeTab === 'source' ? 'flex' : 'hidden',
                            'lg:flex',
                        )}
                    >
                        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-4 py-2 dark:border-gray-800 dark:bg-gray-900">
                            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">{t('diagramSets.detail.sourceTab')}</span>
                            <span className="text-[11px] text-gray-400">
                                {meta.label}{!canEdit && ` · ${t('diagramSets.detail.readOnly')}`}
                            </span>
                        </div>
                        <textarea
                            className="flex-1 resize-none bg-[var(--code-bg)] p-4 font-mono text-[13px] leading-6 text-[var(--code-fg)] outline-none placeholder:text-[var(--code-fg)] placeholder:opacity-40"
                            value={userSource}
                            onChange={(e) => setUserSource(e.target.value)}
                            placeholder={t('diagramSets.detail.sourcePlaceholder', { engine: meta.label })}
                            aria-label={t('diagramSets.detail.sourceEditorLabel', { engine: meta.label })}
                            spellCheck={false}
                            readOnly={!canEdit}
                        />
                    </section>

                    <section
                        role="tabpanel"
                        id="diagram-set-panel-preview"
                        aria-labelledby="diagram-set-tab-preview"
                        aria-busy={previewStale}
                        className={cn(
                            'min-h-[420px] flex-col overflow-hidden rounded-lg border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-950',
                            activeTab === 'preview' ? 'flex' : 'hidden',
                            'lg:flex',
                        )}
                    >
                        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-4 py-2 dark:border-gray-800 dark:bg-gray-900">
                            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">{t('diagramSets.detail.previewTab')}</span>
                            <span aria-live="polite" className="text-[11px] text-gray-400">
                                {previewStale ? t('diagramSets.detail.previewUpdating') : ''}
                            </span>
                        </div>
                        <LibraryDiagramPreview
                            engine={engine}
                            source={previewSource}
                            className="min-h-[380px] flex-1 rounded-none border-0"
                        />
                    </section>
                </div>

                {!native && <div className="overflow-hidden rounded-lg border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-950">
                    <div className="border-b border-gray-100 bg-gray-50 px-4 py-2.5 dark:border-gray-800 dark:bg-gray-900">
                        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                            {meta.icon} {t('diagramSets.detail.paramsTitle', { engine: meta.label })}
                        </span>
                    </div>
                    <div className="p-3">
                        <ParamPanel engine={engineKey} values={paramValues} onChange={handleParamChange} />
                    </div>
                </div>}


                <div className="overflow-hidden rounded-lg border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-950">
                    <div className="border-b border-gray-100 bg-gray-50 px-4 py-2.5 dark:border-gray-800 dark:bg-gray-900">
                        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                            {t('diagramSets.detail.checkpoints')}
                        </span>
                    </div>
                    <div className="p-4">
                        {versions.length === 0 ? (
                            <EmptyState
                                icon={<History className="h-8 w-8" />}
                                title={t('diagramSets.detail.noCheckpoints')}
                                description={t('diagramSets.detail.noCheckpointsHint')}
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
                                                    {version.title || t('diagramSets.detail.checkpointFallback', { version: version.version_no })}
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
                                                    onClick={() => handleRestore(version)}
                                                >
                                                    <RotateCcw className="h-3 w-3" />
                                                    {t('diagramSets.detail.restore')}
                                                </Button>
                                            )}
                                            {idx === 0 && (
                                                <Tag label={t('diagramSets.detail.current')} variant="neutral" className="shrink-0" />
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

        {/* #2：添加到 Codeset —— 确认才调用 api.workspace.bindDiagramSet；pending 由 ConfirmDialog 保护。 */}
        <ConfirmDialog
            open={confirmCodesetId !== null}
            title={t('diagramSets.detail.bindConfirmTitle')}
            description={t('diagramSets.detail.bindConfirmDescription', {
                diagram: diagram.name,
                codeset: confirmProject?.name ?? '',
            })}
            confirmLabel={t('diagramSets.detail.bindConfirm')}
            cancelLabel={t('diagramSets.detail.cancel')}
            pending={bindMutation.isPending}
            onConfirm={() => {
                if (confirmCodesetId && !bindMutation.isPending) bindMutation.mutate(confirmCodesetId)
            }}
            onCancel={() => {
                setConfirmCodesetId(null)
                setTargetCodeset('')
            }}
        />

        {/* #3：dirty 时页内离开确认；确认才离开，取消留在草稿。 */}
        <ConfirmDialog
            open={showLeaveConfirm}
            title={t('diagramSets.detail.leaveTitle')}
            description={t('diagramSets.detail.leaveDescription')}
            confirmLabel={t('diagramSets.detail.leaveConfirm')}
            cancelLabel={t('diagramSets.detail.cancel')}
            danger
            onConfirm={() => {
                setShowLeaveConfirm(false)
                router.push('/diagram-sets')
            }}
            onCancel={() => setShowLeaveConfirm(false)}
        />

        {/* #5：保存存档 dialog（ui/dialog），错误留在 dialog 内，失败保留名称与草稿。 */}
        <Dialog
            open={showSaveDialog}
            onOpenChange={(open) => {
                if (open) setShowSaveDialog(true)
                else closeSaveDialog()
            }}
        >
            <DialogContent showCloseButton={!saveMutation.isPending}>
                <DialogHeader>
                    <DialogTitle>{t('diagramSets.detail.saveDialogTitle')}</DialogTitle>
                    <DialogDescription>{t('diagramSets.detail.saveDialogDescription')}</DialogDescription>
                </DialogHeader>
                <form
                    onSubmit={(e) => {
                        e.preventDefault()
                        handleSaveSubmit()
                    }}
                    className="space-y-4"
                >
                    <div className="space-y-1.5">
                        <label htmlFor="diagram-set-save-name" className="text-xs font-medium text-gray-600 dark:text-gray-300">
                            {t('diagramSets.detail.saveNameLabel')}
                        </label>
                        <input
                            id="diagram-set-save-name"
                            type="text"
                            className="h-9 w-full rounded-md border border-gray-200 bg-white px-3 text-[13px] text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus:border-gray-400 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-100"
                            placeholder={t('diagramSets.detail.saveNameLabel')}
                            value={saveName}
                            onChange={(e) => setSaveName(e.target.value)}
                            autoFocus
                        />
                    </div>
                    {saveError && (
                        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm font-medium text-destructive">
                            {saveError}
                        </div>
                    )}
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={closeSaveDialog} disabled={saveMutation.isPending}>
                            {t('diagramSets.detail.cancel')}
                        </Button>
                        <Button type="submit" isLoading={saveMutation.isPending}>
                            {t('diagramSets.detail.saveConfirm')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
        </main>
    )
}
