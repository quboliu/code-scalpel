'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import {
    Activity,
    AlertCircle,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    Clock3,
    Loader2,
    Play,
    UploadCloud,
    Library,
    WandSparkles,
    XCircle,
    BarChart3,
    CircleDot,
    ListTree,
    RefreshCw,
    ChevronsLeft,
    ChevronsRight,
} from 'lucide-react'
import { toast } from 'sonner'
import { ApiError, api, type ArtifactProductStatusItem, type Job, type SourceUnchangedConflict } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { cn, formatDate, getStatusColor } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { UploadDialog } from './upload/upload-dialog'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { extractMarkdownHeadings, type MarkdownHeading } from '@/components/doc-collection/markdown-headings'
import {
    useStoredEditorPaddingX,
    SPACE_EDITOR_PADDING_X_DEFAULT,
} from './space/_hooks/use-stored-padding'

// task 202605242355-profile-card-share-padding: 共享 SpaceShell 的
// things-fullwidth 体系，让项目画像与 Space 编辑器视觉一致；
// 用户在 Space 拖滑块改的 padding 切到本页也生效。
const PROFILE_PROSE_CLASS = 'things-fullwidth prose prose-sm dark:prose-invert max-w-none prose-pre:bg-muted prose-pre:text-foreground'
const PROFILE_HEADING_PREFIX = 'profile-card-heading-'

interface OutlineNode extends MarkdownHeading {
    children: OutlineNode[]
}

function buildOutlineTree(headings: MarkdownHeading[]): OutlineNode[] {
    const roots: OutlineNode[] = []
    const stack: OutlineNode[] = []

    for (const heading of headings) {
        const node: OutlineNode = { ...heading, children: [] }

        while (stack.length > 0 && stack[stack.length - 1].depth >= heading.depth) {
            stack.pop()
        }

        const parent = stack[stack.length - 1]
        if (parent) {
            parent.children.push(node)
        } else {
            roots.push(node)
        }

        stack.push(node)
    }

    return roots
}

function findActiveAncestorIds(nodes: OutlineNode[], activeId: string, ancestors: string[] = []): string[] {
    for (const node of nodes) {
        if (node.id === activeId) return ancestors
        const childAncestors = findActiveAncestorIds(node.children, activeId, [...ancestors, node.id])
        if (childAncestors.length > 0) return childAncestors
    }
    return []
}

function isActiveBranch(node: OutlineNode, activeId: string): boolean {
    return node.id === activeId || node.children.some((child) => isActiveBranch(child, activeId))
}

function getStatusIcon(status: string) {
    switch (status) {
        case 'success':
            return <CheckCircle2 className="h-4 w-4 text-emerald-500" />
        case 'failed':
        case 'timeout':
            return <XCircle className="h-4 w-4 text-red-500" />
        case 'processing':
            return <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
        default:
            return <Clock3 className="h-4 w-4 text-amber-500" />
    }
}

