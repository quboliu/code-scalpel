'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import {
    ChevronDown,
    ChevronRight,
    Code2,
    FileText,
    FolderTree,
    Library,
    ListTree,
    Loader2,
    PanelLeftClose,
    PanelLeftOpen,
    PanelRightClose,
    PanelRightOpen,
    WandSparkles,
    X,
} from 'lucide-react'
import { toast } from 'sonner'

import { ApiError, api, type FileNode } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tag } from '@/components/hf/Tag'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { extractMarkdownHeadings, type MarkdownHeading } from '@/components/doc-collection/markdown-headings'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import {
    CodeMirrorViewer,
    collectAllFilePaths,
    FileIcon,
    FILE_BROWSER_THEME_VARS,
    resolveRelativePath,
} from '@/components/file-browser'

const PROFILE_PROSE_CLASS = 'profile-card-markdown markdown-fullwidth prose prose-sm dark:prose-invert max-w-none prose-pre:bg-muted prose-pre:text-foreground'
const PROFILE_HEADING_PREFIX = 'profile-card-heading-'

interface OutlineNode extends MarkdownHeading {
    children: OutlineNode[]
}

type SourcePreviewTarget = {
    path: string
    requestedPath?: string
    line?: number
    column?: number
    placement?: SourcePreviewPlacement
}

type SourcePreviewPlacement = {
    left: number
    top: number
    width: number
    height: number
}

const PROFILE_SOURCE_PREVIEW_THEME = {
    ...FILE_BROWSER_THEME_VARS,
    '--cm-fg': '#d8dee9',
    '--cm-comment': '#7f8ea3',
    '--cm-keyword': '#82aaff',
    '--cm-string': '#c3e88d',
    '--cm-number': '#f78c6c',
    '--cm-func': '#c792ea',
    '--cm-type': '#89ddff',
    '--cm-prop': '#80cbc4',
    '--cm-punc': '#a6accd',
} as CSSProperties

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

function sortFileNodes(nodes: FileNode[] | undefined) {
    return [...(nodes || [])].sort((a, b) => {
        if (a.type !== b.type) return a.type === 'dir' ? -1 : 1
        return a.name.localeCompare(b.name)
    })
}

function fileLeaf(path: string) {
    return path.split('/').filter(Boolean).pop() || path
}

function isUuidSegment(segment: string) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment)
}

function readableProfilePath(path?: string) {
    const fallback = 'profile/project-profile.md'
    if (!path) return fallback
    const parts = path.replace(/^\/+/, '').split('/').filter(Boolean)
    if (parts.length >= 3 && parts[0] === 'artifacts' && isUuidSegment(parts[1])) {
        return parts.slice(2).join('/') || fallback
    }
    const uuidIndex = parts.findIndex(isUuidSegment)
    if (uuidIndex >= 0) {
        const readable = parts.filter((_, index) => index !== uuidIndex).join('/')
        return readable || fallback
    }
    return parts.join('/') || fallback
}

function resolveProfileSourcePath(path: string, knownPaths: Set<string>) {
    const normalized = path.trim().replace(/^\/+/, '')
    if (!normalized || knownPaths.size === 0) return normalized
    return resolveRelativePath(normalized, knownPaths) || normalized
}

function clampNumber(value: number, min: number, max: number) {
    return Math.min(Math.max(value, min), max)
}

