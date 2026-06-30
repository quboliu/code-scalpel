'use client'

import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode, type RefObject } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    ALargeSmall,
    AlignJustify,
    ArrowLeft,
    BookOpen,
    Check,
    ChevronsLeft,
    ChevronsRight,
    FileText,
    ListTree,
    Loader2,
    MoreHorizontal,
    PanelRight,
    Pencil,
    Rows3,
    Search,
    Sparkles,
    Tags,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, type DocumentItem } from '@/lib/api'
import { useI18n, type Locale } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import { cn } from '@/lib/utils'
import { TagInput } from '@/components/doc-collection/TagInput'
import { DocSideModules } from '@/components/doc-collection/DocSideModules'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { MarkdownOutline } from '@/components/doc-collection/MarkdownOutline'
import { extractMarkdownHeadings } from '@/components/doc-collection/markdown-headings'
import {
    findActiveMarkdownHeading,
    findMarkdownHeadingElement,
    scrollMarkdownHeadingIntoContainer,
} from '@/components/doc-collection/markdown-scroll-sync'
import type { MarkdownLineSpacing, MarkdownTypography } from '@/components/doc-collection/markdown-surface'
import { useAuthStore } from '@/stores/useAuthStore'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { Tag } from '@/components/hf/Tag'

const MarkdownSourceEditor = dynamic(
    () => import('@/components/doc-collection/MarkdownSourceEditor').then((m) => m.MarkdownSourceEditor),
    { ssr: false, loading: () => <CardSkeleton className="h-[70vh]" /> }
)

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'
type ViewMode = 'read' | 'edit'
type DocumentTypography = MarkdownTypography
type DocumentLineSpacing = MarkdownLineSpacing

interface DocumentReaderPreferences {
    typography: DocumentTypography
    lineSpacing: DocumentLineSpacing
    smallText: boolean
    fullWidth: boolean
}

const DOC_HEADING_PREFIX = 'doc-collection-heading-'
const DOC_READER_PREF_STORAGE_KEY = 'code-scalpel.doc-reader-preferences'
const DEFAULT_DOCUMENT_READER_PREFERENCES: DocumentReaderPreferences = {
    typography: 'default',
    lineSpacing: 'normal',
    smallText: false,
    fullWidth: false,
}

function readDocumentReaderPreferences(): DocumentReaderPreferences {
    if (typeof window === 'undefined') return DEFAULT_DOCUMENT_READER_PREFERENCES
    try {
        const raw = window.localStorage.getItem(DOC_READER_PREF_STORAGE_KEY)
        if (!raw) return DEFAULT_DOCUMENT_READER_PREFERENCES
        const parsed = JSON.parse(raw) as Partial<DocumentReaderPreferences>
        const typography: DocumentTypography = parsed.typography === 'serif' || parsed.typography === 'mono' ? parsed.typography : 'default'
        const lineSpacing: DocumentLineSpacing = parsed.lineSpacing === 'compact' || parsed.lineSpacing === 'relaxed' ? parsed.lineSpacing : 'normal'
        return {
            typography,
            lineSpacing,
            smallText: parsed.smallText === true,
            fullWidth: parsed.fullWidth === true,
        }
    } catch {
        return DEFAULT_DOCUMENT_READER_PREFERENCES
    }
}

function writeDocumentReaderPreferences(preferences: DocumentReaderPreferences) {
    if (typeof window === 'undefined') return
    try {
        window.localStorage.setItem(DOC_READER_PREF_STORAGE_KEY, JSON.stringify(preferences))
    } catch {
        // Ignore restricted storage contexts.
    }
}

