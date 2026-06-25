'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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
    Network,
    ExternalLink,
    MessageSquare,
    Send,
    Square,
    FileCode,
} from 'lucide-react'
import { toast } from 'sonner'
import { ApiError, api, type ArtifactProductStatusItem, type Job, type SourceUnchangedConflict, type QASource } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { cn, formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { UploadDialog } from './upload/upload-dialog'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { extractMarkdownHeadings, type MarkdownHeading } from '@/components/doc-collection/markdown-headings'
import { extractDiagramBlocks } from '@/components/doc-collection/markdown-diagrams'
import { useTaskStore, type QAMessage } from '@/stores/useTaskStore'
import { EmptyState } from '@/components/hf/EmptyState'
import { Tag } from '@/components/hf/Tag'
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
            return <Clock3 className="h-4 w-4 text-neutral-500" />
    }
}

function StatCard({ icon, label, value, color }: {
    icon: React.ReactNode
    label: string
    value: number
    color: string
}) {
    return (
        <div className="flex items-center gap-3 rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
            <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-black/[0.06]', color)}>
                {icon}
            </div>
            <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">{label}</p>
                <p className="text-xl font-bold tabular-nums text-neutral-950">{value}</p>
            </div>
        </div>
    )
}

function SectionHeader({
    icon,
    title,
    action,
}: {
    icon: ReactNode
    title: ReactNode
    action?: ReactNode
}) {
    return (
        <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
                <span className="text-neutral-400">{icon}</span>
                <h2 className="truncate text-sm font-semibold text-neutral-950">{title}</h2>
            </div>
            {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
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

function jobStatusClass(status: string) {
    switch (status) {
        case 'success':
            return 'border-emerald-200 bg-emerald-50 text-emerald-700'
        case 'failed':
        case 'timeout':
            return 'border-red-200 bg-red-50 text-red-700'
        case 'processing':
            return 'border-sky-200 bg-sky-50 text-sky-700'
        default:
            return 'border-neutral-200 bg-neutral-50 text-neutral-700'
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
    locale,
    onProfileRerun,
}: {
    projectId: string
    items: ArtifactProductStatusItem[]
    loading: boolean
    locale: string
    onProfileRerun?: () => void
}) {
    const queryClient = useQueryClient()
    const zh = locale === 'zh'

    const layoutMutation = useMutation({
        mutationFn: () => api.graph.rebuildLayout(projectId),
        onSuccess: (resp) => {
            queryClient.invalidateQueries({ queryKey: ['artifact-product-status', projectId] })
            toast.success(resp.status === 'already_running'
                ? (zh ? '知识图谱布局已在生成中' : 'Knowledge graph layout is already generating')
                : (zh ? '知识图谱布局重建已触发' : 'Knowledge graph layout rebuild started'))
        },
        onError: (err) => {
            toast.error(err instanceof Error ? err.message : (zh ? '知识图谱重跑失败' : 'Failed to rerun knowledge graph'))
        },
    })

    const trackMutation = useMutation({
        mutationFn: (track: string) => api.artifacts.rerunTrack(projectId, track),
        onSuccess: (_data, track) => {
            queryClient.invalidateQueries({ queryKey: ['artifact-product-status', projectId] })
            if (track === 'profile') {
                onProfileRerun?.()
            }
            toast.success(zh ? `${trackProductLabel(track, locale)} 重跑已触发` : `${trackProductLabel(track, locale)} rerun started`)
        },
        onError: (err, track) => {
            if (err instanceof ApiError && err.status === 409) {
                toast.info(zh ? `${trackProductLabel(track, locale)} 已在生成中` : `${trackProductLabel(track, locale)} is already generating`)
            } else {
                toast.error(err instanceof Error ? err.message : (zh ? '重跑触发失败' : 'Failed to start rerun'))
            }
        },
    })

    if (loading) {
        return (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                    <Skeleton key={index} className="h-[132px] rounded-xl" />
                ))}
            </div>
        )
    }

    return (
        <section>
            <SectionHeader icon={<ListTree className="h-4 w-4" />} title={zh ? '产物状态' : 'Artifact status'} />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {items.map((item) => {
                    const isGraph = item.key === 'knowledge_graph'
                    const isPending = isGraph
                        ? layoutMutation.isPending
                        : trackMutation.isPending && trackMutation.variables === item.track
                    const disabled = isPending || !item.can_rerun
                    return (
                        <div key={item.key} className={cn('flex min-h-[132px] flex-col justify-between rounded-xl border p-3.5 shadow-sm', productStatusClass(item.status))}>
                            <div className="min-w-0 space-y-2">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex min-w-0 items-center gap-2">
                                        <ProductStatusIcon status={item.status} />
                                        <span className="truncate text-sm font-semibold">{item.label}</span>
                                    </div>
                                    <Badge variant="outline" className="shrink-0 border-current bg-white/75 text-[11px]">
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
                                className="mt-3 h-8 justify-center gap-1.5 rounded-full border-black/[0.08] bg-white/75 hover:bg-white"
                            >
                                {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                                {zh ? '重跑' : 'Rerun'}
                            </Button>
                        </div>
                    )
                })}
            </div>
        </section>
    )
}

function trackProductLabel(track: string, locale: string) {
    const zh = locale === 'zh'
    switch (track) {
        case 'profile':
            return 'Profile Card'
        case 'lexicon':
            return zh ? '术语册' : 'Lexicon'
        case 'diagram':
            return zh ? '架构图' : 'Diagram'
        default:
            return track
    }
}

function shortVersion(value?: string) {
    if (!value) return '-'
    return value.length > 12 ? value.slice(0, 12) : value
}

// 页内问答面板（task 202606220232 FE1）。
// 直接复用全局 unified QA runner（useTaskStore.startQATask → /graph/qa SSE），
// 不新建 QA 后端：store 是全局单例、按 projectId 取最近一条 qa 任务，与
// /codesets/[id]/qa 页共享同一会话流（在画像页提问后切到 QA 页也能看到）。
// 答案里的 `file:line` 经 MarkdownView 的 fileLinkBase linkify 成跳转文件查看器的内链。
function ProfileQaPanel({
    projectId,
    locale,
    fileLinkBase,
    className,
}: {
    projectId: string
    locale: string
    fileLinkBase?: string
    className?: string
}) {
    const zh = locale === 'zh'
    const [question, setQuestion] = useState('')
    const listRef = useRef<HTMLDivElement | null>(null)

    const tasks = useTaskStore((s) => s.tasks)
    const startQATask = useTaskStore((s) => s.startQATask)
    const cancelTask = useTaskStore((s) => s.cancelTask)

    const activeTask = useMemo(() => {
        return Object.values(tasks)
            .filter((t) => t.type === 'qa' && t.projectId === projectId)
            .sort((a, b) => b.createdAt - a.createdAt)[0] || null
    }, [tasks, projectId])

    const messages: QAMessage[] = activeTask?.messages || []
    const isLoading = activeTask?.status === 'running'

    // 新消息进来时把内部滚动容器拉到底，绝不用 scrollIntoView（会牵动外层页面滚动）。
    useEffect(() => {
        const el = listRef.current
        if (el) el.scrollTop = el.scrollHeight
    }, [messages])

    const handleAsk = (q?: string) => {
        const text = (q ?? question).trim()
        if (!text || isLoading) return
        const history = messages
            .filter((m) => m.content && !m.loading && !m.error)
            .map((m) => ({ role: m.role, content: m.content }))
        const existing = messages.filter((m) => !m.loading)
        startQATask(projectId, text, history, existing)
        setQuestion('')
    }

    const handleCancel = () => {
        if (activeTask) cancelTask(activeTask.id)
    }

    return (
        <div className={cn('flex min-h-0 flex-col', className)}>
            <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-auto px-2 py-2">
                {messages.length === 0 ? (
                    <div className="space-y-2 px-1 py-2 text-xs text-muted-foreground">
                        <p>{zh ? '就这个项目提问，答案会基于代码图谱检索，引用可点跳到源码。' : 'Ask about this project. Answers retrieve from the code graph; citations link to source.'}</p>
                        <div className="flex flex-wrap gap-1.5">
                            {(zh
                                ? ['这个项目的入口在哪里？', '核心模块有哪些？']
                                : ['Where is the entry point?', 'What are the core modules?']
                            ).map((q) => (
                                <button
                                    key={q}
                                    type="button"
                                    onClick={() => handleAsk(q)}
                                    className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                >
                                    {q}
                                </button>
                            ))}
                        </div>
                    </div>
                ) : (
                    messages.map((m) =>
                        m.role === 'user' ? (
                            <div key={m.id} className="flex justify-end">
                                <div className="max-w-[88%] rounded-2xl rounded-br-md bg-foreground px-3 py-1.5 text-xs text-background">
                                    {m.content}
                                </div>
                            </div>
                        ) : (
                            <div key={m.id} className="flex flex-col gap-1.5">
                                {m.loading && !m.content && (
                                    <div className="inline-flex items-center gap-2 self-start rounded-full border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground">
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        {m.thinking || (zh ? '分析中...' : 'Analyzing...')}
                                    </div>
                                )}
                                {m.content && (
                                    <div className="rounded-2xl rounded-bl-md border border-border bg-background px-3 py-2">
                                        <MarkdownView markdown={m.content} compact fileLinkBase={fileLinkBase} />
                                    </div>
                                )}
                                {Array.isArray(m.sources) && m.sources.length > 0 && fileLinkBase && (
                                    <div className="space-y-1">
                                        {(m.sources as QASource[]).slice(0, 6).map((s, i) => (
                                            <Link
                                                key={i}
                                                href={`${fileLinkBase}?path=${encodeURIComponent(s.file)}&line=${s.start_line || 1}`}
                                                className="flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                            >
                                                <FileCode className="h-3 w-3 shrink-0" />
                                                <span className="truncate font-medium">{s.name}</span>
                                                {s.file && (
                                                    <span className="ml-auto shrink-0 truncate font-mono text-[10px] opacity-70">
                                                        {s.file.split('/').pop()}
                                                        {s.start_line ? `:${s.start_line}` : ''}
                                                    </span>
                                                )}
                                            </Link>
                                        ))}
                                    </div>
                                )}
                                {m.error && (
                                    <p className="self-start rounded-md border border-destructive/30 bg-destructive/5 px-2 py-1 text-[11px] text-destructive">
                                        {m.error}
                                    </p>
                                )}
                            </div>
                        ),
                    )
                )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5 border-t border-border px-2 py-2">
                <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAsk() } }}
                    placeholder={zh ? '就本项目提问...' : 'Ask about this project...'}
                    disabled={isLoading}
                    className="h-8 min-w-0 flex-1 rounded-full border border-border bg-background px-3 text-xs outline-none transition-shadow placeholder:text-muted-foreground/70 focus:ring-2 focus:ring-ring/20 disabled:opacity-60"
                />
                {isLoading ? (
                    <Button type="button" onClick={handleCancel} variant="outline" size="icon" className="h-8 w-8 shrink-0 rounded-full border-destructive/30 text-destructive hover:bg-destructive/5">
                        <Square className="h-3.5 w-3.5" />
                    </Button>
                ) : (
                    <Button type="button" onClick={() => handleAsk()} disabled={!question.trim()} size="icon" className="h-8 w-8 shrink-0 rounded-full">
                        <Send className="h-3.5 w-3.5" />
                    </Button>
                )}
            </div>
        </div>
    )
}