function buildSourcePreviewPlacement({
    anchor,
    markdownBody,
    scrollContainer,
}: {
    anchor?: HTMLElement | null
    markdownBody?: HTMLElement | null
    scrollContainer?: HTMLElement | null
}): SourcePreviewPlacement | undefined {
    if (typeof window === 'undefined') return undefined

    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight
    const margin = 18
    const bodyRect = markdownBody?.getBoundingClientRect()
    const scrollRect = scrollContainer?.getBoundingClientRect()
    const anchorRect = anchor?.getBoundingClientRect()
    const maxViewportWidth = Math.max(280, viewportWidth - margin * 2)
    const width = clampNumber(bodyRect?.width || Math.min(720, maxViewportWidth), 280, maxViewportWidth)
    const left = clampNumber(bodyRect?.left ?? margin, margin, Math.max(margin, viewportWidth - width - margin))
    const naturalHeight = Math.round(width * 0.75)
    const maxViewportHeight = Math.max(260, viewportHeight - margin * 2)
    let height = clampNumber(naturalHeight, 260, Math.min(720, maxViewportHeight))
    let top = anchorRect ? anchorRect.bottom + 4 : (scrollRect?.top ?? 88) + 14

    const availableBelow = viewportHeight - top - margin
    if (availableBelow < height) {
        if (availableBelow >= 220) {
            height = availableBelow
        } else {
            top = Math.max(margin, viewportHeight - height - margin)
        }
    }

    return {
        left,
        top: Math.max(margin, top),
        width,
        height,
    }
}

function ProfileSourceTreeNode({ node, depth, onOpenFile }: { node: FileNode; depth: number; onOpenFile: (target: SourcePreviewTarget) => void }) {
    const [expanded, setExpanded] = useState(depth < 2)
    const paddingLeft = depth * 16 + 8
    if (node.type === 'dir') {
        return (
            <div>
                <button
                    type="button"
                    className="flex w-full items-center gap-1.5 py-[3px] text-left text-[13px] leading-[22px] text-[var(--fb-text)] transition-colors outline-none hover:bg-[var(--fb-bg-hover)]"
                    style={{ paddingLeft }}
                    onClick={() => setExpanded((current) => !current)}
                >
                    {expanded ? <ChevronDown className="h-4 w-4 shrink-0 opacity-70" /> : <ChevronRight className="h-4 w-4 shrink-0 opacity-70" />}
                    <FileIcon name={node.name} isDir isOpen={expanded} className="h-4 w-4 shrink-0" />
                    <span className="truncate">{node.name || '/'}</span>
                </button>
                {expanded ? (
                    <div>
                        {sortFileNodes(node.children).map((child) => (
                            <ProfileSourceTreeNode key={`${child.type}:${child.path}`} node={child} depth={depth + 1} onOpenFile={onOpenFile} />
                        ))}
                    </div>
                ) : null}
            </div>
        )
    }

    return (
        <button
            type="button"
            className="flex w-full items-center gap-1.5 py-[3px] text-left text-[13px] leading-[22px] text-[var(--fb-text)] transition-colors outline-none hover:bg-[var(--fb-bg-hover)]"
            style={{ paddingLeft }}
            title={node.path}
            onClick={() => onOpenFile({ path: node.path })}
        >
            <span className="w-4 shrink-0" />
            <FileIcon name={node.name} className="h-4 w-4 shrink-0" />
            <span className="truncate">{node.name}</span>
        </button>
    )
}

function ProfilePaneHeader({
    icon: Icon,
    title,
    meta,
    side,
    onCollapse,
}: {
    icon: typeof ListTree
    title: string
    meta?: string | number
    side: 'left' | 'right'
    onCollapse: () => void
}) {
    const CollapseIcon = side === 'left' ? PanelLeftClose : PanelRightClose

    return (
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-[var(--fb-border)] px-3">
            <div className="flex min-w-0 items-center gap-2">
                <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--fb-text-muted)]" strokeWidth={1.8} />
                <span className="truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--fb-text-heading)]">{title}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
                {meta ? <span className="text-[10px] text-[var(--fb-text-muted)]">{meta}</span> : null}
                <button
                    type="button"
                    onClick={onCollapse}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--fb-text-muted)] transition-colors hover:bg-[var(--fb-bg-hover)] hover:text-[var(--fb-text-heading)]"
                    aria-label={side === 'left' ? 'Collapse outline' : 'Collapse source files'}
                    title={side === 'left' ? 'Collapse outline' : 'Collapse source files'}
                >
                    <CollapseIcon className="h-3.5 w-3.5" strokeWidth={1.8} />
                </button>
            </div>
        </div>
    )
}