export default function DocumentDetailPage() {
    const { locale } = useI18n()
    const params = useParams()
    const documentId = params.documentId as string
    const queryClient = useQueryClient()
    const currentUserId = useAuthStore((s) => s.user?.id)
    const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
    const [titleDraft, setTitleDraft] = useState<string | null>(null)
    const [viewMode, setViewMode] = useState<ViewMode>('read')
    const [liveMarkdown, setLiveMarkdown] = useState<string | null>(null)

    const documentQuery = useQuery({
        queryKey: ['document', documentId],
        queryFn: () => api.documents.get(documentId),
    })

    const saveMutation = useMutation({
        mutationFn: (data: { title?: string; markdown?: string; tags?: string[]; framework?: string; attachments?: Record<string, unknown> }) =>
            api.documents.update(documentId, data),
        onSuccess: () => {
            setSaveStatus('saved')
            queryClient.invalidateQueries({ queryKey: ['doc-flat'] })
            queryClient.invalidateQueries({ queryKey: ['doc-flat-tags'] })
            queryClient.invalidateQueries({ queryKey: ['document', documentId] })
            setTimeout(() => setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev)), 2000)
        },
        onError: () => {
            setSaveStatus('error')
            toast.error(locale === 'zh' ? '保存失败' : 'Save failed')
        },
    })

    const handleEditorSave = useCallback(
        async (markdown: string) => {
            setSaveStatus('saving')
            await saveMutation.mutateAsync({ markdown })
        },
        [saveMutation]
    )

    const handleEditorChange = useCallback((markdown: string) => {
        setLiveMarkdown(markdown)
    }, [])

    const autoTagMutation = useMutation({
        mutationFn: () => api.documents.runAutoTag(documentId),
        onSuccess: ({ tags }) => {
            queryClient.invalidateQueries({ queryKey: ['document', documentId] })
            queryClient.invalidateQueries({ queryKey: ['doc-flat'] })
            queryClient.invalidateQueries({ queryKey: ['doc-flat-tags'] })
            toast.success(
                locale === 'zh' ? `AI 已建议 ${tags.length} 个标签` : `AI suggested ${tags.length} tags`,
            )
        },
        onError: (err) => {
            toast.error(err instanceof Error ? err.message : 'Failed')
        },
    })

    const handleTitleBlur = useCallback(() => {
        if (titleDraft !== null && titleDraft !== documentQuery.data?.title && titleDraft.trim()) {
            setSaveStatus('saving')
            saveMutation.mutate({ title: titleDraft.trim() })
        }
        setTitleDraft(null)
    }, [titleDraft, documentQuery.data?.title, saveMutation])

    if (documentQuery.isLoading) {
        return (
            <main className="flex h-[calc(100vh-3.5rem)] min-h-0 flex-col overflow-hidden bg-white dark:bg-gray-950">
                <div className="flex h-full min-h-0 flex-col">
                    <div className="h-14 shrink-0 border-b border-gray-100 px-5 py-3 dark:border-gray-800">
                        <div className="h-5 w-64 animate-pulse rounded bg-neutral-100 dark:bg-gray-800" />
                    </div>
                    <div className="grid min-h-0 flex-1 grid-cols-[260px_minmax(0,1fr)_360px] gap-px bg-gray-100 dark:bg-gray-800">
                        <CardSkeleton className="h-full rounded-none" />
                        <CardSkeleton className="h-full rounded-none" />
                        <CardSkeleton className="h-full rounded-none" />
                    </div>
                </div>
            </main>
        )
    }

    if (!documentQuery.data) {
        return (
            <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
                <div className="container mx-auto px-4 py-6">
                    <EmptyState
                        icon={<FileText className="h-10 w-10" />}
                        title={locale === 'zh' ? '文档未找到' : 'Document not found'}
                        description={locale === 'zh' ? '该文档可能已被删除，或你没有访问权限。' : 'The document may have been deleted, or you may not have access.'}
                        action={
                            <Link
                                href="/doc-collections"
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/[0.08] bg-white px-3 text-xs font-medium text-neutral-700 hover:text-neutral-950"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                {locale === 'zh' ? '返回文档库' : 'Back to articles'}
                            </Link>
                        }
                    />
                </div>
            </main>
        )
    }

    const doc = documentQuery.data
    const readMarkdown = liveMarkdown ?? doc.markdown ?? ''
    const documentMeta = `${locale === 'zh' ? '更新于' : 'Updated'} ${formatDate(doc.updated_at, locale)} · ${doc.word_count} ${locale === 'zh' ? '字' : 'words'}`
    const isOwner = !!currentUserId && doc.owner_id === currentUserId

    return (
        <DocumentReaderWorkspace
            doc={doc}
            markdown={readMarkdown}
            locale={locale}
            isOwner={isOwner}
            documentMeta={documentMeta}
            viewMode={isOwner ? viewMode : 'read'}
            onViewModeChange={setViewMode}
            titleNode={
                isOwner ? (
                    <input
                        value={titleDraft !== null ? titleDraft : doc.title}
                        onChange={(e) => setTitleDraft(e.target.value)}
                        onBlur={handleTitleBlur}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault()
                                ;(e.target as HTMLInputElement).blur()
                            }
                        }}
                        placeholder={locale === 'zh' ? '无标题' : 'Untitled'}
                        className="min-w-0 flex-1 border-none bg-transparent p-0 text-[16px] font-semibold leading-6 text-gray-950 outline-none placeholder:text-gray-400 dark:text-gray-100"
                    />
                ) : (
                    <h1 className="min-w-0 flex-1 truncate text-[16px] font-semibold leading-6 text-gray-950 dark:text-gray-100">
                        {doc.title}
                    </h1>
                )
            }
            headerControls={
                <>
                    <Link href="/doc-collections" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-600 transition-colors hover:border-gray-300 hover:text-gray-950 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300 dark:hover:text-gray-100">
                        <ArrowLeft className="h-3.5 w-3.5" />
                        {locale === 'zh' ? '文档库' : 'Articles'}
                    </Link>
                    {isOwner ? (
                        <ViewModeSwitch value={viewMode} onChange={setViewMode} locale={locale} />
                    ) : (
                        <Tag label={locale === 'zh' ? '只读' : 'Read-only'} variant="neutral" />
                    )}
                    {isOwner ? <SaveStatusPill status={saveStatus} locale={locale} /> : null}
                </>
            }
            rightTitle={isOwner ? (locale === 'zh' ? '功能' : 'Tools') : (locale === 'zh' ? '信息' : 'Info')}
            rightMeta={isOwner ? countModules(doc) : (doc.tags || []).length}
            rightRail={
                isOwner ? (
                    <OwnerDocumentRail
                        doc={doc}
                        locale={locale}
                        autoTagPending={autoTagMutation.isPending}
                        onAutoTag={() => autoTagMutation.mutate()}
                        onUpdate={(data) => {
                            setSaveStatus('saving')
                            saveMutation.mutate(data)
                        }}
                        onRunExtraction={async (type) => {
                            setSaveStatus('saving')
                            try {
                                await api.documents.runExtraction(documentId, type)
                                await queryClient.invalidateQueries({ queryKey: ['document', documentId] })
                                setSaveStatus('saved')
                                setTimeout(() => setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev)), 2000)
                            } catch (err) {
                                setSaveStatus('error')
                                toast.error(locale === 'zh' ? 'Agent 运行失败' : 'Agent run failed')
                                throw err
                            }
                        }}
                    />
                ) : (
                    <ReadOnlyDocumentRail doc={doc} locale={locale} />
                )
            }
            editContent={
                <div className="h-full min-h-0 overflow-hidden bg-white p-4 dark:bg-gray-950">
                    <MarkdownSourceEditor
                        documentId={doc.id}
                        initialValue={doc.markdown || ''}
                        onChange={handleEditorChange}
                        onSave={handleEditorSave}
                        height="calc(100vh - 11rem)"
                    />
                </div>
            }
            emptyAction={
                isOwner ? (
                    <button
                        type="button"
                        onClick={() => setViewMode('edit')}
                        className="inline-flex h-8 items-center rounded-lg border border-black/[0.08] bg-white px-3 text-xs font-medium text-neutral-700 hover:text-neutral-950"
                    >
                        {locale === 'zh' ? '开始撰写' : 'Start writing'}
                    </button>
                ) : undefined
            }
        />
    )
}

