'use client'

/**
 * DiagramParadigmWorkspace — 图范式画廊 + 蒸馏工作台
 *
 * 镜像 /components/doc-collection/ParadigmWorkspace.tsx（写作范式）。
 * 关键差异：
 *  - engine-bound：每个图范式绑定一个固定引擎（ADR 0014 §一）
 *  - 蒸馏源图选择器（SourceDiagramPickerDialog）仅列同引擎 DiagramSet（scope=mine）
 *  - 前端也挡跨引擎选源（与后端 400 一致，UI 友好提示）
 * task: 202606012100-phase-c-aggregation（Slice 2b 前端）
 * TODO(diagram-paradigm S3): 绑定（DiagramSet↔图范式）+ Draw agent 消费 + @图范式
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    ArrowLeft,
    Check,
    ChevronDown,
    GitFork,
    Lock,
    Loader2,
    Plus,
    Save,
    Search,
    Send,
    Sparkles,
    UploadCloud,
    X,
    Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import {
    api,
    type DiagramParadigmListItem,
    type DiagramParadigmVersion,
} from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { SourceDiagramPickerDialog } from './SourceDiagramPickerDialog'
import { useAuthStore } from '@/stores/useAuthStore'

/* ─── Engine 徽标 ──────────────────────────────────────────────────────────── */

const ENGINE_COLORS: Record<string, { bg: string; text: string }> = {
    mermaid: { bg: '#e8f5e9', text: '#2e7d32' },
    plantuml: { bg: '#e3f2fd', text: '#1565c0' },
    graphviz: { bg: '#fce4ec', text: '#b71c1c' },
    d2: { bg: '#ede7f6', text: '#4527a0' },
    excalidraw: { bg: '#fff8e1', text: '#f57f17' },
    drawio: { bg: '#e0f7fa', text: '#006064' },
}

function EngineBadge({ engine }: { engine: string }) {
    const c = ENGINE_COLORS[engine] ?? { bg: '#f3f4f6', text: '#374151' }
    return (
        <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
            style={{ backgroundColor: c.bg, color: c.text }}
        >
            <Zap className="h-3 w-3" />
            {engine}
        </span>
    )
}

/* ─── 工作区状态 ─────────────────────────────────────────────────────────── */

type WorkspaceState =
    | { view: 'gallery' }
    | { view: 'workbench'; paradigmId: string | null }

export function DiagramParadigmWorkspace({
    onWorkbenchActiveChange,
}: {
    onWorkbenchActiveChange?: (active: boolean) => void
} = {}) {
    const queryClient = useQueryClient()
    const [workspace, setWorkspace] = useState<WorkspaceState>({ view: 'gallery' })
    const [forkingId, setForkingId] = useState<string | null>(null)

    useEffect(() => {
        onWorkbenchActiveChange?.(workspace.view === 'workbench')
    }, [workspace.view, onWorkbenchActiveChange])

    // fork 图范式（ADR 0014 §一 §3，Slice 4）
    const handleFork = async (paradigm: DiagramParadigmListItem) => {
        if (forkingId) return
        setForkingId(paradigm.id)
        try {
            await api.diagramParadigms.fork(paradigm.id)
            toast.success(`已 fork「${paradigm.name}」到我的图范式`)
            queryClient.invalidateQueries({ queryKey: ['diagram-paradigms'] })
        } catch (err: unknown) {
            if (err && typeof err === 'object' && 'status' in err && (err as { status: number }).status === 409) {
                toast.info(err instanceof Error && err.message ? err.message : '你已经 fork 过这个图范式了')
            } else {
                toast.error(err instanceof Error && err.message ? err.message : 'fork 失败，请稍后再试')
            }
        } finally {
            setForkingId(null)
        }
    }

    if (workspace.view === 'workbench') {
        return (
            <DiagramParadigmWorkbench
                key={workspace.paradigmId ?? 'new'}
                paradigmId={workspace.paradigmId}
                onBack={() => setWorkspace({ view: 'gallery' })}
                onOpenWorkbench={(paradigmId) => setWorkspace({ view: 'workbench', paradigmId })}
            />
        )
    }

    return (
        <DiagramParadigmGallery
            onCreate={() => setWorkspace({ view: 'workbench', paradigmId: null })}
            onOpen={(paradigmId) => setWorkspace({ view: 'workbench', paradigmId })}
            onFork={handleFork}
            forkingId={forkingId}
        />
    )
}

/* ─── Gallery ────────────────────────────────────────────────────────────── */

const ENGINE_OPTIONS = ['', 'mermaid', 'plantuml', 'graphviz', 'd2', 'excalidraw', 'drawio'] as const