function ProfileCollapsedRail({
    side,
    title,
    icon: Icon,
    onOpen,
}: {
    side: 'left' | 'right'
    title: string
    icon: typeof ListTree
    onOpen: () => void
}) {
    const OpenIcon = side === 'left' ? PanelLeftOpen : PanelRightOpen
    return (
        <aside
            className={cn(
                'hidden min-h-0 bg-white lg:flex lg:flex-col lg:items-center',
                side === 'left' ? 'border-r border-[var(--fb-border)]' : 'border-l border-[var(--fb-border)]',
            )}
        >
            <div className="flex h-11 w-full items-center justify-center border-b border-[var(--fb-border)]">
                <button
                    type="button"
                    onClick={onOpen}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--fb-text-muted)] transition-colors hover:bg-[var(--fb-bg-hover)] hover:text-[var(--fb-text-heading)]"
                    aria-label={`Open ${title}`}
                    title={`Open ${title}`}
                >
                    <OpenIcon className="h-3.5 w-3.5" strokeWidth={1.8} />
                </button>
            </div>
            <div className="mt-3 flex flex-col items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--fb-text-muted)]">
                <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                <span className="[writing-mode:vertical-rl]">{title}</span>
            </div>
        </aside>
    )
}

function ProfileDocumentHeader({ path }: { path?: string }) {
    const displayPath = readableProfilePath(path)
    return (
        <header className="flex h-11 shrink-0 items-center border-b border-[var(--fb-border)] bg-white px-5 lg:px-8">
            <div className="mx-auto flex w-full max-w-[820px] min-w-0 items-center gap-2 text-[13px] text-gray-500">
                <FileText className="h-3.5 w-3.5 shrink-0 text-gray-400" strokeWidth={1.8} />
                <span className="truncate font-mono text-[12px] text-gray-500" title={displayPath}>{displayPath}</span>
            </div>
        </header>
    )
}

function ProfileSourceRail({
    projectId,
    onOpenFile,
    onCollapse,
}: {
    projectId: string
    onOpenFile: (target: SourcePreviewTarget) => void
    onCollapse: () => void
}) {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    const { data: treeData, isLoading, error } = useQuery({
        queryKey: ['file-tree', projectId],
        queryFn: () => api.files.tree(projectId),
        staleTime: 10 * 60 * 1000,
    })

    return (
        <aside className="hidden min-h-0 overflow-hidden border-l border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] lg:flex lg:flex-col">
            <ProfilePaneHeader
                icon={FolderTree}
                title={zh ? '源码文件' : 'Source files'}
                meta={treeData ? `${treeData.total_files}F` : undefined}
                side="right"
                onCollapse={onCollapse}
            />
            <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {isLoading ? (
                    <div className="space-y-2 px-3 py-3">
                        {Array.from({ length: 12 }).map((_, index) => <Skeleton key={index} className="h-5 rounded-md" />)}
                    </div>
                ) : error ? (
                    <p className="px-3 py-4 text-[13px] leading-5 text-red-500">{zh ? '源码树加载失败。' : 'Failed to load source tree.'}</p>
                ) : treeData?.root ? (
                    sortFileNodes(treeData.root.children).map((node) => (
                        <ProfileSourceTreeNode key={`${node.type}:${node.path}`} node={node} depth={0} onOpenFile={onOpenFile} />
                    ))
                ) : (
                    <p className="px-3 py-4 text-[12px] leading-5 text-[var(--fb-text-muted)]">{zh ? '暂无源码树。' : 'No source tree.'}</p>
                )}
            </nav>
        </aside>
    )
}