function DocumentReaderWorkspace({
    doc,
    markdown,
    locale,
    isOwner,
    documentMeta,
    viewMode,
    onViewModeChange,
    titleNode,
    headerControls,
    rightTitle,
    rightMeta,
    rightRail,
    editContent,
    emptyAction,
}: {
    doc: DocumentItem
    markdown: string
    locale: Locale
    isOwner: boolean
    documentMeta: string
    viewMode: ViewMode
    onViewModeChange: (mode: ViewMode) => void
    titleNode: ReactNode
    headerControls: ReactNode
    rightTitle: string
    rightMeta?: string | number
    rightRail: ReactNode
    editContent: ReactNode
    emptyAction?: ReactNode
}) {
    const headings = useMemo(() => extractMarkdownHeadings(markdown, DOC_HEADING_PREFIX), [markdown])
    const [activeId, setActiveId] = useState('')
    const [outlineOpen, setOutlineOpen] = useState(true)
    const [rightOpen, setRightOpen] = useState(true)
    const [readerPreferences, setReaderPreferences] = useState<DocumentReaderPreferences>(() => readDocumentReaderPreferences())
    const scrollContainerRef = useRef<HTMLDivElement | null>(null)
    const markdownBodyRef = useRef<HTMLDivElement | null>(null)

    const articleWidthClassName = readerPreferences.fullWidth ? 'max-w-[1120px]' : 'max-w-[820px]'

    useEffect(() => {
        writeDocumentReaderPreferences(readerPreferences)
    }, [readerPreferences])

    useEffect(() => {
        setActiveId(headings[0]?.id || '')
    }, [headings])

    useEffect(() => {
        if (viewMode !== 'read') return
        const container = scrollContainerRef.current
        if (!container || headings.length === 0) return

        let frame = 0
        const updateActiveHeading = () => {
            frame = 0
            const current = findActiveMarkdownHeading(headings, container)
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
    }, [headings, viewMode])

    const scrollToHeading = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
        event.preventDefault()
        onViewModeChange('read')
        window.requestAnimationFrame(() => {
            const container = scrollContainerRef.current
            const target = container ? findMarkdownHeadingElement(container, id) : null
            if (!container || !target) return

            scrollMarkdownHeadingIntoContainer(container, target, { behavior: 'smooth' })
            setActiveId(id)
            window.history.replaceState(null, '', `#${id}`)
        })
    }

    const gridStyle = {
        '--doc-reader-grid-cols': `${outlineOpen ? '260px' : '44px'} minmax(0, 1fr) ${rightOpen ? '360px' : '44px'}`,
    } as CSSProperties

    return (
        <main className="flex h-[calc(100vh-3.5rem)] min-h-0 flex-col overflow-hidden bg-white text-gray-950 dark:bg-gray-950 dark:text-gray-100">
            <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-2 dark:border-gray-800 lg:px-5">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-gray-400" />
                    <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex min-w-0 items-center gap-2">
                            {titleNode}
                            <Tag label={doc.visibility === 'public' ? (locale === 'zh' ? '公开' : 'Public') : (locale === 'zh' ? '私有' : 'Private')} variant="neutral" />
                        </div>
                        <p className="mt-0.5 truncate text-[12px] text-gray-500">{documentMeta}</p>
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">{headerControls}</div>
            </header>

            <div
                className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] overflow-hidden border-t-0 border-gray-100 bg-white lg:grid-cols-[var(--doc-reader-grid-cols)] dark:border-gray-800 dark:bg-gray-950"
                style={gridStyle}
            >
                {outlineOpen ? (
                    <aside className="hidden min-h-0 border-r border-gray-100 bg-white lg:flex lg:flex-col dark:border-gray-800 dark:bg-gray-950">
                        <ReaderPaneHeader icon={ListTree} title="Outline" meta={headings.length || undefined} side="left" onCollapse={() => setOutlineOpen(false)} />
                        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                            <MarkdownOutline
                                headings={headings}
                                activeHeadingId={activeId}
                                emptyLabel={locale === 'zh' ? '暂无目录' : 'No outline'}
                                ariaLabel={locale === 'zh' ? '文档目录' : 'Document outline'}
                                onJump={(headingId, event) => scrollToHeading(event, headingId)}
                            />
                        </div>
                    </aside>
                ) : (
                    <ReaderCollapsedRail side="left" title="Outline" icon={ListTree} onOpen={() => setOutlineOpen(true)} />
                )}

                <section className="flex min-h-0 min-w-0 flex-col bg-white dark:bg-gray-950">
                    <DocumentCenterHeader
                        title={readableDocumentPath(doc.title)}
                        preferences={readerPreferences}
                        outlineOpen={outlineOpen}
                        rightOpen={rightOpen}
                        isOwner={isOwner}
                        onTypographyChange={(typography) => setReaderPreferences((current) => ({ ...current, typography }))}
                        onLineSpacingChange={(lineSpacing) => setReaderPreferences((current) => ({ ...current, lineSpacing }))}
                        onSmallTextChange={(smallText) => setReaderPreferences((current) => ({ ...current, smallText }))}
                        onFullWidthChange={(fullWidth) => setReaderPreferences((current) => ({ ...current, fullWidth }))}
                        onOutlineOpenChange={setOutlineOpen}
                        onRightOpenChange={setRightOpen}
                    />
                    {viewMode === 'read' ? (
                        markdown.trim() ? (
                            <DocumentMarkdownArticle
                                markdown={markdown}
                                readerPreferences={readerPreferences}
                                articleWidthClassName={articleWidthClassName}
                                scrollContainerRef={scrollContainerRef}
                                markdownBodyRef={markdownBodyRef}
                            />
                        ) : (
                            <div ref={scrollContainerRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-white dark:bg-gray-950">
                                <div className="mx-auto flex min-h-full max-w-[820px] items-center justify-center px-6 py-12">
                                    <EmptyState
                                        icon={<BookOpen className="h-10 w-10" />}
                                        title={locale === 'zh' ? '文档暂无内容' : 'This document is empty'}
                                        description={isOwner ? (locale === 'zh' ? '切换到编辑模式开始撰写。' : 'Switch to edit mode to start writing.') : (locale === 'zh' ? '作者还没有发布正文内容。' : 'The author has not published body content yet.')}
                                        action={emptyAction}
                                    />
                                </div>
                            </div>
                        )
                    ) : (
                        editContent
                    )}
                </section>

                {rightOpen ? (
                    <aside className="hidden min-h-0 border-l border-gray-100 bg-white lg:flex lg:flex-col dark:border-gray-800 dark:bg-gray-950">
                        <ReaderPaneHeader icon={PanelRight} title={rightTitle} meta={rightMeta} side="right" onCollapse={() => setRightOpen(false)} />
                        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">{rightRail}</div>
                    </aside>
                ) : (
                    <ReaderCollapsedRail side="right" title={rightTitle} icon={PanelRight} onOpen={() => setRightOpen(true)} />
                )}
            </div>
        </main>
    )
}