function StatCard({ icon, label, value, color }: {
    icon: React.ReactNode
    label: string
    value: number
    color: string
}) {
    return (
        <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3.5">
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${color}`}>
                {icon}
            </div>
            <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
                <p className="text-xl font-bold text-foreground tabular-nums">{value}</p>
            </div>
        </div>
    )
}

function productStatusClass(status: string) {
    switch (status) {
        case 'success':
            return 'border-emerald-200 bg-emerald-50 text-emerald-800'
        case 'generating':
            return 'border-sky-200 bg-sky-50 text-sky-800'
        case 'failed':
            return 'border-red-200 bg-red-50 text-red-700'
        default:
            return 'border-slate-200 bg-slate-50 text-slate-700'
    }
}

function ProductStatusIcon({ status }: { status: string }) {
    if (status === 'success') return <CheckCircle2 className="h-4 w-4" />
    if (status === 'failed') return <XCircle className="h-4 w-4" />
    if (status === 'generating') return <Loader2 className="h-4 w-4 animate-spin" />
    return <AlertCircle className="h-4 w-4" />
}

function ArtifactProductStatusGrid({
    projectId,
    items,
    loading,
    onProfileRerun,
}: {
    projectId: string
    items: ArtifactProductStatusItem[]
    loading: boolean
    onProfileRerun?: () => void
}) {
    const queryClient = useQueryClient()

    const layoutMutation = useMutation({
        mutationFn: () => api.graph.rebuildLayout(projectId),
        onSuccess: (resp) => {
            queryClient.invalidateQueries({ queryKey: ['artifact-product-status', projectId] })
            toast.success(resp.status === 'already_running' ? '知识图谱布局已在生成中' : '知识图谱布局重建已触发')
        },
        onError: (err) => {
            toast.error(err instanceof Error ? err.message : '知识图谱重跑失败')
        },
    })

    const trackMutation = useMutation({
        mutationFn: (track: string) => api.artifacts.rerunTrack(projectId, track),
        onSuccess: (_data, track) => {
            queryClient.invalidateQueries({ queryKey: ['artifact-product-status', projectId] })
            if (track === 'profile') {
                onProfileRerun?.()
            }
            toast.success(`${trackProductLabel(track)} 重跑已触发`)
        },
        onError: (err, track) => {
            if (err instanceof ApiError && err.status === 409) {
                toast.info(`${trackProductLabel(track)} 已在生成中`)
            } else {
                toast.error(err instanceof Error ? err.message : '重跑触发失败')
            }
        },
    })

    if (loading) {
        return (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                    <Skeleton key={index} className="h-[132px] rounded-lg" />
                ))}
            </div>
        )
    }

    return (
        <section className="space-y-3">
            <div className="flex items-center gap-2">
                <ListTree className="h-4 w-4 text-muted-foreground" />
                <h2 className="text-sm font-semibold text-foreground">产物状态</h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {items.map((item) => {
                    const isGraph = item.key === 'knowledge_graph'
                    const isPending = isGraph
                        ? layoutMutation.isPending
                        : trackMutation.isPending && trackMutation.variables === item.track
                    const disabled = isPending || !item.can_rerun
                    return (
                        <div key={item.key} className={cn('flex min-h-[132px] flex-col justify-between rounded-lg border p-3.5', productStatusClass(item.status))}>
                            <div className="min-w-0 space-y-2">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex min-w-0 items-center gap-2">
                                        <ProductStatusIcon status={item.status} />
                                        <span className="truncate text-sm font-semibold">{item.label}</span>
                                    </div>
                                    <Badge variant="outline" className="shrink-0 border-current bg-background/60 text-[11px]">
                                        {item.status_label}
                                    </Badge>
                                </div>
                                {item.detail ? (
                                    <p className="line-clamp-2 text-xs leading-5 opacity-85" title={item.detail}>
                                        {item.detail}
                                    </p>
                                ) : null}
                                {item.error_message ? (
                                    <p className="line-clamp-1 text-xs font-medium text-red-700" title={item.error_message}>
                                        {item.error_message}
                                    </p>
                                ) : null}
                                {isGraph && (item.graph_version || item.layout_version) ? (
                                    <p className="truncate font-mono text-[11px] opacity-70" title={`graph=${item.graph_version || '-'} layout=${item.layout_version || '-'}`}>
                                        graph {shortVersion(item.graph_version)} / layout {shortVersion(item.layout_version)}
                                    </p>
                                ) : null}
                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={disabled}
                                onClick={() => {
                                    if (isGraph) {
                                        layoutMutation.mutate()
                                    } else if (item.track) {
                                        trackMutation.mutate(item.track)
                                    }
                                }}
                                className="mt-3 h-8 justify-center gap-1.5 bg-background/70"
                            >
                                {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                                重跑
                            </Button>
                        </div>
                    )
                })}
            </div>
        </section>
    )
}

function trackProductLabel(track: string) {
    switch (track) {
        case 'profile':
            return 'Profile Card'
        case 'lexicon':
            return '术语册'
        case 'diagram':
            return '架构图'
        default:
            return track
    }
}

function shortVersion(value?: string) {
    if (!value) return '-'
    return value.length > 12 ? value.slice(0, 12) : value
}

function ProfileCardReader({ markdown, locale }: { markdown: string; locale: string }) {
    const headings = useMemo(() => extractMarkdownHeadings(markdown, PROFILE_HEADING_PREFIX), [markdown])
    const outlineTree = useMemo(() => buildOutlineTree(headings), [headings])
    const [collapsedHeadingIds, setCollapsedHeadingIds] = useState<Set<string>>(() => new Set())
    const [outlineCollapsed, setOutlineCollapsed] = useState(false)
    const [activeId, setActiveId] = useState('')
    const scrollContainerRef = useRef<HTMLDivElement | null>(null)
    // task 202605242355-profile-card-share-padding: 读 SpaceShell 写的同一
    // localStorage key，让项目画像自动 mirror 用户在 Space 设的边距。
    // 同 tab 内切回本页 mount 时重读；其他 tab 改的话靠 storage event 同步。
    const paddingX = useStoredEditorPaddingX(SPACE_EDITOR_PADDING_X_DEFAULT)
    const profileBodyStyle = useMemo(
        () => ({ paddingInline: `${paddingX}px` }),
        [paddingX],
    )

    useEffect(() => {
        setActiveId(headings[0]?.id || '')
        setCollapsedHeadingIds(new Set())
    }, [headings])

    useEffect(() => {
        if (!activeId) return
        const activeAncestorIds = findActiveAncestorIds(outlineTree, activeId)
        if (activeAncestorIds.length === 0) return

        setCollapsedHeadingIds((prev) => {
            let changed = false
            const next = new Set(prev)
            for (const id of activeAncestorIds) {
                if (next.delete(id)) changed = true
            }
            return changed ? next : prev
        })
    }, [activeId, outlineTree])

    useEffect(() => {
        const container = scrollContainerRef.current
        if (!container || headings.length === 0) return

        let frame = 0
        const updateActiveHeading = () => {
            frame = 0
            const isAtBottom = container.scrollHeight - container.scrollTop <= container.clientHeight + 2
            if (isAtBottom) {
                setActiveId((prev) => prev === headings[headings.length - 1].id ? prev : headings[headings.length - 1].id)
                return
            }

            const markerTop = container.getBoundingClientRect().top + 28
            let current = headings[0]?.id || ''

            for (const heading of headings) {
                const element = document.getElementById(heading.id)
                if (!element) continue
                if (element.getBoundingClientRect().top <= markerTop) {
                    current = heading.id
                } else {
                    break
                }
            }

            setActiveId((prev) => prev === current ? prev : current)
        }

        const onScroll = () => {
            if (frame) return
            frame = window.requestAnimationFrame(updateActiveHeading)
        }

        updateActiveHeading()
        container.addEventListener('scroll', onScroll, { passive: true })
        window.addEventListener('resize', onScroll, { passive: true })

        return () => {
            container.removeEventListener('scroll', onScroll)
            window.removeEventListener('resize', onScroll)
            if (frame) window.cancelAnimationFrame(frame)
        }
    }, [headings])

    const scrollToHeading = (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
        event.preventDefault()
        const container = scrollContainerRef.current
        const target = document.getElementById(id)
        if (!container || !target) return

        const containerTop = container.getBoundingClientRect().top
        const targetTop = target.getBoundingClientRect().top
        container.scrollTo({
            top: targetTop - containerTop + container.scrollTop - 16,
            behavior: 'smooth',
        })
        setActiveId(id)
        if (window.innerWidth < 1024) {
            setOutlineCollapsed(true)
        }
    }

    if (headings.length === 0) {
        return (
            <div ref={scrollContainerRef} className="max-h-[620px] overflow-auto py-5">
                <MarkdownView markdown={markdown} className={PROFILE_PROSE_CLASS} bodyStyle={profileBodyStyle} />
            </div>
        )
    }

    const outlineTitle = locale === 'zh' ? '大纲' : 'Outline'
    const toggleTitle = outlineCollapsed
        ? (locale === 'zh' ? '展开大纲' : 'Expand outline')
        : (locale === 'zh' ? '收起大纲' : 'Collapse outline')

    const toggleOutlineNode = (id: string) => {
        setCollapsedHeadingIds((prev) => {
            const next = new Set(prev)
            if (next.has(id)) {
                next.delete(id)
            } else {
                next.add(id)
            }
            return next
        })
    }

    const renderOutlineNodes = (nodes: OutlineNode[], depth = 0) => (
        <div className={cn(depth > 0 && 'ml-3 border-l border-border/70 pl-2')}>
            {nodes.map((node) => {
                const hasChildren = node.children.length > 0
                const isCollapsed = collapsedHeadingIds.has(node.id)
                const isActive = activeId === node.id
                const isBranchActive = !isActive && isActiveBranch(node, activeId)
                const itemTitle = hasChildren
                    ? (isCollapsed ? (locale === 'zh' ? '展开章节' : 'Expand section') : (locale === 'zh' ? '收起章节' : 'Collapse section'))
                    : undefined

                return (
                    <div key={node.id} className="relative">
                        <div className="flex min-w-0 items-start gap-1 py-0.5">
                            {hasChildren ? (
                                <button
                                    type="button"
                                    title={itemTitle}
                                    aria-label={itemTitle}
                                    aria-expanded={!isCollapsed}
                                    onClick={() => toggleOutlineNode(node.id)}
                                    className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                >
                                    {isCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                </button>
                            ) : (
                                <span className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
                            )}

                            <a
                                href={`#${node.id}`}
                                onClick={(event) => scrollToHeading(event, node.id)}
                                className={cn(
                                    'block min-w-0 flex-1 rounded-sm px-2 py-1.5 text-left leading-5 transition-colors',
                                    node.depth <= 2 ? 'text-[13px] font-semibold' : 'text-xs font-medium',
                                    isActive
                                        ? 'bg-muted text-foreground'
                                        : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                                    isBranchActive && 'text-foreground'
                                )}
                            >
                                <span className="line-clamp-2">{node.text}</span>
                            </a>
                        </div>
                        {hasChildren && !isCollapsed && renderOutlineNodes(node.children, depth + 1)}
                    </div>
                )
            })}
        </div>
    )

    return (
        <div className="flex h-[min(620px,calc(100vh-220px))] min-h-[360px] flex-col overflow-hidden lg:flex-row">
            <aside
                className={cn(
                    'shrink-0 border-b border-border bg-muted/20 lg:border-b-0 lg:border-r',
                    outlineCollapsed ? 'lg:w-12' : 'lg:w-64'
                )}
            >
                <div
                    className={cn(
                        'flex h-11 items-center border-b border-border px-3',
                        outlineCollapsed ? 'justify-center lg:px-0' : 'justify-between'
                    )}
                >
                    {!outlineCollapsed && (
                        <div className="flex min-w-0 items-center gap-2">
                            <ListTree className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <span className="truncate text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                {outlineTitle}
                            </span>
                        </div>
                    )}
                    <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        title={toggleTitle}
                        className="h-8 w-8 shrink-0"
                        onClick={() => setOutlineCollapsed((prev) => !prev)}
                    >
                        {outlineCollapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
                    </Button>
                </div>

                {!outlineCollapsed && (
                    <nav className="max-h-52 overflow-auto px-2 py-2 lg:max-h-[calc(620px-44px)]" aria-label={outlineTitle}>
                        {renderOutlineNodes(outlineTree)}
                    </nav>
                )}
            </aside>

            <div ref={scrollContainerRef} className="min-h-0 min-w-0 flex-1 overflow-auto py-5">
                <MarkdownView
                    markdown={markdown}
                    className={PROFILE_PROSE_CLASS}
                    headingAnchors
                    headingIdPrefix={PROFILE_HEADING_PREFIX}
                    bodyStyle={profileBodyStyle}
                />
            </div>
        </div>
    )
}