function DiagramParadigmGallery({
    onCreate,
    onOpen,
    onFork,
    forkingId,
}: {
    onCreate: () => void
    onOpen: (paradigmId: string) => void
    onFork: (paradigm: DiagramParadigmListItem) => void
    forkingId: string | null
}) {
    const queryClient = useQueryClient()
    const currentUserId = useAuthStore((s) => s.user?.id)
    const [search, setSearch] = useState('')
    const [engineFilter, setEngineFilter] = useState('')
    const [publishingId, setPublishingId] = useState<string | null>(null)

    const paradigmsQuery = useQuery({
        queryKey: ['diagram-paradigms'],
        queryFn: () => api.diagramParadigms.list(),
    })

    const paradigms = useMemo(() => paradigmsQuery.data?.paradigms ?? [], [paradigmsQuery.data?.paradigms])
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        return paradigms.filter((p) => {
            const matchEngine = !engineFilter || p.engine === engineFilter
            const matchSearch =
                !q ||
                p.name.toLowerCase().includes(q) ||
                p.slug.toLowerCase().includes(q) ||
                (p.description ?? '').toLowerCase().includes(q)
            return matchEngine && matchSearch
        })
    }, [paradigms, search, engineFilter])

    const togglePublish = async (paradigm: DiagramParadigmListItem) => {
        if (publishingId) return
        const isPublished = isDiagramParadigmPublished(paradigm)
        setPublishingId(paradigm.id)
        try {
            if (isPublished) {
                await api.diagramParadigms.unpublish(paradigm.id)
                toast.success(`已撤回「${paradigm.name}」`)
            } else {
                await api.diagramParadigms.publish(paradigm.id)
                toast.success(`已发布「${paradigm.name}」`)
            }
            queryClient.invalidateQueries({ queryKey: ['diagram-paradigms'] })
            queryClient.invalidateQueries({ queryKey: ['diagram-paradigm', paradigm.id] })
        } catch (err) {
            toast.error(err instanceof Error ? err.message : '发布状态更新失败')
        } finally {
            setPublishingId(null)
        }
    }

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[180px] max-w-md flex-1">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="搜索图范式名称、slug 或描述"
                        className="h-9 rounded-full bg-muted/40 pl-9"
                    />
                </div>
                <select
                    value={engineFilter}
                    onChange={(e) => setEngineFilter(e.target.value)}
                    className="h-9 rounded-md border border-border bg-background px-2 text-sm focus:border-primary focus:outline-none"
                >
                    <option value="">全部引擎</option>
                    {ENGINE_OPTIONS.filter(Boolean).map((e) => (
                        <option key={e} value={e}>{e}</option>
                    ))}
                </select>
                <Badge variant="outline" className="shrink-0">{paradigms.length} 份图范式</Badge>
                <Button type="button" size="sm" onClick={onCreate} className="shrink-0 gap-1.5">
                    <Plus className="h-3.5 w-3.5" />
                    新建图范式
                </Button>
            </div>

            {paradigmsQuery.isLoading ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {[0, 1, 2, 3].map((i) => (
                        <Skeleton key={i} className="h-[200px] rounded-xl" />
                    ))}
                </div>
            ) : filtered.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-12 text-center">
                    <GitFork className="mx-auto h-10 w-10 text-muted-foreground/40" />
                    <p className="mt-3 text-sm text-muted-foreground">
                        {search.trim() || engineFilter
                            ? `没有匹配的图范式`
                            : '还没有图范式'}
                    </p>
                    <Button type="button" size="sm" onClick={onCreate} className="mt-4 gap-1.5">
                        <Plus className="h-3.5 w-3.5" />
                        新建图范式
                    </Button>
                </div>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {filtered.map((p) => (
                        <DiagramParadigmCard
                            key={p.id}
                            paradigm={p}
                            onOpen={() => onOpen(p.id)}
                            onFork={p.visibility === 'public' ? () => onFork(p) : undefined}
                            isForking={forkingId === p.id}
                            canPublish={Boolean(currentUserId && p.owner_id === currentUserId)}
                            isPublishing={publishingId === p.id}
                            onTogglePublish={() => togglePublish(p)}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}

function DiagramParadigmCard({
    paradigm,
    onOpen,
    onFork,
    isForking,
    canPublish,
    isPublishing,
    onTogglePublish,
}: {
    paradigm: DiagramParadigmListItem
    onOpen: () => void
    onFork?: () => void
    isForking?: boolean
    canPublish: boolean
    isPublishing: boolean
    onTogglePublish: () => void
}) {
    const summary =
        firstMarkdownParagraph(paradigm.default_version?.body_markdown) ||
        paradigm.description ||
        paradigm.slug
    const published = isDiagramParadigmPublished(paradigm)
    const hasUnpublishedChanges = hasDiagramParadigmUnpublishedChanges(paradigm)

    return (
        <article
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onOpen()
                }
            }}
            className="group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:-translate-y-1 hover:border-border/90 hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)] focus-visible:ring-2 focus-visible:ring-ring/40"
        >
            <div
                onClick={onOpen}
                className="flex h-full min-h-[168px] flex-col text-left outline-none"
            >
                {/* 去封面色条，图标内联（左上中性图标块 + 标题列同排） */}
                <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border/50 bg-muted/40 text-muted-foreground">
                            <GitFork className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                            {/* pr-14 给 hover 态右上 Fork 按钮让位，避免压住 Badge */}
                            <div className="flex items-start justify-between gap-2 pr-14">
                                <h3 className="line-clamp-2 pt-0.5 text-[15px] font-semibold leading-snug text-foreground">
                                    {paradigm.name}
                                </h3>
                                <Badge variant={published ? 'secondary' : 'outline'} className="shrink-0">
                                    {published ? '已发布' : '草稿'}
                                </Badge>
                            </div>
                            <div className="mt-1.5">
                                <EngineBadge engine={paradigm.engine} />
                            </div>
                        </div>
                    </div>
                    <p className="mt-3 line-clamp-2 text-[12px] leading-relaxed text-muted-foreground">
                        {summary || '未提供图范式摘要'}
                    </p>
                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border/30 pt-3 text-[11px] text-muted-foreground">
                        <Badge variant="outline">v{paradigm.default_version?.version_no ?? '-'}</Badge>
                        <span>{paradigm.versions_count} 个版本</span>
                        {hasUnpublishedChanges ? (
                            <span className="text-amber-600">有未发布修改</span>
                        ) : null}
                    </div>
                </div>
            </div>
            {/* Fork 按钮：public/system 图范式显示，ADR 0014 §一 §3 */}
            {onFork && (
                <button
                    type="button"
                    aria-label="Fork 图范式"
                    disabled={isForking}
                    onClick={(e) => {
                        e.stopPropagation()
                        onFork()
                    }}
                    className="absolute right-2 top-2 flex items-center gap-1 rounded-md border border-border/60 bg-background/90 px-2 py-1 text-[11px] font-medium text-muted-foreground opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <GitFork className="h-3 w-3" />
                    {isForking ? '...' : 'Fork'}
                </button>
            )}
            {canPublish ? (
                <button
                    type="button"
                    aria-label={published ? '撤回图范式' : '发布图范式'}
                    disabled={isPublishing}
                    onClick={(e) => {
                        e.stopPropagation()
                        onTogglePublish()
                    }}
                    className={
                        published
                            ? 'absolute right-2 top-10 flex items-center gap-1 rounded-md border border-border/60 bg-background/90 px-2 py-1 text-[11px] font-medium text-muted-foreground opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50'
                            : 'absolute right-2 top-10 flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-50/95 px-2 py-1 text-[11px] font-medium text-emerald-700 opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50'
                    }
                >
                    {isPublishing ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                    ) : published ? (
                        <Lock className="h-3 w-3" />
                    ) : (
                        <UploadCloud className="h-3 w-3" />
                    )}
                    {published ? '撤回' : '发布'}
                </button>
            ) : null}
        </article>
    )
}