const DocumentMarkdownArticle = memo(function DocumentMarkdownArticle({
    markdown,
    readerPreferences,
    articleWidthClassName,
    scrollContainerRef,
    markdownBodyRef,
}: {
    markdown: string
    readerPreferences: DocumentReaderPreferences
    articleWidthClassName: string
    scrollContainerRef: RefObject<HTMLDivElement>
    markdownBodyRef: RefObject<HTMLDivElement>
}) {
    return (
        <div ref={scrollContainerRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain bg-white dark:bg-gray-950">
            <article className={cn('mx-auto w-full px-5 py-8 lg:px-8', articleWidthClassName)}>
                <div ref={markdownBodyRef}>
                    <MarkdownView
                        markdown={markdown}
                        fullWidth
                        typography={readerPreferences.typography}
                        lineSpacing={readerPreferences.lineSpacing}
                        smallText={readerPreferences.smallText}
                        headingAnchors
                        headingIdPrefix={DOC_HEADING_PREFIX}
                        diagramDebounceMs={120}
                    />
                </div>
            </article>
        </div>
    )
})

function DocumentCenterHeader({
    title,
    preferences,
    outlineOpen,
    rightOpen,
    isOwner,
    onTypographyChange,
    onLineSpacingChange,
    onSmallTextChange,
    onFullWidthChange,
    onOutlineOpenChange,
    onRightOpenChange,
}: {
    title: string
    preferences: DocumentReaderPreferences
    outlineOpen: boolean
    rightOpen: boolean
    isOwner: boolean
    onTypographyChange: (typography: DocumentTypography) => void
    onLineSpacingChange: (lineSpacing: DocumentLineSpacing) => void
    onSmallTextChange: (checked: boolean) => void
    onFullWidthChange: (checked: boolean) => void
    onOutlineOpenChange: (checked: boolean) => void
    onRightOpenChange: (checked: boolean) => void
}) {
    return (
        <header className="flex h-11 shrink-0 items-center border-b border-gray-100 bg-white px-5 dark:border-gray-800 dark:bg-gray-950 lg:px-8">
            <div className={cn('mx-auto flex w-full min-w-0 items-center gap-2 text-[13px] text-gray-500', preferences.fullWidth ? 'max-w-[1120px]' : 'max-w-[820px]')}>
                <FileText className="h-3.5 w-3.5 shrink-0 text-gray-400" strokeWidth={1.8} />
                <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-gray-500" title={title}>{title}</span>
                <DocumentReaderStyleMenu
                    preferences={preferences}
                    outlineOpen={outlineOpen}
                    rightOpen={rightOpen}
                    isOwner={isOwner}
                    onTypographyChange={onTypographyChange}
                    onLineSpacingChange={onLineSpacingChange}
                    onSmallTextChange={onSmallTextChange}
                    onFullWidthChange={onFullWidthChange}
                    onOutlineOpenChange={onOutlineOpenChange}
                    onRightOpenChange={onRightOpenChange}
                />
            </div>
        </header>
    )
}

function ReaderPaneHeader({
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
    const CollapseIcon = side === 'left' ? ChevronsLeft : ChevronsRight

    return (
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-gray-100 px-3 dark:border-gray-800">
            <div className="flex min-w-0 items-center gap-2">
                <Icon className="h-3.5 w-3.5 shrink-0 text-gray-400" strokeWidth={1.8} />
                <span className="truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-600 dark:text-gray-300">{title}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
                {meta ? <span className="text-[10px] text-gray-400">{meta}</span> : null}
                <button
                    type="button"
                    onClick={onCollapse}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gray-50 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 dark:bg-gray-900 dark:hover:bg-gray-800 dark:hover:text-gray-100"
                    aria-label={side === 'left' ? 'Collapse outline' : 'Collapse side panel'}
                    title={side === 'left' ? 'Collapse outline' : 'Collapse side panel'}
                >
                    <CollapseIcon className="h-4 w-4" strokeWidth={2.1} />
                </button>
            </div>
        </div>
    )
}

function ReaderCollapsedRail({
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
    const OpenIcon = side === 'left' ? ChevronsRight : ChevronsLeft
    return (
        <aside
            className={cn(
                'hidden min-h-0 bg-white lg:flex lg:flex-col lg:items-center dark:bg-gray-950',
                side === 'left' ? 'border-r border-gray-100 dark:border-gray-800' : 'border-l border-gray-100 dark:border-gray-800',
            )}
        >
            <div className="flex h-11 w-full items-center justify-center border-b border-gray-100 dark:border-gray-800">
                <button
                    type="button"
                    onClick={onOpen}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gray-50 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 dark:bg-gray-900 dark:hover:bg-gray-800 dark:hover:text-gray-100"
                    aria-label={`Open ${title}`}
                    title={`Open ${title}`}
                >
                    <OpenIcon className="h-4 w-4" strokeWidth={2.1} />
                </button>
            </div>
            <div className="mt-3 flex flex-col items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-gray-400">
                <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                <span className="[writing-mode:vertical-rl]">{title}</span>
            </div>
        </aside>
    )
}

function DocumentReaderStyleMenu({
    preferences,
    outlineOpen,
    rightOpen,
    isOwner,
    onTypographyChange,
    onLineSpacingChange,
    onSmallTextChange,
    onFullWidthChange,
    onOutlineOpenChange,
    onRightOpenChange,
}: {
    preferences: DocumentReaderPreferences
    outlineOpen: boolean
    rightOpen: boolean
    isOwner: boolean
    onTypographyChange: (typography: DocumentTypography) => void
    onLineSpacingChange: (lineSpacing: DocumentLineSpacing) => void
    onSmallTextChange: (checked: boolean) => void
    onFullWidthChange: (checked: boolean) => void
    onOutlineOpenChange: (checked: boolean) => void
    onRightOpenChange: (checked: boolean) => void
}) {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    const [query, setQuery] = useState('')
    const normalizedQuery = query.trim().toLowerCase()
    const matches = (values: string[]) => normalizedQuery === '' || values.some((value) => value.toLowerCase().includes(normalizedQuery))
    const showFonts = matches(['font', 'type', 'default', 'serif', 'mono', '字体', '默认', '衬线', '等宽'])
    const showLineSpacing = matches(['line', 'spacing', 'leading', 'tight', 'relaxed', '行距', '紧凑', '舒展'])
    const toggleRows = [
        {
            key: 'small',
            icon: ALargeSmall,
            label: zh ? '小字号' : 'Small text',
            checked: preferences.smallText,
            onChange: onSmallTextChange,
            terms: ['small', 'text', '字号', '小字号'],
        },
        {
            key: 'full',
            icon: AlignJustify,
            label: zh ? '全宽' : 'Full width',
            checked: preferences.fullWidth,
            onChange: onFullWidthChange,
            terms: ['full', 'width', '全宽'],
        },
        {
            key: 'outline',
            icon: ListTree,
            label: zh ? '目录' : 'Outline',
            checked: outlineOpen,
            onChange: onOutlineOpenChange,
            terms: ['outline', 'toc', '目录', '大纲'],
        },
        {
            key: 'right',
            icon: PanelRight,
            label: isOwner ? (zh ? '功能栏' : 'Tools') : (zh ? '信息栏' : 'Info'),
            checked: rightOpen,
            onChange: onRightOpenChange,
            terms: ['right', 'side', 'panel', 'tools', 'info', '右栏', '功能栏', '信息栏'],
        },
    ].filter((row) => matches([row.label, ...row.terms]))
    const fontOptions: Array<{ id: DocumentTypography; label: string; hint: string; className: string }> = [
        { id: 'default', label: zh ? '默认' : 'Default', hint: 'Ag', className: 'font-sans' },
        { id: 'serif', label: zh ? '衬线体' : 'Serif', hint: 'Ag', className: 'font-serif' },
        { id: 'mono', label: zh ? '等宽体' : 'Mono', hint: 'Ag', className: 'font-mono' },
    ]

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 dark:hover:bg-gray-900 dark:hover:text-gray-100"
                    aria-label={zh ? '页面样式' : 'Page style'}
                    title={zh ? '页面样式' : 'Page style'}
                >
                    <MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={2.1} />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="w-[320px] rounded-xl border-gray-200 bg-white p-2 text-gray-900 shadow-[0_18px_48px_rgba(15,23,42,0.16)] dark:border-gray-800 dark:bg-gray-950 dark:text-gray-100">
                <div className="flex h-9 items-center gap-2 rounded-lg border border-gray-200 bg-white px-2 text-gray-500 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100 dark:border-gray-800 dark:bg-gray-950 dark:focus-within:ring-blue-950/60">
                    <Search className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                    <input
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder={zh ? '搜索样式...' : 'Search styles...'}
                        className="h-full min-w-0 flex-1 border-0 bg-transparent text-[14px] text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
                    />
                </div>

                {showFonts ? (
                    <div className="mt-2 grid grid-cols-3 gap-2">
                        {fontOptions.map((option) => {
                            const active = preferences.typography === option.id
                            return (
                                <button
                                    key={option.id}
                                    type="button"
                                    onClick={() => onTypographyChange(option.id)}
                                    className={cn(
                                        'relative flex h-[70px] flex-col items-center justify-center rounded-lg text-gray-700 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 dark:text-gray-300 dark:hover:bg-gray-900',
                                        active && 'bg-gray-100 text-gray-950 dark:bg-gray-900 dark:text-gray-100',
                                    )}
                                >
                                    {active ? <Check className="absolute right-2 top-2 h-3.5 w-3.5 text-blue-500" strokeWidth={2.2} /> : null}
                                    <span className={cn('text-[25px] leading-none', option.className, active && option.id === 'default' && 'text-blue-500')}>{option.hint}</span>
                                    <span className="mt-1 text-[12px] text-gray-500">{option.label}</span>
                                </button>
                            )
                        })}
                    </div>
                ) : null}

                {showLineSpacing || toggleRows.length > 0 ? (
                    <div className="mt-2 border-t border-gray-100 pt-2 dark:border-gray-800">
                        <DocumentLineSpacingControl
                            value={preferences.lineSpacing}
                            onChange={onLineSpacingChange}
                            visible={showLineSpacing}
                        />
                        {toggleRows.map((row) => (
                            <DocumentStyleToggleRow
                                key={row.key}
                                icon={row.icon}
                                label={row.label}
                                checked={row.checked}
                                onChange={row.onChange}
                            />
                        ))}
                    </div>
                ) : null}

                {!showFonts && !showLineSpacing && toggleRows.length === 0 ? (
                    <div className="px-2 py-5 text-center text-[13px] text-gray-400">{zh ? '没有匹配的样式项' : 'No matching style option'}</div>
                ) : null}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

function TogglePill({ checked }: { checked: boolean }) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                'relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors duration-200',
                checked ? 'bg-blue-500' : 'bg-gray-200 dark:bg-gray-800',
            )}
        >
            <span
                className={cn(
                    'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200',
                    checked ? 'translate-x-[18px]' : 'translate-x-0.5',
                )}
            />
        </span>
    )
}

