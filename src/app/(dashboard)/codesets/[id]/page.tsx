'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import {
    AlertCircle,
    Bot,
    BookOpenText,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    CircleDot,
    Clock3,
    FileCode,
    FolderOpen,
    GitBranch,
    Globe2,
    LayoutDashboard,
    Library,
    Loader2,
    MessageSquare,
    Play,
    RefreshCw,
    Search,
    UploadCloud,
    WandSparkles,
    XCircle,
} from 'lucide-react'
import { toast } from 'sonner'

import { ApiError, api, type ArtifactProductStatusItem, type Job, type SourceUnchangedConflict } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tag } from '@/components/hf/Tag'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { extractMarkdownHeadings, type MarkdownHeading } from '@/components/doc-collection/markdown-headings'
import { cn, formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { UploadDialog } from './upload/upload-dialog'
import {
    useStoredEditorPaddingX,
    SPACE_EDITOR_PADDING_X_DEFAULT,
} from './space/_hooks/use-stored-padding'

const PROFILE_PROSE_CLASS = 'markdown-fullwidth prose prose-sm dark:prose-invert max-w-none prose-pre:bg-muted prose-pre:text-foreground'
const PROFILE_HEADING_PREFIX = 'profile-card-heading-'

interface OutlineNode extends MarkdownHeading {
    children: OutlineNode[]
}

function buildOutlineTree(headings: MarkdownHeading[]): OutlineNode[] {
    const roots: OutlineNode[] = []
    const stack: OutlineNode[] = []

    for (const heading of headings) {
        const node: OutlineNode = { ...heading, children: [] }
        while (stack.length > 0 && stack[stack.length - 1].depth >= heading.depth) stack.pop()
        const parent = stack[stack.length - 1]
        if (parent) parent.children.push(node)
        else roots.push(node)
        stack.push(node)
    }

    return roots
}

function isActiveBranch(node: OutlineNode, activeId: string): boolean {
    return node.id === activeId || node.children.some((child) => isActiveBranch(child, activeId))
}

function productStatusTone(status: string) {
    switch (status) {
        case 'success':
        case 'ready':
            return 'bg-emerald-500'
        case 'generating':
        case 'running':
        case 'queued':
            return 'bg-blue-500'
        case 'failed':
            return 'bg-red-500'
        default:
            return 'bg-gray-300'
    }
}

function jobTone(status?: string) {
    switch (status) {
        case 'success':
            return 'border-emerald-200 bg-emerald-50 text-emerald-700'
        case 'processing':
        case 'pending':
            return 'border-blue-200 bg-blue-50 text-blue-700'
        case 'failed':
        case 'timeout':
            return 'border-red-200 bg-red-50 text-red-700'
        default:
            return 'border-gray-200 bg-gray-50 text-gray-600'
    }
}

function latestJobIcon(status?: string) {
    if (status === 'success') return <CheckCircle2 className="h-4 w-4 text-emerald-500" />
    if (status === 'processing' || status === 'pending') return <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
    if (status === 'failed' || status === 'timeout') return <XCircle className="h-4 w-4 text-red-500" />
    return <Clock3 className="h-4 w-4 text-gray-400" />
}

function trackProductLabel(track: string | undefined, key: string, locale: string) {
    const zh = locale === 'zh'
    if (key === 'knowledge_graph') return zh ? 'graph 布局' : 'graph layout'
    switch (track || key) {
        case 'profile':
            return 'Profile'
        case 'lexicon':
            return zh ? '术语册' : 'Lexicon'
        case 'diagram':
            return zh ? '图表' : 'Diagram'
        default:
            return key
    }
}

function ActionPanel({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="border-b border-gray-100 py-4 last:border-b-0">
            <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{title}</h2>
            {children}
        </section>
    )
}

function FeatureLink({
    href,
    icon,
    label,
    description,
}: {
    href: string
    icon: ReactNode
    label: string
    description: string
}) {
    return (
        <Link
            href={href}
            className="group flex min-h-[62px] items-start gap-3 rounded-lg border border-gray-100 bg-white px-3 py-2.5 transition-colors hover:border-gray-200 hover:bg-gray-50"
        >
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-gray-100 bg-gray-50 text-gray-500 group-hover:text-gray-900">
                {icon}
            </span>
            <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-gray-950">{label}</span>
                <span className="mt-0.5 line-clamp-2 text-xs leading-5 text-gray-500">{description}</span>
            </span>
        </Link>
    )
}

function codesetShellTarget(projectId: string, searchParams: { get: (key: string) => string | null }) {
    const tab = searchParams.get('tab')
    const action = searchParams.get('action')
    if (action === 'upload') return `/codesets/${projectId}?action=upload`

    const keep = new URLSearchParams()
    const copy = (from: string, to = from) => {
        const value = searchParams.get(from)
        if (value) keep.set(to, value)
    }

    if (tab === 'code') {
        copy('open', 'path')
        copy('path')
        copy('line')
        copy('col')
        if (searchParams.get('rail') === 'cody') keep.set('qa', '1')
        const qs = keep.toString()
        return `/codesets/${projectId}/files${qs ? `?${qs}` : ''}`
    }

    if (tab === 'space') {
        copy('path')
        const qs = keep.toString()
        return `/codesets/${projectId}/space${qs ? `?${qs}` : ''}`
    }

    if (tab === 'visual') {
        const panel = searchParams.get('panel')
        const visual = searchParams.get('visual')
        if (panel === 'query') return `/codesets/${projectId}/query`
        if (panel === 'insights') return `/codesets/${projectId}/insights`
        if (panel === 'analysis') return `/codesets/${projectId}/analysis`
        if (panel === 'catalog') return `/codesets/${projectId}/catalog`
        if (panel === 'explorer') return `/codesets/${projectId}/explorer`
        if (visual === 'cards') return `/codesets/${projectId}/graph?view=cards`
        if (visual === 'map') return `/codesets/${projectId}/graph`
        return `/codesets/${projectId}/catalog`
    }

    return null
}

function ProfileCardReader({ markdown, fileLinkBase }: { markdown: string; fileLinkBase?: string }) {
    const headings = useMemo(() => extractMarkdownHeadings(markdown, PROFILE_HEADING_PREFIX), [markdown])
    const outlineTree = useMemo(() => buildOutlineTree(headings), [headings])
    const [activeId, setActiveId] = useState('')
    const scrollContainerRef = useRef<HTMLDivElement | null>(null)
    const paddingX = useStoredEditorPaddingX(SPACE_EDITOR_PADDING_X_DEFAULT)
    const profileBodyStyle = useMemo(() => ({ paddingInline: `${paddingX}px` }), [paddingX])

    useEffect(() => {
        setActiveId(headings[0]?.id || '')
    }, [headings])

    useEffect(() => {
        const container = scrollContainerRef.current
        if (!container || headings.length === 0) return

        let frame = 0
        const updateActiveHeading = () => {
            frame = 0
            const markerTop = container.getBoundingClientRect().top + 28
            let current = headings[0]?.id || ''
            for (const heading of headings) {
                const element = document.getElementById(heading.id)
                if (!element) continue
                if (element.getBoundingClientRect().top <= markerTop) current = heading.id
                else break
            }
            setActiveId((prev) => (prev === current ? prev : current))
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
        window.history.replaceState(null, '', `#${id}`)
    }

    const renderOutlineNodes = (nodes: OutlineNode[], depth = 0) => (
        <div className={cn(depth > 0 && 'ml-3 border-l border-gray-100 pl-2')}>
            {nodes.map((node) => {
                const isActive = activeId === node.id
                const branchActive = !isActive && isActiveBranch(node, activeId)
                return (
                    <div key={node.id}>
                        <a
                            href={`#${node.id}`}
                            onClick={(event) => scrollToHeading(event, node.id)}
                            className={cn(
                                'block rounded-md px-2 py-1.5 leading-5 transition-colors',
                                node.depth <= 2 ? 'text-[13px] font-semibold' : 'text-xs font-medium',
                                isActive
                                    ? 'bg-gray-100 text-gray-950'
                                    : 'text-gray-500 hover:bg-gray-50 hover:text-gray-950',
                                branchActive && 'text-gray-800',
                            )}
                        >
                            <span className="line-clamp-2">{node.text}</span>
                        </a>
                        {node.children.length > 0 ? renderOutlineNodes(node.children, depth + 1) : null}
                    </div>
                )
            })}
        </div>
    )

    return (
        <div className="grid h-full min-h-[640px] overflow-hidden border border-gray-100 bg-white lg:grid-cols-[260px_minmax(0,1fr)]">
            <aside className="hidden min-h-0 border-r border-gray-100 bg-gray-50/70 lg:flex lg:flex-col">
                <div className="flex h-11 shrink-0 items-center gap-2 border-b border-gray-100 px-3">
                    <BookOpenText className="h-4 w-4 text-gray-400" />
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Profile outline</span>
                </div>
                <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
                    {outlineTree.length > 0 ? renderOutlineNodes(outlineTree) : (
                        <p className="px-2 py-2 text-xs text-gray-400">No outline</p>
                    )}
                </nav>
            </aside>

            <div ref={scrollContainerRef} className="min-h-0 overflow-y-auto py-5">
                <MarkdownView
                    markdown={markdown}
                    className={PROFILE_PROSE_CLASS}
                    headingAnchors
                    headingIdPrefix={PROFILE_HEADING_PREFIX}
                    bodyStyle={profileBodyStyle}
                    fileLinkBase={fileLinkBase}
                />
            </div>
        </div>
    )
}

function ProfileEmptyState({
    status,
    error,
    generating,
    onGenerate,
    generatePending,
    spaceHref,
    locale,
}: {
    status?: string
    error?: string
    generating: boolean
    onGenerate: () => void
    generatePending: boolean
    spaceHref: string
    locale: string
}) {
    const zh = locale === 'zh'
    return (
        <div className="flex min-h-[640px] items-center justify-center border border-gray-100 bg-white px-6 py-12">
            <div className="max-w-lg text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-gray-100 bg-gray-50 text-gray-500">
                    {generating ? <Loader2 className="h-5 w-5 animate-spin" /> : <Library className="h-5 w-5" />}
                </div>
                <h1 className="mt-5 text-xl font-semibold tracking-tight text-gray-950">
                    {generating ? (zh ? 'Profile 正在生成' : 'Profile is generating') : (zh ? 'Profile Card 尚未生成' : 'No Profile Card yet')}
                </h1>
                <p className="mt-2 text-sm leading-6 text-gray-500">
                    {generating
                        ? (zh ? '可以先进入源码、图或任务页面继续工作。生成完成后这里会直接显示画像。' : 'You can keep working in source, graph, or task views. The profile will appear here when ready.')
                        : (zh ? '首页现在只承载项目画像和功能入口。先生成 Profile，或进入 Space 查看文件。' : 'This home now keeps only the profile and entry points. Generate a profile or open Space.')}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    {status ? <Tag label={status} variant="neutral" /> : null}
                    {error ? <Tag label={zh ? '生成失败' : 'Failed'} variant="neutral" className="border-red-100 bg-red-50 text-red-700" /> : null}
                </div>
                {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                    <Button onClick={onGenerate} disabled={generatePending || generating} className="gap-1.5 rounded-full px-4">
                        {generatePending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <WandSparkles className="h-3.5 w-3.5" />}
                        {zh ? '生成 Profile' : 'Generate Profile'}
                    </Button>
                    <Button asChild variant="outline" className="gap-1.5 rounded-full border-gray-200 bg-white px-4">
                        <Link href={spaceHref}>
                            <Library className="h-3.5 w-3.5" />
                            Space
                        </Link>
                    </Button>
                </div>
            </div>
        </div>
    )
}

export default function ProjectDetailPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const router = useRouter()
    const searchParams = useSearchParams()
    const projectId = params.id as string
    const queryClient = useQueryClient()
    const zh = locale === 'zh'

    const [algorithm, setAlgorithm] = useState('cha')
    const [filterStdlib, setFilterStdlib] = useState(false)
    const [showAnalysisOptions, setShowAnalysisOptions] = useState(false)
    const [uploadDialogOpen, setUploadDialogOpen] = useState(false)

    useEffect(() => {
        const action = searchParams.get('action')
        if (action === 'upload') {
            setUploadDialogOpen(true)
            return
        }
        if (action === 'analyze') {
            setShowAnalysisOptions(true)
        }

        const tab = searchParams.get('tab')
        if (!tab || tab === 'profile') return

        const target = codesetShellTarget(projectId, searchParams)
        if (target) router.replace(target)
    }, [projectId, router, searchParams])

    const { data: project, isLoading: projectLoading } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const { data: jobsData } = useQuery({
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
        refetchInterval: (query) => query.state.data?.items.some((item) => item.status === 'generating') ? 5000 : false,
    })

    const jobs = useMemo(() => jobsData?.jobs || [], [jobsData])
    const artifactItems = useMemo(() => artifactStatus?.items || [], [artifactStatus])
    const stats = useMemo(() => {
        const success = jobs.filter((job: Job) => job.status === 'success').length
        const failed = jobs.filter((job: Job) => job.status === 'failed' || job.status === 'timeout').length
        const running = jobs.filter((job: Job) => job.status === 'processing' || job.status === 'pending').length
        return { success, failed, running, total: jobs.length, latest: jobs[0] }
    }, [jobs])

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
            toast.success(zh ? 'Profile 生成已触发' : 'Profile generation started')
        },
        onError: (err) => {
            if (err instanceof ApiError && err.status === 409) {
                toast.info(zh ? 'Profile 正在生成中' : 'Profile is already generating')
            } else {
                toast.error(err instanceof Error ? err.message : 'Failed to start Profile generation')
            }
        },
    })

    const artifactMutation = useMutation({
        mutationFn: async (item: ArtifactProductStatusItem) => {
            if (item.key === 'knowledge_graph') {
                return api.graph.rebuildLayout(projectId)
            }
            if (!item.track) throw new Error(zh ? '该产物不能重跑' : 'This artifact cannot be rerun')
            return api.artifacts.rerunTrack(projectId, item.track)
        },
        onSuccess: (_data, item) => {
            queryClient.invalidateQueries({ queryKey: ['artifact-product-status', projectId] })
            if (item.track === 'profile') {
                queryClient.invalidateQueries({ queryKey: ['space-profile-card', projectId, locale] })
            }
            toast.success(zh ? `${trackProductLabel(item.track, item.key, locale)} 已触发` : `${trackProductLabel(item.track, item.key, locale)} started`)
        },
        onError: (err) => {
            if (err instanceof ApiError && err.status === 409) {
                toast.info(zh ? '任务已在运行中' : 'Task is already running')
            } else {
                toast.error(err instanceof Error ? err.message : (zh ? '触发失败' : 'Failed to start'))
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
                    if (!window.confirm(t('projectOverview.sourceUnchangedConfirm'))) return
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
            <div className="mx-auto grid w-full max-w-[1600px] gap-4 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_340px]">
                <Skeleton className="h-[720px] rounded-none" />
                <div className="space-y-3">
                    {Array.from({ length: 8 }).map((_, index) => (
                        <Skeleton key={index} className="h-14 rounded-lg" />
                    ))}
                </div>
            </div>
        )
    }

    if (!project) {
        return (
            <div className="mx-auto max-w-3xl px-4 py-6">
                <div className="border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                    {t('projectOverview.notFound')}
                </div>
            </div>
        )
    }

    const openSpaceHref = profileCard?.item?.path
        ? `/codesets/${projectId}/space?path=${encodeURIComponent(profileCard.item.path)}`
        : `/codesets/${projectId}/space`
    const profileGenerating = profileCard?.status?.status === 'generating' || profileCard?.status?.status === 'queued'
    const profileMarkdown = profileCard?.found ? profileCard.content?.content || '' : ''
    const latestJob = stats.latest

    const featureLinks = [
        {
            href: `/codesets/${projectId}/files`,
            icon: <FolderOpen className="h-4 w-4" />,
            label: zh ? '代码' : 'Code',
            description: zh ? '浏览源码、文件图分析和引用跳转。' : 'Browse source, file graph analysis, and references.',
        },
        {
            href: openSpaceHref,
            icon: <Library className="h-4 w-4" />,
            label: 'Space',
            description: zh ? '编辑 Profile、文档和源码空间文件。' : 'Edit profile, docs, and source-space files.',
        },
        {
            href: `/codesets/${projectId}/files?mode=analysis`,
            icon: <GitBranch className="h-4 w-4" />,
            label: 'graph',
            description: zh ? '在源码浏览器中查看当前文件图分析。' : 'Inspect per-file graph analysis in the source browser.',
        },
        {
            href: `/codesets/${projectId}/graph`,
            icon: <Globe2 className="h-4 w-4" />,
            label: 'map',
            description: zh ? '打开地图式知识图谱视图。' : 'Open the map-style graph view.',
        },
        {
            href: `/codesets/${projectId}/graph?view=cards`,
            icon: <LayoutDashboard className="h-4 w-4" />,
            label: 'card',
            description: zh ? '打开卡片式结构图视图。' : 'Open the card-style structural graph.',
        },
        {
            href: `/codesets/${projectId}/lexicon`,
            icon: <BookOpenText className="h-4 w-4" />,
            label: zh ? '术语册' : 'Lexicon',
            description: zh ? '查看项目术语、实体和解释。' : 'Review project terms, entities, and explanations.',
        },
        {
            href: `/codesets/${projectId}/files?qa=1`,
            icon: <MessageSquare className="h-4 w-4" />,
            label: 'QA',
            description: zh ? '在统一右栏打开代码问答。' : 'Open code Q&A in the unified right rail.',
        },
        {
            href: `/codesets/${projectId}/agent`,
            icon: <Bot className="h-4 w-4" />,
            label: 'Agent',
            description: zh ? '使用分析工具和可复用 Agent 卡。' : 'Use analysis tools and reusable agent cards.',
        },
        {
            href: `/codesets/${projectId}/analysis`,
            icon: <Search className="h-4 w-4" />,
            label: zh ? '分析' : 'Analysis',
            description: zh ? '查看依赖、调用链、质量和并发分析。' : 'Inspect dependencies, calls, quality, and concurrency.',
        },
    ]

    return (
        <div className="mx-auto grid w-full max-w-[1600px] gap-4 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_340px]">
            <main className="min-w-0">
                {profileMarkdown ? (
                    <ProfileCardReader markdown={profileMarkdown} fileLinkBase={`/codesets/${projectId}/files`} />
                ) : (
                    <ProfileEmptyState
                        status={profileCard?.status?.status}
                        error={profileCard?.status?.error_message || profileCard?.status?.last_error}
                        generating={profileGenerating}
                        onGenerate={() => profileCardMutation.mutate()}
                        generatePending={profileCardMutation.isPending}
                        spaceHref={openSpaceHref}
                        locale={locale}
                    />
                )}
            </main>

            <aside className="min-w-0 border-l border-gray-100 bg-white pl-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-5rem)] lg:overflow-y-auto">
                <ActionPanel title={zh ? '主要操作' : 'Primary actions'}>
                    <div className="space-y-2">
                        <div className="relative">
                            <div className="flex">
                                <Button
                                    size="sm"
                                    onClick={handleAnalyze}
                                    isLoading={analyzeMutation.isPending}
                                    className="h-8 flex-1 rounded-l-lg rounded-r-none px-3"
                                >
                                    <Play className="mr-1.5 h-3.5 w-3.5" />
                                    {t('projectOverview.triggerJob')}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 rounded-l-none rounded-r-lg border-l-0 border-gray-200 bg-white px-2.5"
                                    onClick={() => setShowAnalysisOptions((open) => !open)}
                                    aria-label={zh ? '分析选项' : 'Analysis options'}
                                >
                                    <ChevronDown className="h-3.5 w-3.5" />
                                </Button>
                            </div>
                            {showAnalysisOptions ? (
                                <div className="absolute right-0 top-full z-20 mt-2 w-full rounded-lg border border-gray-100 bg-white p-3 shadow-lg">
                                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                                        {zh ? '分析选项' : 'Analysis options'}
                                    </p>
                                    <div className="space-y-2.5">
                                        <div>
                                            <label className="mb-1 block text-xs text-gray-500">{zh ? '算法' : 'Algorithm'}</label>
                                            <select
                                                value={algorithm}
                                                onChange={(event) => setAlgorithm(event.target.value)}
                                                className="h-8 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-950 outline-none"
                                            >
                                                <option value="cha">CHA</option>
                                                <option value="rta">RTA</option>
                                                <option value="static">Static</option>
                                                <option value="vta">VTA</option>
                                            </select>
                                        </div>
                                        <label className="flex cursor-pointer items-center gap-2 text-xs text-gray-700">
                                            <input
                                                type="checkbox"
                                                checked={filterStdlib}
                                                onChange={(event) => setFilterStdlib(event.target.checked)}
                                                className="h-3.5 w-3.5 rounded border-gray-300"
                                            />
                                            {zh ? '过滤标准库' : 'Filter stdlib'}
                                        </label>
                                    </div>
                                </div>
                            ) : null}
                        </div>

                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setUploadDialogOpen(true)}
                            className="h-8 w-full gap-1.5 rounded-lg border-gray-200 bg-white"
                        >
                            <UploadCloud className="h-3.5 w-3.5" />
                            {t('projectOverview.uploadSource')}
                        </Button>
                    </div>
                </ActionPanel>

                <ActionPanel title={zh ? '打开' : 'Open'}>
                    <div className="grid gap-2">
                        {featureLinks.map((item) => (
                            <FeatureLink key={item.href} {...item} />
                        ))}
                    </div>
                </ActionPanel>

                <ActionPanel title={zh ? '产物' : 'Artifacts'}>
                    {artifactStatusLoading ? (
                        <div className="space-y-2">
                            {Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-9 rounded-lg" />)}
                        </div>
                    ) : artifactItems.length > 0 ? (
                        <div className="space-y-1.5">
                            {artifactItems.map((item) => {
                                const pending = artifactMutation.isPending && artifactMutation.variables?.key === item.key
                                return (
                                    <div key={item.key} className="flex items-center gap-2 rounded-lg border border-gray-100 bg-white px-2.5 py-2">
                                        <span className={cn('h-2 w-2 shrink-0 rounded-full', productStatusTone(item.status))} />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-xs font-semibold text-gray-900">
                                                {trackProductLabel(item.track, item.key, locale)}
                                            </p>
                                            <p className="truncate text-[11px] text-gray-400">{item.status_label || item.status}</p>
                                        </div>
                                        <Button
                                            type="button"
                                            size="icon"
                                            variant="ghost"
                                            disabled={pending || !item.can_rerun}
                                            onClick={() => artifactMutation.mutate(item)}
                                            className="h-7 w-7 shrink-0"
                                            title={zh ? '重跑' : 'Rerun'}
                                        >
                                            {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                                        </Button>
                                    </div>
                                )
                            })}
                        </div>
                    ) : (
                        <p className="text-xs leading-5 text-gray-500">{zh ? '暂无产物状态。' : 'No artifact status yet.'}</p>
                    )}
                </ActionPanel>

                <ActionPanel title={zh ? '分析健康度' : 'Analysis health'}>
                    <div className="grid grid-cols-4 gap-1.5 text-center">
                        {[
                            { label: zh ? '成功' : 'OK', value: stats.success, className: 'text-emerald-600' },
                            { label: zh ? '运行' : 'Run', value: stats.running, className: 'text-blue-600' },
                            { label: zh ? '失败' : 'Fail', value: stats.failed, className: 'text-red-600' },
                            { label: zh ? '总数' : 'All', value: stats.total, className: 'text-gray-900' },
                        ].map((metric) => (
                            <div key={metric.label} className="rounded-lg border border-gray-100 bg-gray-50 px-2 py-2">
                                <p className={cn('text-base font-semibold tabular-nums', metric.className)}>{metric.value}</p>
                                <p className="text-[10px] font-medium text-gray-400">{metric.label}</p>
                            </div>
                        ))}
                    </div>

                    <div className="mt-3 rounded-lg border border-gray-100 bg-white p-3">
                        <div className="flex items-center gap-2">
                            {latestJobIcon(latestJob?.status)}
                            <span className={cn('rounded-full border px-2 py-0.5 text-[11px] font-semibold', jobTone(latestJob?.status))}>
                                {latestJob?.status || (zh ? '无任务' : 'No jobs')}
                            </span>
                            {latestJob ? <span className="ml-auto text-[11px] text-gray-400">{formatDate(latestJob.created_at, locale)}</span> : null}
                        </div>
                        {latestJob?.status === 'processing' ? (
                            <div className="mt-2 flex items-center gap-2">
                                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100">
                                    <div className="h-full rounded-full bg-blue-500" style={{ width: `${latestJob.progress || 0}%` }} />
                                </div>
                                <span className="text-[11px] font-medium tabular-nums text-blue-600">{latestJob.progress || 0}%</span>
                            </div>
                        ) : null}
                        {latestJob?.error_message ? (
                            <p className="mt-2 line-clamp-2 text-xs leading-5 text-red-600">{latestJob.error_message}</p>
                        ) : null}
                    </div>
                </ActionPanel>

                <ActionPanel title={zh ? '项目' : 'Project'}>
                    <div className="space-y-2 text-xs text-gray-500">
                        <div className="flex items-center justify-between gap-3">
                            <span>{zh ? '语言' : 'Language'}</span>
                            <Tag label={project.language || t('common.notAvailable')} variant="language" value={project.language || undefined} />
                        </div>
                        <div className="flex items-center justify-between gap-3">
                            <span>{zh ? '来源' : 'Source'}</span>
                            <span className="truncate text-gray-900">{project.source_type === 'git_url' ? (zh ? 'Git 仓库' : 'Git repository') : (zh ? 'ZIP 上传' : 'ZIP upload')}</span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                            <span>{zh ? '可见性' : 'Visibility'}</span>
                            <span className="text-gray-900">{project.visibility === 'private' ? (zh ? '私有' : 'Private') : (zh ? '公开' : 'Public')}</span>
                        </div>
                    </div>
                </ActionPanel>
            </aside>

            <UploadDialog
                projectId={projectId}
                open={uploadDialogOpen}
                onOpenChange={setUploadDialogOpen}
            />
        </div>
    )
}