function ProfileSourcePreviewPopover({
    projectId,
    target,
    onClose,
    onOpenFile,
}: {
    projectId: string
    target: SourcePreviewTarget | null
    onClose: () => void
    onOpenFile: (target: SourcePreviewTarget) => void
}) {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    const filePath = target?.path || ''
    const { data: contentData, isLoading, error, refetch } = useQuery({
        queryKey: ['profile-source-preview', projectId, filePath],
        queryFn: () => api.files.content(projectId, filePath),
        enabled: !!filePath,
        staleTime: 5 * 60 * 1000,
    })
    const { data: declarationsData } = useQuery({
        queryKey: ['profile-source-preview-declarations', projectId, filePath],
        queryFn: () => api.graph.analysis.fileDeclarations(projectId, filePath),
        enabled: !!filePath && !!contentData && !contentData.is_binary,
        staleTime: 5 * 60 * 1000,
    })
    useEffect(() => {
        if (!target) return
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [onClose, target])

    if (!target) return null

    const fileName = contentData?.name || fileLeaf(filePath)
    const languageLabel = (contentData?.extension || fileName.split('.').pop() || 'text').replace(/^\./, '') || 'text'
    const popoverStyle = target.placement
        ? ({
            ...PROFILE_SOURCE_PREVIEW_THEME,
            left: target.placement.left,
            top: target.placement.top,
            width: target.placement.width,
            height: target.placement.height,
        } as CSSProperties)
        : ({
            ...PROFILE_SOURCE_PREVIEW_THEME,
            left: '50%',
            top: 104,
            width: 'min(720px, calc(100vw - 36px))',
            height: 'min(540px, calc(100vh - 122px))',
            transform: 'translateX(-50%)',
        } as CSSProperties)

    return (
        <div className="pointer-events-none fixed inset-0 z-50">
            <section
                role="dialog"
                aria-modal="false"
                aria-labelledby="profile-source-preview-title"
                className="profile-source-preview dark pointer-events-auto fixed flex flex-col overflow-hidden rounded-lg border border-white/10 bg-[#252a33] text-slate-100 shadow-[0_24px_80px_rgba(15,23,42,0.42)]"
                style={popoverStyle}
            >
                <header className="flex h-10 shrink-0 items-center gap-3 border-b border-white/10 bg-[#222731] px-3">
                    <FileIcon name={fileName} className="h-4 w-4 shrink-0" />
                    <div className="min-w-0 flex-1">
                        <h2 id="profile-source-preview-title" className="truncate font-mono text-[12px] font-medium text-slate-300" title={filePath}>
                            {filePath}
                            {target.line ? `#L${target.line}` : ''}
                        </h2>
                        {target.requestedPath && target.requestedPath !== filePath ? (
                            <div className="truncate font-mono text-[10px] text-slate-500" title={target.requestedPath}>
                                {zh ? '由引用解析：' : 'Resolved from: '}{target.requestedPath}
                            </div>
                        ) : null}
                    </div>
                    <span className="rounded bg-white/8 px-2 py-0.5 font-mono text-[11px] text-slate-300">{languageLabel}</span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                        aria-label={zh ? '关闭源码预览' : 'Close source preview'}
                    >
                        <X className="h-4 w-4" />
                    </button>
                </header>

                <div className="min-h-0 flex-1 bg-[#252a33]">
                    {isLoading ? (
                        <div className="flex h-full items-center justify-center gap-2 text-[13px] text-slate-400">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            {zh ? '正在加载源码...' : 'Loading source...'}
                        </div>
                    ) : error ? (
                        <div className="flex h-full items-center justify-center px-6">
                            <div className="max-w-md rounded-md border border-red-400/25 bg-red-950/20 p-4 text-sm text-red-100">
                                <div className="font-semibold">{zh ? '源码加载失败' : 'Failed to load source'}</div>
                                <div className="mt-1 break-words font-mono text-xs text-red-200/80">{error instanceof Error ? error.message : String(error)}</div>
                                <Button type="button" variant="outline" size="sm" className="mt-3 h-8 rounded-md border-white/10 bg-white/10 text-slate-100 hover:bg-white/15" onClick={() => refetch()}>
                                    {zh ? '重试' : 'Retry'}
                                </Button>
                            </div>
                        </div>
                    ) : contentData?.is_binary ? (
                        <div className="flex h-full items-center justify-center px-6">
                            <div className="rounded-md border border-white/10 bg-white/5 p-5 text-center">
                                <Code2 className="mx-auto h-8 w-8 text-slate-500" />
                                <p className="mt-3 text-sm font-medium text-slate-200">{zh ? '二进制文件无法预览' : 'Binary file cannot be previewed'}</p>
                            </div>
                        </div>
                    ) : contentData ? (
                        <CodeMirrorViewer
                            content={contentData.content}
                            fileName={fileName}
                            extension={contentData.extension || ''}
                            targetLine={target?.line ?? null}
                            targetColumn={target?.column ?? null}
                            truncated={contentData.truncated}
                            locale={locale}
                            projectId={projectId}
                            declarations={declarationsData || undefined}
                            onGoToDefinition={(file, line, column) => onOpenFile({ path: file, line, column })}
                        />
                    ) : (
                        <div className="flex h-full items-center justify-center text-[13px] text-slate-400">
                            {zh ? '暂无源码内容。' : 'No source content.'}
                        </div>
                    )}
                </div>
            </section>
        </div>
    )
}

function ProfileCardReader({
    markdown,
    fileLinkBase,
    projectId,
    profilePath,
}: {
    markdown: string
    fileLinkBase: string
    projectId: string
    profilePath?: string
}) {
    const headings = useMemo(() => extractMarkdownHeadings(markdown, PROFILE_HEADING_PREFIX), [markdown])
    const outlineTree = useMemo(() => buildOutlineTree(headings), [headings])
    const [activeId, setActiveId] = useState('')
    const [outlineOpen, setOutlineOpen] = useState(true)
    const [sourceOpen, setSourceOpen] = useState(true)
    const [previewTarget, setPreviewTarget] = useState<SourcePreviewTarget | null>(null)
    const scrollContainerRef = useRef<HTMLDivElement | null>(null)
    const markdownBodyRef = useRef<HTMLDivElement | null>(null)
    const { data: treeData } = useQuery({
        queryKey: ['file-tree', projectId],
        queryFn: () => api.files.tree(projectId),
        staleTime: 10 * 60 * 1000,
    })
    const knownFilePaths = useMemo(() => {
        const paths = new Set<string>()
        if (treeData?.root) collectAllFilePaths(treeData.root, paths)
        return paths
    }, [treeData])

    const openSourcePreview = useCallback((target: SourcePreviewTarget, event?: MouseEvent<HTMLAnchorElement>) => {
        const resolvedPath = resolveProfileSourcePath(target.path, knownFilePaths)
        const placement = buildSourcePreviewPlacement({
            anchor: event?.currentTarget ?? null,
            markdownBody: markdownBodyRef.current,
            scrollContainer: scrollContainerRef.current,
        })
        setPreviewTarget((current) => {
            return {
                path: resolvedPath,
                requestedPath: target.requestedPath || (resolvedPath !== target.path ? target.path : undefined),
                line: target.line,
                column: target.column,
                placement: placement || target.placement || current?.placement,
            }
        })
    }, [knownFilePaths])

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

    const scrollToHeading = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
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
                                'relative block rounded-md px-2 py-1.5 leading-5 transition-colors',
                                node.depth <= 2 ? 'text-[13px] font-semibold' : 'text-[12px] font-medium',
                                isActive
                                    ? 'bg-gray-100/80 text-gray-950'
                                    : 'text-gray-500 hover:bg-gray-50 hover:text-gray-950',
                                branchActive && 'text-gray-700',
                            )}
                        >
                            {isActive ? <span className="absolute left-0 top-1.5 h-[calc(100%-12px)] w-0.5 rounded-full bg-gray-900" /> : null}
                            <span className="line-clamp-2">{node.text}</span>
                        </a>
                        {node.children.length > 0 ? renderOutlineNodes(node.children, depth + 1) : null}
                    </div>
                )
            })}
        </div>
    )

    const gridStyle = {
        '--profile-grid-cols': `${outlineOpen ? '260px' : '44px'} minmax(0, 1fr) ${sourceOpen ? '320px' : '44px'}`,
    } as CSSProperties

    return (
        <>
            <div
                className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)] overflow-hidden border-t border-[var(--fb-border)] bg-[var(--fb-bg)] lg:grid-cols-[var(--profile-grid-cols)]"
                style={{ ...FILE_BROWSER_THEME_VARS, ...gridStyle } as CSSProperties}
            >
                {outlineOpen ? (
                    <aside className="hidden min-h-0 border-r border-[var(--fb-border)] bg-white lg:flex lg:flex-col">
                        <ProfilePaneHeader icon={ListTree} title="Outline" side="left" onCollapse={() => setOutlineOpen(false)} />
                        <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2">
                            {outlineTree.length > 0 ? renderOutlineNodes(outlineTree) : (
                                <p className="px-2 py-2 text-xs text-gray-400">No outline</p>
                            )}
                        </nav>
                    </aside>
                ) : (
                    <ProfileCollapsedRail side="left" title="Outline" icon={ListTree} onOpen={() => setOutlineOpen(true)} />
                )}

                <section className="flex min-h-0 min-w-0 flex-col bg-white">
                    <ProfileDocumentHeader path={profilePath} />
                    <div ref={scrollContainerRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain bg-white">
                        <article className="mx-auto w-full max-w-[820px] px-5 py-6 lg:px-8">
                            <div ref={markdownBodyRef}>
                                <MarkdownView
                                    markdown={markdown}
                                    className={PROFILE_PROSE_CLASS}
                                    headingAnchors
                                    headingIdPrefix={PROFILE_HEADING_PREFIX}
                                    fileLinkBase={fileLinkBase}
                                    onFileReferenceClick={openSourcePreview}
                                />
                            </div>
                        </article>
                    </div>
                </section>

                {sourceOpen ? (
                    <ProfileSourceRail projectId={projectId} onOpenFile={openSourcePreview} onCollapse={() => setSourceOpen(false)} />
                ) : (
                    <ProfileCollapsedRail side="right" title="Source files" icon={FolderTree} onOpen={() => setSourceOpen(true)} />
                )}
            </div>
            <ProfileSourcePreviewPopover
                projectId={projectId}
                target={previewTarget}
                onClose={() => setPreviewTarget(null)}
                onOpenFile={openSourcePreview}
            />
        </>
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
        <div className="flex h-full min-h-0 items-center justify-center overflow-y-auto overscroll-contain border border-gray-100 bg-white px-6 py-12">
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
    const projectId = params.id as string
    const queryClient = useQueryClient()
    const zh = locale === 'zh'

    const { data: project, isLoading: projectLoading } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const { data: profileCard } = useQuery({
        queryKey: ['space-profile-card', projectId, locale],
        queryFn: () => api.space.profileCard(projectId, locale === 'zh' ? 'zh' : 'en'),
        staleTime: 60_000,
        refetchInterval: (query) => query.state.data?.status?.status === 'generating' ? 3000 : false,
    })

    const profileCardMutation = useMutation({
        mutationFn: () => api.artifacts.rerunTrack(projectId, 'profile'),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['space-profile-card', projectId, locale] })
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

    return (
        <div className="flex h-full min-h-0 flex-col overflow-hidden bg-white">
            {profileMarkdown ? (
                <ProfileCardReader
                    markdown={profileMarkdown}
                    fileLinkBase={`/codesets/${projectId}/files`}
                    projectId={projectId}
                    profilePath={profileCard?.content?.item.path || profileCard?.item?.path}
                />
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
        </div>
    )
}