function DocumentStyleToggleRow({
    icon: Icon,
    label,
    checked,
    onChange,
}: {
    icon: typeof ALargeSmall
    label: string
    checked: boolean
    onChange: (checked: boolean) => void
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            onClick={() => onChange(!checked)}
            className="flex h-9 w-full items-center gap-3 rounded-md px-2 text-left text-[14px] text-gray-800 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 dark:text-gray-200 dark:hover:bg-gray-900"
        >
            <Icon className="h-4 w-4 shrink-0 text-gray-500" strokeWidth={1.9} />
            <span className="min-w-0 flex-1 truncate">{label}</span>
            <TogglePill checked={checked} />
        </button>
    )
}

function DocumentLineSpacingControl({
    value,
    onChange,
    visible,
}: {
    value: DocumentLineSpacing
    onChange: (value: DocumentLineSpacing) => void
    visible: boolean
}) {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    if (!visible) return null

    const options: Array<{ value: DocumentLineSpacing; label: string }> = [
        { value: 'compact', label: zh ? '紧凑' : 'Tight' },
        { value: 'normal', label: zh ? '默认' : 'Default' },
        { value: 'relaxed', label: zh ? '舒展' : 'Relaxed' },
    ]

    return (
        <div className="rounded-md px-2 py-1.5">
            <div className="flex items-center gap-3">
                <Rows3 className="h-4 w-4 shrink-0 text-gray-500" strokeWidth={1.9} />
                <span className="min-w-0 flex-1 text-[14px] text-gray-800 dark:text-gray-200">{zh ? '行距' : 'Line spacing'}</span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-gray-100 p-0.5 dark:bg-gray-900">
                {options.map((option) => {
                    const active = value === option.value
                    return (
                        <button
                            key={option.value}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onChange(option.value)}
                            className={cn(
                                'h-7 rounded-md text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300',
                                active ? 'bg-white text-gray-950 shadow-sm dark:bg-gray-800 dark:text-gray-100' : 'text-gray-500 hover:text-gray-950 dark:hover:text-gray-100',
                            )}
                        >
                            {option.label}
                        </button>
                    )
                })}
            </div>
        </div>
    )
}