function isDiagramParadigmPublished(
    paradigm: Pick<DiagramParadigmListItem, 'visibility' | 'published_version_id'>,
) {
    return paradigm.visibility === 'public' && Boolean(paradigm.published_version_id)
}

function hasDiagramParadigmUnpublishedChanges(
    paradigm: Pick<DiagramParadigmListItem, 'default_version_id' | 'published_version_id'>,
) {
    return Boolean(
        paradigm.published_version_id &&
            paradigm.default_version_id &&
            paradigm.published_version_id !== paradigm.default_version_id,
    )
}

/* ─── Workbench ──────────────────────────────────────────────────────────── */

const ENGINES = ['mermaid', 'plantuml', 'graphviz', 'd2', 'excalidraw', 'drawio'] as const

type DistillState =
    | { phase: 'idle' }
    | { phase: 'picking' }  // 选源图中
    | { phase: 'distilling' }
    | { phase: 'review'; candidateMarkdown: string; notice: string }

function DiagramParadigmWorkbench({
    paradigmId,
    onBack,
    onOpenWorkbench,
}: {
    paradigmId: string | null
    onBack: () => void
    onOpenWorkbench: (paradigmId: string | null) => void
}) {
    const queryClient = useQueryClient()
    const initialized = useRef(false)

    // 基础状态
    const [name, setName] = useState('')
    const [engine, setEngine] = useState<string>('mermaid')
    const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null)
    const [draftMarkdown, setDraftMarkdown] = useState(() => createEmptyDiagramParadigmMarkdown())
    const [baselineMarkdown, setBaselineMarkdown] = useState(() => createEmptyDiagramParadigmMarkdown())
    const [railOpen, setRailOpen] = useState(true)
    const [switcherOpen, setSwitcherOpen] = useState(false)
    const [setDefaultOnSave, setSetDefaultOnSave] = useState(true)

    // 蒸馏状态
    const [distillEngine, setDistillEngine] = useState<string>('mermaid')
    const [distillGoal, setDistillGoal] = useState('')
    const [distillSourceIds, setDistillSourceIds] = useState<string[]>([])
    const [distillState, setDistillState] = useState<DistillState>({ phase: 'idle' })
    const [distillMessages, setDistillMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([])

    // 来源错误
    const [sourceEngineError, setSourceEngineError] = useState<string | null>(null)

    const isNew = !paradigmId

    // 查询
    const paradigmsQuery = useQuery({
        queryKey: ['diagram-paradigms'],
        queryFn: () => api.diagramParadigms.list(),
    })
    const detailQuery = useQuery({
        enabled: Boolean(paradigmId),
        queryKey: ['diagram-paradigm', paradigmId],
        queryFn: () => api.diagramParadigms.get(paradigmId!),
    })

    const versions = useMemo(
        () => sortVersions(detailQuery.data?.versions ?? []),
        [detailQuery.data?.versions],
    )
    const template = detailQuery.data?.template ?? null
    const dirty = isNew
        ? Boolean(name.trim()) || draftMarkdown !== baselineMarkdown
        : draftMarkdown !== baselineMarkdown
    const title = name.trim() || template?.name || '未命名图范式'
    const effectiveEngine = isNew ? engine : (template?.engine ?? engine)

    useEffect(() => {
        if (initialized.current) return
        if (!paradigmId) {
            setName('')
            setEngine('mermaid')
            const empty = createEmptyDiagramParadigmMarkdown()
            setDraftMarkdown(empty)
            setBaselineMarkdown(empty)
            setSelectedVersionId(null)
            initialized.current = true
            return
        }
        if (!detailQuery.data) return
        const defaultVersion =
            versions.find((v) => v.id === detailQuery.data!.template.default_version_id) ??
            versions[0] ??
            null
        const markdown = defaultVersion?.body_markdown ?? createEmptyDiagramParadigmMarkdown()
        setName(detailQuery.data.template.name)
        setEngine(detailQuery.data.template.engine)
        setDistillEngine(detailQuery.data.template.engine)
        setDraftMarkdown(markdown)
        setBaselineMarkdown(markdown)
        setSelectedVersionId(defaultVersion?.id ?? null)
        initialized.current = true
    }, [detailQuery.data, paradigmId, versions])

    const refresh = async (id?: string | null) => {
        await queryClient.invalidateQueries({ queryKey: ['diagram-paradigms'] })
        if (id) await queryClient.invalidateQueries({ queryKey: ['diagram-paradigm', id] })
    }

    const saveMutation = useMutation({
        mutationFn: async () => {
            const trimmedName = title.trim()
            if (!trimmedName) throw new Error('请先填写图范式名称')
            if (isNew) {
                return api.diagramParadigms.create({
                    name: trimmedName,
                    engine,
                    body_markdown: draftMarkdown,
                })
            }
            return api.diagramParadigms.createVersion(paradigmId!, {
                body_markdown: draftMarkdown,
                set_default: setDefaultOnSave,
            })
        },
        onSuccess: async (detail) => {
            const nextVersion = sortVersions(detail.versions)[0] ?? null
            const nextMarkdown = nextVersion?.body_markdown ?? createEmptyDiagramParadigmMarkdown()
            setName(detail.template.name)
            setDraftMarkdown(nextMarkdown)
            setBaselineMarkdown(nextMarkdown)
            setSelectedVersionId(nextVersion?.id ?? null)
            setDistillState({ phase: 'idle' })
            await refresh(detail.template.id)
            toast.success(paradigmId ? '新版本已保存' : '图范式已创建')
            if (isNew) onOpenWorkbench(detail.template.id)
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : '保存图范式失败'),
    })

    const setDefaultMutation = useMutation({
        mutationFn: (versionId: string) => {
            if (!paradigmId) throw new Error('新图范式尚未落库')
            return api.diagramParadigms.setDefaultVersion(paradigmId, versionId)
        },
        onSuccess: async () => {
            await refresh(paradigmId)
            toast.success('默认版本已更新')
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : '设置默认版本失败'),
    })

    const distillMutation = useMutation({
        mutationFn: () => {
            if (distillSourceIds.length === 0) throw new Error('请先选择蒸馏源图')
            return api.diagramParadigms.distill({
                engine: distillEngine,
                source_diagram_ids: distillSourceIds,
                ...(paradigmId ? { target_template_id: paradigmId } : {}),
                ...(distillGoal.trim() ? { goal: distillGoal.trim() } : {}),
                ...(name.trim() ? { name: name.trim() } : {}),
            })
        },
        onSuccess: (data) => {
            const userMsg = `蒸馏（${distillEngine}，${distillSourceIds.length} 张图${distillGoal.trim() ? `，目标：${distillGoal.trim()}` : ''}）`
            setDistillMessages((prev) => [
                ...prev,
                { role: 'user', content: userMsg },
                { role: 'assistant', content: data.notice || '已生成候选图范式。' },
            ])
            setDistillState({ phase: 'review', candidateMarkdown: data.candidate_markdown, notice: data.notice })
        },
        onError: (err) => {
            const msg = err instanceof Error ? err.message : '蒸馏失败'
            setDistillMessages((prev) => [
                ...prev,
                { role: 'assistant', content: `蒸馏失败：${msg}` },
            ])
            setDistillState({ phase: 'idle' })
        },
    })

    const acceptCandidate = () => {
        if (distillState.phase !== 'review') return
        setDraftMarkdown(distillState.candidateMarkdown)
        setDistillState({ phase: 'idle' })
    }

    const discardCandidate = () => setDistillState({ phase: 'idle' })

    const confirmDiscard = () => !dirty || confirm('当前图范式有未保存改动，确定继续？')

    const switchVersion = (versionId: string) => {
        const next = versions.find((v) => v.id === versionId)
        if (!next || !confirmDiscard()) return
        const markdown = next.body_markdown ?? createEmptyDiagramParadigmMarkdown()
        setSelectedVersionId(next.id)
        setDraftMarkdown(markdown)
        setBaselineMarkdown(markdown)
        setDistillState({ phase: 'idle' })
    }

    const openParadigm = (nextId: string | null) => {
        if (!confirmDiscard()) return
        onOpenWorkbench(nextId)
    }

    const goBack = () => {
        if (!confirmDiscard()) return
        onBack()
    }

    // 加载中骨架
    if (paradigmId && detailQuery.isLoading && !initialized.current) {
        return (
            <div className="flex h-[calc(100vh-3.5rem)] flex-col bg-white">
                <div className="flex h-12 shrink-0 items-center justify-between border-b border-black/[0.08] px-4">
                    <Skeleton className="h-7 w-48 rounded-md" />
                    <Skeleton className="h-7 w-24 rounded-md" />
                </div>
                <div className="flex min-h-0 flex-1">
                    <main className="min-w-0 flex-1 p-6">
                        <Skeleton className="h-full min-h-[520px] rounded-xl" />
                    </main>
                    <aside className="w-[360px] border-l border-black/[0.08] bg-[#fcfcfb] p-4">
                        <Skeleton className="h-full rounded-xl" />
                    </aside>
                </div>
            </div>
        )
    }

    return (
        <div className="flex h-[calc(100vh-3.5rem)] flex-col bg-white">
            {/* Header */}
            <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-black/[0.08] px-4">
                <div className="flex min-w-0 items-center gap-2">
                    <button
                        type="button"
                        onClick={goBack}
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-sm text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        返回
                    </button>
                    <div className="h-5 w-px shrink-0 bg-black/10" />
                    {/* 范式切换器 */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => setSwitcherOpen((v) => !v)}
                            onBlur={() => setTimeout(() => setSwitcherOpen(false), 150)}
                            className="inline-flex max-w-[260px] items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-neutral-800 hover:bg-neutral-100"
                        >
                            <span className="truncate">{title}</span>
                            <ChevronDown className="h-4 w-4 shrink-0 text-neutral-400" />
                        </button>
                        {switcherOpen && (
                            <div className="absolute left-0 top-full z-30 mt-1 w-72 overflow-hidden rounded-xl border border-black/10 bg-white py-1 shadow-lg">
                                <button
                                    type="button"
                                    onMouseDown={(e) => { e.preventDefault(); setSwitcherOpen(false); openParadigm(null) }}
                                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-blue-700 hover:bg-blue-50"
                                >
                                    <Plus className="h-4 w-4" />
                                    新建图范式
                                </button>
                                <div className="my-1 border-t border-black/[0.06]" />
                                <div className="max-h-72 overflow-auto">
                                    {(paradigmsQuery.data?.paradigms ?? []).map((p) => (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onMouseDown={(e) => { e.preventDefault(); setSwitcherOpen(false); openParadigm(p.id) }}
                                            className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-neutral-50 ${p.id === paradigmId ? 'text-blue-700' : 'text-neutral-700'}`}
                                        >
                                            <GitFork className="h-3.5 w-3.5 shrink-0" />
                                            <span className="flex-1 truncate">{p.name}</span>
                                            <EngineBadge engine={p.engine} />
                                            {p.id === paradigmId && <Check className="h-3.5 w-3.5 text-blue-600" />}
                                        </button>
                                    ))}
                                    {(paradigmsQuery.data?.paradigms ?? []).length === 0 && (
                                        <p className="px-3 py-2 text-xs text-neutral-400">暂无图范式</p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                    {/* 新建时：填写名称 + 选引擎 */}
                    {isNew && (
                        <>
                            <Input
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="图范式名称"
                                className="h-8 w-[160px] shrink border-transparent bg-transparent px-2 text-sm font-medium text-neutral-800 shadow-none hover:bg-neutral-50 focus-visible:border-input"
                            />
                            <select
                                value={engine}
                                onChange={(e) => { setEngine(e.target.value); setDistillEngine(e.target.value) }}
                                className="h-8 rounded-md border border-border/60 bg-background px-2 text-xs text-neutral-700 focus:outline-none"
                            >
                                {ENGINES.map((eng) => (
                                    <option key={eng} value={eng}>{eng}</option>
                                ))}
                            </select>
                        </>
                    )}
                    {!isNew && template && <EngineBadge engine={template.engine} />}
                    <SaveBadgeDP isNew={isNew} dirty={dirty} saving={saveMutation.isPending} />
                </div>

                <div className="flex items-center gap-2">
                    {/* 版本选择器（编辑现有范式时） */}
                    {!isNew && versions.length > 0 && (
                        <div className="flex items-center gap-1.5">
                            <select
                                value={selectedVersionId ?? ''}
                                onChange={(e) => switchVersion(e.target.value)}
                                className="h-8 w-[120px] rounded-md border border-border/60 bg-background px-2 py-1 text-xs focus:outline-none"
                                aria-label="版本"
                            >
                                {versions.map((v) => (
                                    <option key={v.id} value={v.id}>
                                        v{v.version_no}
                                        {template?.default_version_id === v.id ? ' 默认' : ''}
                                    </option>
                                ))}
                            </select>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!selectedVersionId || template?.default_version_id === selectedVersionId || setDefaultMutation.isPending}
                                isLoading={setDefaultMutation.isPending}
                                onClick={() => selectedVersionId && setDefaultMutation.mutate(selectedVersionId)}
                            >
                                设默认
                            </Button>
                        </div>
                    )}
                    {!isNew && (
                        <label className="hidden h-8 items-center gap-1.5 rounded-md border border-black/10 px-2 text-xs text-neutral-500 lg:inline-flex">
                            <input
                                type="checkbox"
                                checked={setDefaultOnSave}
                                onChange={(e) => setSetDefaultOnSave(e.target.checked)}
                                className="h-3.5 w-3.5 rounded border-border"
                            />
                            保存后设默认
                        </label>
                    )}
                    <Button
                        type="button"
                        size="sm"
                        onClick={() => saveMutation.mutate()}
                        isLoading={saveMutation.isPending}
                        disabled={!title.trim() || saveMutation.isPending}
                        className="gap-1.5"
                    >
                        <Save className="h-3.5 w-3.5" />
                        {isNew ? '创建' : '保存'}
                    </Button>
                    <button
                        type="button"
                        onClick={() => setRailOpen((v) => !v)}
                        title="蒸馏工作室"
                        className={
                            railOpen
                                ? 'inline-flex h-8 w-8 items-center justify-center rounded-md bg-blue-50 text-blue-700'
                                : 'inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-600 hover:bg-neutral-100'
                        }
                    >
                        <Sparkles className="h-4 w-4" />
                    </button>
                </div>
            </header>

            {/* Body */}
            <div className="flex min-h-0 flex-1">
                {/* Markdown 编辑器 */}
                <main className="min-w-0 flex-1 overflow-auto">
                    <div className="h-full p-4">
                        <textarea
                            value={draftMarkdown}
                            onChange={(e) => setDraftMarkdown(e.target.value)}
                            className="markdown-editor-input h-full min-h-[400px] w-full resize-none rounded-lg border border-border/60 bg-background p-4 text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
                            placeholder="在这里编辑图范式 Markdown…"
                            spellCheck={false}
                        />
                    </div>
                </main>

                {/* 蒸馏侧栏 */}
                {railOpen && (
                    <aside className="flex w-[380px] shrink-0 flex-col border-l border-black/[0.08] bg-[#fcfcfb]">
                        <DiagramParadigmDistillRail
                            effectiveEngine={effectiveEngine}
                            paradigmId={paradigmId}
                            distillEngine={distillEngine}
                            onDistillEngineChange={setDistillEngine}
                            distillGoal={distillGoal}
                            onDistillGoalChange={setDistillGoal}
                            distillSourceIds={distillSourceIds}
                            onDistillSourceIdsChange={(ids, err) => {
                                setDistillSourceIds(ids)
                                setSourceEngineError(err)
                            }}
                            sourceEngineError={sourceEngineError}
                            distillState={distillState}
                            distillMessages={distillMessages}
                            isPending={distillMutation.isPending}
                            onDistill={() => {
                                if (distillSourceIds.length === 0) {
                                    toast.error('请先选择蒸馏源图')
                                    return
                                }
                                if (sourceEngineError) {
                                    toast.error(sourceEngineError)
                                    return
                                }
                                setDistillState({ phase: 'distilling' })
                                distillMutation.mutate()
                            }}
                            onAcceptCandidate={acceptCandidate}
                            onDiscardCandidate={discardCandidate}
                        />
                    </aside>
                )}
            </div>
        </div>
    )
}

/* ─── 蒸馏侧栏 ──────────────────────────────────────────────────────────── */

function DiagramParadigmDistillRail({
    effectiveEngine,
    paradigmId,
    distillEngine,
    onDistillEngineChange,
    distillGoal,
    onDistillGoalChange,
    distillSourceIds,
    onDistillSourceIdsChange,
    sourceEngineError,
    distillState,
    distillMessages,
    isPending,
    onDistill,
    onAcceptCandidate,
    onDiscardCandidate,
}: {
    effectiveEngine: string
    paradigmId: string | null
    distillEngine: string
    onDistillEngineChange: (engine: string) => void
    distillGoal: string
    onDistillGoalChange: (goal: string) => void
    distillSourceIds: string[]
    onDistillSourceIdsChange: (ids: string[], engineError: string | null) => void
    sourceEngineError: string | null
    distillState: DistillState
    distillMessages: Array<{ role: 'user' | 'assistant'; content: string }>
    isPending: boolean
    onDistill: () => void
    onAcceptCandidate: () => void
    onDiscardCandidate: () => void
}) {
    const isReviewing = distillState.phase === 'review'
    const isDistilling = distillState.phase === 'distilling' || isPending

    return (
        <div className="flex h-full flex-col">
            {/* 顶部标题 */}
            <div className="flex items-center gap-2 border-b border-black/[0.06] px-4 py-3">
                <Sparkles className="h-4 w-4 text-blue-600" />
                <span className="text-sm font-semibold text-neutral-800">蒸馏工作室</span>
            </div>

            {/* 候选范式待评审 */}
            {isReviewing && (
                <div className="border-b border-amber-200 bg-amber-50 px-3 py-3">
                    <p className="text-sm font-semibold text-amber-900">候选图范式待评审</p>
                    {distillState.phase === 'review' && distillState.notice && (
                        <p className="mt-1 text-xs text-amber-700">{distillState.notice}</p>
                    )}
                    <div className="mt-2 flex items-center gap-2">
                        <Button type="button" size="sm" onClick={onAcceptCandidate} className="gap-1.5">
                            <Check className="h-3.5 w-3.5" />
                            采纳到编辑器
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={onDiscardCandidate}>
                            丢弃
                        </Button>
                    </div>
                </div>
            )}

            {/* 消息记录 */}
            <ScrollArea className="min-h-0 flex-1">
                <div className="space-y-3 p-3">
                    {distillMessages.length === 0 ? (
                        <div className="flex h-24 flex-col items-center justify-center gap-2 px-4 text-center">
                            <GitFork className="h-7 w-7 text-neutral-300" />
                            <p className="text-xs text-neutral-400">选源图 → 输入目标 → 蒸馏图范式</p>
                        </div>
                    ) : (
                        distillMessages.map((msg, i) => (
                            <div
                                key={i}
                                className={
                                    msg.role === 'user'
                                        ? 'flex justify-end'
                                        : 'rounded-2xl rounded-bl-sm border border-black/[0.06] bg-white px-3.5 py-3'
                                }
                            >
                                {msg.role === 'user' ? (
                                    <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-neutral-900 px-3.5 py-2 text-sm text-white">
                                        {msg.content}
                                    </div>
                                ) : (
                                    <p className="text-sm leading-relaxed text-neutral-800">{msg.content}</p>
                                )}
                            </div>
                        ))
                    )}
                    {isDistilling && (
                        <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-black/[0.06] bg-white px-3.5 py-3 text-sm text-neutral-500">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            正在蒸馏，LLM 调用可能需要 30-90 秒…
                        </div>
                    )}
                </div>
            </ScrollArea>

            {/* 操控区 */}
            <div className="border-t border-black/[0.06] p-3 space-y-2">
                {/* 引擎选择（仅新建范式时可改；编辑现有范式时固定为该范式引擎） */}
                <div className="flex items-center gap-2">
                    <span className="text-[11px] text-neutral-500 shrink-0">目标引擎</span>
                    <select
                        value={distillEngine}
                        onChange={(e) => {
                            onDistillEngineChange(e.target.value)
                            // 切换引擎时清空已选源图（同引擎强校验）
                            onDistillSourceIdsChange([], null)
                        }}
                        disabled={Boolean(paradigmId)}
                        className="flex-1 h-7 rounded-md border border-border/60 bg-background px-2 text-xs text-neutral-700 focus:outline-none disabled:opacity-60"
                        title={paradigmId ? `此图范式已锁定为 ${effectiveEngine} 引擎` : '选择蒸馏目标引擎'}
                    >
                        {ENGINES.map((eng) => (
                            <option key={eng} value={eng}>{eng}</option>
                        ))}
                    </select>
                </div>

                {/* 选源图（同引擎） */}
                <SourceDiagramPickerDialog
                    engine={distillEngine}
                    selectedIds={distillSourceIds}
                    onChange={(ids, err) => onDistillSourceIdsChange(ids, err)}
                />
                {sourceEngineError && (
                    <p className="text-[11px] text-rose-600">{sourceEngineError}</p>
                )}

                {/* 目标说明 */}
                <div className="flex items-end gap-2 rounded-xl border border-black/10 bg-white p-2 focus-within:border-blue-300">
                    <textarea
                        rows={3}
                        value={distillGoal}
                        disabled={isDistilling}
                        onChange={(e) => onDistillGoalChange(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault()
                                onDistill()
                            }
                        }}
                        placeholder="描述要提炼的图范式目标方向（可选）"
                        className="min-h-0 flex-1 resize-none bg-transparent px-1 text-sm text-neutral-700 placeholder:text-neutral-300 focus:outline-none disabled:opacity-50"
                    />
                    <button
                        type="button"
                        onClick={onDistill}
                        disabled={distillSourceIds.length === 0 || isDistilling || Boolean(sourceEngineError)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-900 text-white transition hover:bg-neutral-800 disabled:bg-neutral-200 disabled:text-neutral-400"
                    >
                        {isDistilling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </button>
                </div>
                <p className="text-[11px] text-neutral-400">
                    {distillSourceIds.length > 0
                        ? `已选 ${distillSourceIds.length} 张 ${distillEngine} 源图`
                        : `未选源图（请先点「浏览 ${distillEngine} 图」选择）`}
                </p>
            </div>
        </div>
    )
}

/* ─── SaveBadge ─────────────────────────────────────────────────────────── */

function SaveBadgeDP({ isNew, dirty, saving }: { isNew: boolean; dirty: boolean; saving: boolean }) {
    if (saving) return <Badge variant="warning" className="shrink-0">保存中</Badge>
    if (isNew) return <Badge variant="outline" className="shrink-0">未保存</Badge>
    return <Badge variant={dirty ? 'warning' : 'success'} className="shrink-0">{dirty ? '未保存' : '已保存'}</Badge>
}

/* ─── 工具函数 ───────────────────────────────────────────────────────────── */

function createEmptyDiagramParadigmMarkdown(title = '未命名图范式') {
    return `# ${title}

## 总纲
（待填写）

## 图结构规范
（待填写：节点类型、边类型、层级关系）

## 格式规范
（待填写：引擎惯用语法、命名风格、注释规范）

## 范例说明
（待填写）

## Agent 元信息（可选）
（待填写）
`
}

function firstMarkdownParagraph(markdown?: string) {
    for (const line of (markdown ?? '').split('\n')) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#')) continue
        return trimmed.replace(/^[-*]\s+/, '').slice(0, 180)
    }
    return ''
}

function sortVersions(versions: DiagramParadigmVersion[]) {
    return [...versions].sort((a, b) => b.version_no - a.version_no)
}