export default function ProjectDetailPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const queryClient = useQueryClient()

    const { data: project, isLoading: projectLoading } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const { data: jobsData, isLoading: jobsLoading } = useQuery({
        queryKey: ['jobs', projectId],
        queryFn: () => api.jobs.list(projectId),
        refetchInterval: 4000,
    })

    const { data: profileCard } = useQuery({
        queryKey: ['space-profile-card', projectId, locale],
        queryFn: () => api.space.profileCard(projectId, locale === 'zh' ? 'zh' : 'en'),
        staleTime: 60_000,
        refetchInterval: (query) => query.state.data?.status?.status === 'generating' ? 3000 : false,
    })

    const { data: artifactStatus, isLoading: artifactStatusLoading } = useQuery({
        queryKey: ['artifact-product-status', projectId],
        queryFn: () => api.artifacts.status(projectId),
        refetchInterval: (query) => {
            const data = query.state.data
            return data?.items.some((item) => item.status === 'generating') ? 5000 : false
        },
    })

    const jobs = jobsData?.jobs || []

    const stats = useMemo(() => {
        const success = jobs.filter((j: Job) => j.status === 'success').length
        const failed = jobs.filter((j: Job) => j.status === 'failed' || j.status === 'timeout').length
        const running = jobs.filter((j: Job) => j.status === 'processing' || j.status === 'pending').length
        return { success, failed, running, latest: jobs[0] }
    }, [jobs])

    const [algorithm, setAlgorithm] = useState('cha')
    const [filterStdlib, setFilterStdlib] = useState(false)
    const [showAnalysisOptions, setShowAnalysisOptions] = useState(false)
    // task 202605201047: 「上传源码」由跳转独立页改为打开弹窗。
    const [uploadDialogOpen, setUploadDialogOpen] = useState(false)

    const analyzeMutation = useMutation({
        mutationFn: (force: boolean) => api.jobs.create(
            projectId,
            project?.language || 'go',
            force,
            { algorithm, filter_stdlib: filterStdlib },
        ),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['jobs', projectId] })
        },
    })

    const profileCardMutation = useMutation({
        mutationFn: () => api.artifacts.rerunTrack(projectId, 'profile'),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['space-profile-card', projectId, locale] })
            queryClient.invalidateQueries({ queryKey: ['artifact-product-status', projectId] })
            toast.success(locale === 'zh' ? '项目画像生成已触发' : 'Profile generation started')
        },
        onError: (err) => {
            if (err instanceof ApiError && err.status === 409) {
                toast.info(locale === 'zh' ? '画像正在生成中' : 'Profile is already generating')
            } else {
                toast.error(err instanceof Error ? err.message : 'Failed to start Profile generation')
            }
        },
    })

    const handleAnalyze = async () => {
        try {
            await analyzeMutation.mutateAsync(false)
        } catch (err) {
            if (err instanceof ApiError && err.status === 409) {
                const body = err.body as SourceUnchangedConflict | undefined
                if (body?.error_code === 'source_unchanged') {
                    toast.info(t('projectOverview.sourceUnchangedNotice'))
                    if (!window.confirm(t('projectOverview.sourceUnchangedConfirm'))) {
                        return
                    }
                    try {
                        await analyzeMutation.mutateAsync(true)
                        return
                    } catch (forceErr) {
                        toast.error(forceErr instanceof Error ? forceErr.message : t('projectOverview.analyzeFallback'))
                        return
                    }
                }
            }
            toast.error(err instanceof Error ? err.message : t('projectOverview.analyzeFallback'))
        }
    }

    if (projectLoading) {
        return (
            <div className="space-y-5">
                <div className="flex items-center justify-between">
                    <div className="space-y-2">
                        <Skeleton className="h-7 w-48" />
                        <Skeleton className="h-4 w-80" />
                    </div>
                    <Skeleton className="h-9 w-32" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className="h-[68px]" />
                    ))}
                </div>
                <Skeleton className="h-48" />
            </div>
        )
    }

    if (!project) {
        return (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm font-medium text-destructive">
                {t('projectOverview.notFound')}
            </div>
        )
    }

    const hasAnalysis = stats.success > 0

    return (
        <div className="space-y-6">
            {/* ── Page Header ── */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-xl font-bold tracking-tight text-foreground">{project.name}</h1>
                        <Badge variant="secondary" className="text-[10px] uppercase tracking-wide">
                            {project.language || t('common.notAvailable')}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                            {project.visibility === 'private' ? '🔒' : '🌐'} {project.visibility}
                        </Badge>
                    </div>
                    <p className="mt-1 max-w-xl text-sm text-muted-foreground">
                        {project.description || t('projectOverview.noDescription')}
                    </p>
                </div>

                {/* Primary CTA: Run Analysis */}
                <div className="flex shrink-0 items-center gap-2">
                    <div className="relative">
                        <div className="flex">
                            <Button
                                size="sm"
                                onClick={handleAnalyze}
                                isLoading={analyzeMutation.isPending}
                                className="rounded-r-none"
                            >
                                <Play className="mr-1.5 h-3.5 w-3.5" />
                                {t('projectOverview.triggerJob')}
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                className="rounded-l-none border-l-0 px-2"
                                onClick={() => setShowAnalysisOptions(!showAnalysisOptions)}
                            >
                                <ChevronDown className="h-3.5 w-3.5" />
                            </Button>
                        </div>

                        {/* Analysis options dropdown */}
                        {showAnalysisOptions && (
                            <div className="absolute right-0 top-full z-10 mt-1 w-64 rounded-lg border border-border bg-card p-3 shadow-lg">
                                <p className="mb-2 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                                    {locale === 'zh' ? '分析选项' : 'Analysis Options'}
                                </p>
                                {project.language === 'go' && (
                                    <div className="space-y-2.5">
                                        <div>
                                            <label className="mb-1 block text-xs text-muted-foreground">
                                                {locale === 'zh' ? '算法' : 'Algorithm'}
                                            </label>
                                            <select
                                                value={algorithm}
                                                onChange={(e) => setAlgorithm(e.target.value)}
                                                className="h-8 w-full rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
                                            >
                                                <option value="cha">CHA</option>
                                                <option value="rta">RTA</option>
                                                <option value="static">Static</option>
                                                <option value="vta">VTA (highest precision)</option>
                                            </select>
                                        </div>
                                        <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={filterStdlib}
                                                onChange={(e) => setFilterStdlib(e.target.checked)}
                                                className="h-3.5 w-3.5 rounded border-border"
                                            />
                                            {locale === 'zh' ? '过滤标准库' : 'Filter stdlib'}
                                        </label>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <Button size="sm" variant="outline" onClick={() => setUploadDialogOpen(true)}>
                        <UploadCloud className="mr-1.5 h-3.5 w-3.5" />
                        {t('projectOverview.uploadSource')}
                    </Button>
                </div>
            </div>

            {/* ── Stats Grid ── */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                    label={t('projectOverview.successJobs')}
                    value={stats.success}
                    color="bg-emerald-50"
                />
                <StatCard
                    icon={<Loader2 className={`h-4 w-4 text-blue-600 ${stats.running > 0 ? 'animate-spin' : ''}`} />}
                    label={t('projectOverview.runningJobs')}
                    value={stats.running}
                    color="bg-blue-50"
                />
                <StatCard
                    icon={<XCircle className="h-4 w-4 text-red-500" />}
                    label={t('projectOverview.failedJobs')}
                    value={stats.failed}
                    color="bg-red-50"
                />
                <StatCard
                    icon={<BarChart3 className="h-4 w-4 text-slate-500" />}
                    label={t('projectOverview.totalJobs')}
                    value={jobs.length}
                    color="bg-slate-100"
                />
            </div>

            <ArtifactProductStatusGrid
                projectId={projectId}
                items={artifactStatus?.items || []}
                loading={artifactStatusLoading}
                onProfileRerun={() => queryClient.invalidateQueries({ queryKey: ['space-profile-card', projectId, locale] })}
            />

            {hasAnalysis && (
                <div>
                    <div className="mb-3 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Library className="h-4 w-4 text-muted-foreground" />
                            <h2 className="text-sm font-semibold text-foreground">{locale === 'zh' ? '项目画像' : 'Profile'}</h2>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => profileCardMutation.mutate()}
                                disabled={profileCardMutation.isPending || profileCard?.status?.status === 'generating'}
                                className="h-8 gap-1.5"
                            >
                                {profileCardMutation.isPending ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <WandSparkles className="h-3.5 w-3.5" />
                                )}
                                {profileCard?.found ? (locale === 'zh' ? '重新生成' : 'Regenerate') : (locale === 'zh' ? '生成' : 'Generate')}
                            </Button>
                            <Link
                                href={profileCard?.item?.path ? `/codesets/${projectId}/space?path=${encodeURIComponent(profileCard.item.path)}` : `/codesets/${projectId}/space`}
                                className="text-xs font-medium text-muted-foreground hover:text-foreground"
                            >
                                Space
                            </Link>
                        </div>
                    </div>
                    <Card>
                        <CardContent className={profileCard?.found && profileCard.content?.content ? 'p-0' : 'p-5'}>
                            {profileCard?.found && profileCard.content?.content ? (
                                <ProfileCardReader markdown={profileCard.content.content} locale={locale} />
                            ) : (
                                <div className="flex flex-col gap-2 text-sm text-muted-foreground">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Badge variant="secondary">{profileCard?.status?.status || 'missing'}</Badge>
                                        {profileCard?.status?.last_phase && <Badge variant="outline">{profileCard.status.last_phase}</Badge>}
                                    </div>
                                    <p>
                                        {profileCard?.status?.status === 'generating'
                                            ? (locale === 'zh' ? '项目画像正在生成，可在产物状态中查看进度。' : 'Profile is being generated. Track it in artifact status.')
                                            : (locale === 'zh' ? '尚未生成项目画像，可手动触发一次。' : 'No Profile yet. You can trigger one manually.')}
                                    </p>
                                    {profileCard?.status?.error_message && (
                                        <p className="text-destructive">{profileCard.status.error_message}</p>
                                    )}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* ── Activity Timeline ── */}
            <div>
                <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-muted-foreground" />
                        <h2 className="text-sm font-semibold text-foreground">{t('projectOverview.timeline')}</h2>
                    </div>
                    {stats.latest && (
                        <Badge variant={stats.latest.status === 'success' ? 'success' : stats.latest.status === 'failed' || stats.latest.status === 'timeout' ? 'destructive' : 'warning'}>
                            {locale === 'zh' ? '最新' : 'Latest'}: {stats.latest.status}
                        </Badge>
                    )}
                </div>

                <Card>
                    <CardContent className="p-0">
                        {jobsLoading ? (
                            <div className="space-y-0 divide-y divide-border">
                                {Array.from({ length: 3 }).map((_, i) => (
                                    <div key={i} className="flex items-center gap-3 p-3.5">
                                        <Skeleton className="h-8 w-8 rounded-full" />
                                        <div className="flex-1 space-y-1.5">
                                            <Skeleton className="h-3.5 w-32" />
                                            <Skeleton className="h-3 w-48" />
                                        </div>
                                        <Skeleton className="h-3 w-20" />
                                    </div>
                                ))}
                            </div>
                        ) : jobs.length === 0 ? (
                            <div className="flex flex-col items-center gap-2 p-8 text-center">
                                <CircleDot className="h-8 w-8 text-muted-foreground/40" />
                                <p className="text-sm text-muted-foreground">{t('projectOverview.noJobs')}</p>
                                <Button size="sm" variant="outline" className="mt-1" onClick={() => setUploadDialogOpen(true)}>
                                    <UploadCloud className="mr-1.5 h-3.5 w-3.5" />
                                    {t('projectOverview.uploadSource')}
                                </Button>
                            </div>
                        ) : (
                            <div className="divide-y divide-border">
                                {jobs.map((job: Job) => (
                                    <div key={job.id} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/30">
                                        {/* Timeline node */}
                                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-card">
                                            {getStatusIcon(job.status)}
                                        </div>

                                        {/* Job info */}
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${getStatusColor(job.status)}`}>
                                                    {job.status}
                                                </span>
                                                <Badge variant="secondary" className="text-[10px] uppercase">
                                                    {job.language}
                                                </Badge>
                                                <span className="font-mono text-[11px] text-muted-foreground">
                                                    {job.id.slice(0, 8)}
                                                </span>
                                            </div>
                                            {job.status === 'processing' && (
                                                <div className="mt-1.5 flex items-center gap-2">
                                                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                                                        <div
                                                            className="h-full rounded-full bg-blue-500 transition-all duration-500"
                                                            style={{ width: `${job.progress || 0}%` }}
                                                        />
                                                    </div>
                                                    <span className="shrink-0 text-[11px] font-medium tabular-nums text-blue-600">
                                                        {job.progress}%
                                                    </span>
                                                </div>
                                            )}
                                            {job.error_message && (
                                                <p className="mt-1 text-xs text-destructive truncate max-w-md">{job.error_message}</p>
                                            )}
                                        </div>

                                        {/* Timestamp */}
                                        <span className="shrink-0 text-[11px] text-muted-foreground whitespace-nowrap">
                                            {formatDate(job.created_at, locale)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* ── Upload Source Dialog ── */}
            <UploadDialog
                projectId={projectId}
                open={uploadDialogOpen}
                onOpenChange={setUploadDialogOpen}
            />
        </div>
    )
}