function ViewModeSwitch({ value, onChange, locale }: { value: ViewMode; onChange: (mode: ViewMode) => void; locale: Locale }) {
    return (
        <div className="inline-flex h-8 shrink-0 items-center rounded-lg border border-gray-200 bg-white p-0.5 text-gray-500 dark:border-gray-800 dark:bg-gray-950">
            <button
                type="button"
                onClick={() => onChange('read')}
                className={cn(
                    'inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors',
                    value === 'read' ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900' : 'hover:text-gray-950 dark:hover:text-gray-100',
                )}
            >
                <BookOpen className="h-3 w-3" />
                {locale === 'zh' ? '阅读' : 'Read'}
            </button>
            <button
                type="button"
                onClick={() => onChange('edit')}
                className={cn(
                    'inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-colors',
                    value === 'edit' ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900' : 'hover:text-gray-950 dark:hover:text-gray-100',
                )}
            >
                <Pencil className="h-3 w-3" />
                {locale === 'zh' ? '编辑' : 'Edit'}
            </button>
        </div>
    )
}

function SaveStatusPill({ status, locale }: { status: SaveStatus; locale: Locale }) {
    return (
        <div className="inline-flex h-8 min-w-[82px] items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-500 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300">
            {status === 'saving' ? (
                <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    {locale === 'zh' ? '保存中' : 'Saving'}
                </>
            ) : null}
            {status === 'saved' ? (
                <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    {locale === 'zh' ? '已保存' : 'Saved'}
                </>
            ) : null}
            {status === 'error' ? <span className="text-destructive">{locale === 'zh' ? '保存失败' : 'Save failed'}</span> : null}
            {status === 'idle' ? (locale === 'zh' ? '就绪' : 'Ready') : null}
        </div>
    )
}