function ProfileCardReader({ markdown, locale, projectId, fileLinkBase }: { markdown: string; locale: string; projectId: string; fileLinkBase?: string }) {
    const headings = useMemo(() => extractMarkdownHeadings(markdown, PROFILE_HEADING_PREFIX), [markdown])
    const outlineTree = useMemo(() => buildOutlineTree(headings), [headings])
    // 图索引（task FE2）：扫描渲染成图形的 fenced 块，按 DOM 顺序对齐做跳转。
    const diagrams = useMemo(() => extractDiagramBlocks(markdown), [markdown])
    const [collapsedHeadingIds, setCollapsedHeadingIds] = useState<Set<string>>(() => new Set())
    const [outlineCollapsed, setOutlineCollapsed] = useState(false)
    const [auxCollapsed, setAuxCollapsed] = useState(false)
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
        setCollapsedHeadingIds(new Set())
        // 章节深链（task FE2）：URL hash 命中某个 heading id 时刷新/分享后定位到该章节，
        // 否则默认高亮首节。等一帧让内容布局完成再滚到目标。
        const hashId = typeof window !== 'undefined'
            ? decodeURIComponent(window.location.hash.replace(/^#/, ''))
            : ''
        const target = hashId ? headings.find((h) => h.id === hashId) : undefined
        if (target) {
            setActiveId(target.id)
            requestAnimationFrame(() => {
                const container = scrollContainerRef.current
                const element = document.getElementById(target.id)
                if (!container || !element) return
                const containerTop = container.getBoundingClientRect().top
                const targetTop = element.getBoundingClientRect().top
                container.scrollTo({ top: targetTop - containerTop + container.scrollTop - 16 })
            })
        } else {
            setActiveId(headings[0]?.id || '')
        }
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

    // 窄屏降级（task FE2）：mount 时若视口 < lg 默认收起右辅助面板，保留阅读区，
    // 用户可手动展开。桌面端保持展开。只在 mount 跑一次，避免与用户后续切换打架。
    useEffect(() => {
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
            setAuxCollapsed(true)
        }
    }, [])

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
        // 写回 URL hash 让该章节可分享/可刷新定位（task FE2），用 replaceState 不污染历史；
        // 不走原生 hash 跳转，避免与自定义滚动容器抢滚动。
        if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', `#${id}`)
        }
        if (window.innerWidth < 1024) {
            setOutlineCollapsed(true)
        }
    }

    // 图索引点击 → 按 DOM 顺序定位第 index 个 `.markdown-diagram-block` 并滚动到它（task FE2）。
    const scrollToDiagram = (index: number) => {
        const container = scrollContainerRef.current
        if (!container) return
        const nodes = container.querySelectorAll<HTMLElement>('.markdown-diagram-block')
        const target = nodes[index]
        if (!target) return
        const containerTop = container.getBoundingClientRect().top
        const targetTop = target.getBoundingClientRect().top
        container.scrollTo({
            top: targetTop - containerTop + container.scrollTop - 16,
            behavior: 'smooth',
        })
        if (window.innerWidth < 1024) {
            setAuxCollapsed(true)
        }
    }

    if (headings.length === 0) {
        return (
            <div ref={scrollContainerRef} className="max-h-[620px] overflow-auto py-5">
                <MarkdownView markdown={markdown} className={PROFILE_PROSE_CLASS} bodyStyle={profileBodyStyle} fileLinkBase={fileLinkBase} />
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
                    fileLinkBase={fileLinkBase}
                />
            </div>

            {/* 右辅助面板（task FE2）：图索引 + 页内问答。窄屏堆叠在下方、可折叠、内部独立滚动。 */}
            <aside
                className={cn(
                    'flex shrink-0 flex-col border-t border-border bg-muted/10 lg:max-h-none lg:border-t-0 lg:border-l',
                    auxCollapsed ? 'lg:w-12' : 'max-h-[45vh] lg:w-80'
                )}
            >
                <div
                    className={cn(
                        'flex h-11 shrink-0 items-center border-b border-border px-3',
                        auxCollapsed ? 'justify-center lg:px-0' : 'justify-between'
                    )}
                >
                    {!auxCollapsed && (
                        <div className="flex min-w-0 items-center gap-2">
                            <MessageSquare className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <span className="truncate text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                {locale === 'zh' ? '问答 / 图索引' : 'Q&A / Diagrams'}
                            </span>
                        </div>
                    )}
                    <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        title={auxCollapsed
                            ? (locale === 'zh' ? '展开辅助面板' : 'Expand panel')
                            : (locale === 'zh' ? '收起辅助面板' : 'Collapse panel')}
                        className="h-8 w-8 shrink-0"
                        onClick={() => setAuxCollapsed((prev) => !prev)}
                    >
                        {auxCollapsed ? <ChevronsLeft className="h-4 w-4" /> : <ChevronsRight className="h-4 w-4" />}
                    </Button>
                </div>

                {!auxCollapsed && (
                    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                        {diagrams.length > 0 && (
                            <div className="shrink-0 border-b border-border">
                                <div className="flex items-center justify-between gap-2 px-3 py-2">
                                    <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                        <Network className="h-3.5 w-3.5" />
                                        {locale === 'zh' ? '图索引' : 'Diagrams'} ({diagrams.length})
                                    </span>
                                    <Link
                                        href={`/codesets/${projectId}/graph`}
                                        title={locale === 'zh' ? '在知识图谱中打开' : 'Open in knowledge graph'}
                                        className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                    >
                                        <ExternalLink className="h-3 w-3" />
                                        {locale === 'zh' ? '在图谱中打开' : 'Open in graph'}
                                    </Link>
                                </div>
                                <div className="max-h-40 overflow-auto px-2 pb-2">
                                    {diagrams.map((d) => (
                                        <button
                                            key={d.index}
                                            type="button"
                                            onClick={() => scrollToDiagram(d.index)}
                                            className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                        >
                                            <span className="min-w-0 flex-1 truncate">
                                                {d.title || `${locale === 'zh' ? '图' : 'Figure'} ${d.index + 1}`}
                                            </span>
                                            <span className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground/80">
                                                {d.engine}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                        <ProfileQaPanel
                            projectId={projectId}
                            locale={locale}
                            fileLinkBase={fileLinkBase}
                            className="min-h-[200px] flex-1"
                        />
                    </div>
                )}
            </aside>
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
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive">
                {t('projectOverview.notFound')}
            </div>
        )
    }

    const hasAnalysis = stats.success > 0
    const visibilityLabel = project.visibility === 'private'
        ? (locale === 'zh' ? '私有' : 'Private')
        : (locale === 'zh' ? '公开' : 'Public')
    const sourceLabel = project.source_type === 'git_url'
        ? (locale === 'zh' ? 'Git 仓库' : 'Git repository')
        : (locale === 'zh' ? 'ZIP 上传' : 'ZIP upload')

    return (
        <div className="space-y-5 pb-8">
            <section className="rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
                                {t('projectOverview.kicker')}
                            </span>
                            <Tag label={project.language || t('common.notAvailable')} variant="language" value={project.language || undefined} />
                            <Tag label={visibilityLabel} variant="neutral" />
                            <Tag label={sourceLabel} variant="neutral" />
                        </div>
                        <p className="max-w-3xl text-sm leading-6 text-neutral-500">
                            {project.description || t('projectOverview.noDescription')}
                        </p>
                        <p className="text-xs text-neutral-400">
                            {t('projectOverview.runAnalysisDesc', { language: project.language || t('common.notAvailable') })}
                        </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <div className="relative">
                            <div className="flex">
                                <Button
                                    size="sm"
                                    onClick={handleAnalyze}
                                    isLoading={analyzeMutation.isPending}
                                    className="rounded-l-full rounded-r-none px-3.5"
                                >
                                    <Play className="mr-1.5 h-3.5 w-3.5" />
                                    {t('projectOverview.triggerJob')}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="rounded-l-none rounded-r-full border-l-0 border-black/[0.08] bg-white px-2.5 hover:bg-neutral-50"
                                    onClick={() => setShowAnalysisOptions(!showAnalysisOptions)}
                                >
                                    <ChevronDown className="h-3.5 w-3.5" />
                                </Button>
                            </div>

                            {/* Analysis options dropdown */}
                            {showAnalysisOptions && (
                                <div className="absolute right-0 top-full z-10 mt-2 w-64 rounded-xl border border-black/[0.08] bg-white p-3 shadow-lg">
                                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                                        {locale === 'zh' ? '分析选项' : 'Analysis Options'}
                                    </p>
                                    {project.language === 'go' && (
                                        <div className="space-y-2.5">
                                            <div>
                                                <label className="mb-1 block text-xs text-neutral-500">
                                                    {locale === 'zh' ? '算法' : 'Algorithm'}
                                                </label>
                                                <select
                                                    value={algorithm}
                                                    onChange={(e) => setAlgorithm(e.target.value)}
                                                    className="h-8 w-full rounded-md border border-black/[0.08] bg-white px-2.5 text-xs text-neutral-950"
                                                >
                                                    <option value="cha">CHA</option>
                                                    <option value="rta">RTA</option>
                                                    <option value="static">Static</option>
                                                    <option value="vta">VTA (highest precision)</option>
                                                </select>
                                            </div>
                                            <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-950">
                                                <input
                                                    type="checkbox"
                                                    checked={filterStdlib}
                                                    onChange={(e) => setFilterStdlib(e.target.checked)}
                                                    className="h-3.5 w-3.5 rounded border-black/[0.16]"
                                                />
                                                {locale === 'zh' ? '过滤标准库' : 'Filter stdlib'}
                                            </label>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        <Button size="sm" variant="outline" onClick={() => setUploadDialogOpen(true)} className="gap-1.5 rounded-full border-black/[0.08] bg-white px-3.5 hover:bg-neutral-50">
                            <UploadCloud className="h-3.5 w-3.5" />
                            {t('projectOverview.uploadSource')}
                        </Button>
                    </div>
                </div>
            </section>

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
                locale={locale}
                onProfileRerun={() => queryClient.invalidateQueries({ queryKey: ['space-profile-card', projectId, locale] })}
            />

            {hasAnalysis && (
                <div>
                    <SectionHeader
                        icon={<Library className="h-4 w-4" />}
                        title={locale === 'zh' ? '项目画像' : 'Profile'}
                        action={
                            <>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => profileCardMutation.mutate()}
                                    disabled={profileCardMutation.isPending || profileCard?.status?.status === 'generating'}
                                    className="h-8 gap-1.5 rounded-full border-black/[0.08] bg-white px-3.5 hover:bg-neutral-50"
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
                                    className="inline-flex h-8 items-center rounded-full border border-black/[0.08] bg-white px-3 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-neutral-950"
                                >
                                    Space
                                </Link>
                            </>
                        }
                    />
                    <Card className="overflow-hidden border-black/[0.07] bg-white shadow-sm">
                        <CardContent className={profileCard?.found && profileCard.content?.content ? 'p-0' : 'p-5'}>
                            {profileCard?.found && profileCard.content?.content ? (
                                <ProfileCardReader markdown={profileCard.content.content} locale={locale} projectId={projectId} fileLinkBase={`/codesets/${projectId}/files`} />
                            ) : (
                                <div className="flex flex-col gap-2 text-sm text-neutral-500">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Tag label={profileCard?.status?.status || 'missing'} variant="neutral" />
                                        {profileCard?.status?.last_phase && <Tag label={profileCard.status.last_phase} variant="neutral" />}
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
                <SectionHeader
                    icon={<Activity className="h-4 w-4" />}
                    title={t('projectOverview.timeline')}
                    action={stats.latest ? (
                        <span className={cn('inline-flex h-6 items-center rounded-full border px-2.5 text-xs font-medium', jobStatusClass(stats.latest.status))}>
                            {locale === 'zh' ? '最新' : 'Latest'}: {stats.latest.status}
                        </span>
                    ) : null}
                />

                <Card className="overflow-hidden border-black/[0.07] bg-white shadow-sm">
                    <CardContent className="p-0">
                        {jobsLoading ? (
                            <div className="divide-y divide-black/[0.06]">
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
                            <EmptyState
                                icon={<CircleDot className="h-8 w-8" />}
                                title={t('projectOverview.noJobs')}
                                action={
                                    <Button size="sm" variant="outline" className="rounded-full border-black/[0.08] bg-white px-3.5 hover:bg-neutral-50" onClick={() => setUploadDialogOpen(true)}>
                                        <UploadCloud className="mr-1.5 h-3.5 w-3.5" />
                                        {t('projectOverview.uploadSource')}
                                    </Button>
                                }
                                className="rounded-none border-0 bg-neutral-50/60 py-10"
                            />
                        ) : (
                            <div className="divide-y divide-black/[0.06]">
                                {jobs.map((job: Job) => (
                                    <div key={job.id} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-neutral-50/70">
                                        {/* Timeline node */}
                                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/[0.08] bg-white">
                                            {getStatusIcon(job.status)}
                                        </div>

                                        {/* Job info */}
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className={cn('inline-flex h-5 items-center rounded-full border px-2 text-[11px] font-semibold', jobStatusClass(job.status))}>
                                                    {job.status}
                                                </span>
                                                <Tag label={job.language} variant="language" value={job.language} className="h-5 uppercase" />
                                                <span className="font-mono text-[11px] text-neutral-400">
                                                    {job.id.slice(0, 8)}
                                                </span>
                                            </div>
                                            {job.status === 'processing' && (
                                                <div className="mt-1.5 flex items-center gap-2">
                                                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-100">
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
                                                <p className="mt-1 max-w-md truncate text-xs text-destructive">{job.error_message}</p>
                                            )}
                                        </div>

                                        {/* Timestamp */}
                                        <span className="shrink-0 whitespace-nowrap text-[11px] text-neutral-400">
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