function OwnerDocumentRail({
    doc,
    locale,
    autoTagPending,
    onAutoTag,
    onUpdate,
    onRunExtraction,
}: {
    doc: DocumentItem
    locale: Locale
    autoTagPending: boolean
    onAutoTag: () => void
    onUpdate: (data: { framework?: string; attachments?: Record<string, unknown>; tags?: string[] }) => void
    onRunExtraction: (type: 'structure' | 'format' | 'reasoning') => Promise<void>
}) {
    return (
        <div className="space-y-3">
            <section className="rounded-lg border border-gray-100 bg-white p-3 dark:border-gray-800 dark:bg-gray-950">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-500">
                    <Tags className="h-3.5 w-3.5" />
                    {locale === 'zh' ? '标签' : 'Tags'}
                </div>
                <TagInput
                    value={doc.tags || []}
                    onChange={(tags) => onUpdate({ tags })}
                    placeholder={locale === 'zh' ? '新增标签，回车确认' : 'Add tag, press Enter'}
                />
                <button
                    type="button"
                    onClick={onAutoTag}
                    disabled={autoTagPending || !doc.markdown?.trim()}
                    className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-600 transition-colors hover:border-gray-300 hover:text-gray-950 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300 dark:hover:text-gray-100"
                    title={
                        !doc.markdown?.trim()
                            ? locale === 'zh' ? '请先写入正文' : 'Write some content first'
                            : locale === 'zh' ? 'AI 抽取 3-5 个核心标签' : 'AI suggests 3-5 tags'
                    }
                >
                    {autoTagPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                        <Sparkles className="h-3.5 w-3.5 text-neutral-500" />
                    )}
                    {locale === 'zh' ? 'AI 建议标签' : 'AI suggest tags'}
                </button>
            </section>

            <DocSideModules
                framework={doc.framework}
                attachments={doc.attachments}
                locale={locale}
                onUpdate={onUpdate}
                onRunExtraction={onRunExtraction}
            />
        </div>
    )
}

function ReadOnlyDocumentRail({ doc, locale }: { doc: DocumentItem; locale: Locale }) {
    return (
        <div className="space-y-3">
            <section className="rounded-lg border border-gray-100 bg-white p-3 dark:border-gray-800 dark:bg-gray-950">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-500">
                    <FileText className="h-3.5 w-3.5" />
                    {locale === 'zh' ? '文档信息' : 'Document info'}
                </div>
                <div className="grid grid-cols-2 gap-2 text-center text-[12px]">
                    <InfoMetric label={locale === 'zh' ? '字数' : 'Words'} value={doc.word_count || 0} />
                    <InfoMetric label={locale === 'zh' ? '标签' : 'Tags'} value={(doc.tags || []).length} />
                </div>
            </section>
            {(doc.tags || []).length > 0 ? (
                <section className="rounded-lg border border-gray-100 bg-white p-3 dark:border-gray-800 dark:bg-gray-950">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-500">
                        <Tags className="h-3.5 w-3.5" />
                        {locale === 'zh' ? '标签' : 'Tags'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {(doc.tags || []).map((tg) => (
                            <Tag key={tg} label={`#${tg}`} variant="category" value={tg} />
                        ))}
                    </div>
                </section>
            ) : null}
        </div>
    )
}

function InfoMetric({ label, value }: { label: string; value: ReactNode }) {
    return (
        <div className="rounded-md bg-gray-50 px-2 py-2 dark:bg-gray-900">
            <div className="font-medium text-gray-950 dark:text-gray-100">{value}</div>
            <div className="mt-0.5 text-[10px] uppercase tracking-[0.06em] text-gray-400">{label}</div>
        </div>
    )
}

function readableDocumentPath(title: string) {
    const clean = (title || 'Untitled').replace(/[\\/\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim() || 'Untitled'
    return clean.toLowerCase().endsWith('.md') ? clean : `${clean}.md`
}

function countModules(doc: DocumentItem): number {
    const att = doc.attachments || {}
    return ['structure', 'format', 'reasoning'].filter(
        (key) => typeof att[key] === 'string' && (att[key] as string).trim().length > 0,
    ).length
}
