'use client'

import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { BookOpen, FileText, ListTree, PanelRight } from 'lucide-react'
import { type DocumentItem } from '@/lib/api'
import { useI18n, type Locale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { MarkdownOutline } from '@/components/doc-collection/MarkdownOutline'
import { extractMarkdownHeadings } from '@/components/doc-collection/markdown-headings'
import {
    findActiveMarkdownHeading,
    findMarkdownHeadingElement,
    scrollMarkdownHeadingIntoContainer,
} from '@/components/doc-collection/markdown-scroll-sync'
import { EmptyState } from '@/components/hf/EmptyState'
import { Tag } from '@/components/hf/Tag'
import {
    DOC_HEADING_PREFIX,
    readDocumentReaderPreferences,
    readableDocumentPath,
    writeDocumentReaderPreferences,
    type DocumentReaderPreferences,
    type ViewMode,
} from './document-detail-model'
import { DocumentCenterHeader } from './document-center-header'
import { ReaderCollapsedRail, ReaderPaneHeader } from './document-reader-panes'

export function DocumentReaderWorkspace({
    doc,
    markdown,
    locale,
    isOwner,
    documentMeta,
    viewMode,
    onViewModeChange,
    titleNode,
    headerControls,
    headerStrip,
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
    /** header 次行的整宽条（如范式灵魂条）；与 diagram 详情页 header 同构。 */
    headerStrip?: ReactNode
    rightTitle: string
    rightMeta?: string | number
    rightRail: ReactNode
    editContent: ReactNode
    emptyAction?: ReactNode
}) {
    const { t } = useI18n()
    const headings = useMemo(() => extractMarkdownHeadings(markdown, DOC_HEADING_PREFIX), [markdown])
    const [activeId, setActiveId] = useState('')
    const [outlineOpen, setOutlineOpen] = useState(true)
    const [rightOpen, setRightOpen] = useState(true)
    const [readerPreferences, setReaderPreferences] = useState<DocumentReaderPreferences>(() => readDocumentReaderPreferences())
    const scrollContainerRef = useRef<HTMLDivElement | null>(null)
    const markdownBodyRef = useRef<HTMLDivElement | null>(null)

    const articleWidthClassName = readerPreferences.fullWidth ? 'max-w-[1120px]' : 'max-w-[820px]'
    const outlineTitle = t('docReader.outlineTitle')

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
        '--doc-reader-grid-cols': `${outlineOpen ? '260px' : '36px'} minmax(0, 1fr) ${rightOpen ? '360px' : '36px'}`,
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
                {headerStrip ? <div className="w-full basis-full empty:hidden">{headerStrip}</div> : null}
            </header>

            <div
                className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] overflow-hidden border-t-0 border-gray-100 bg-white lg:grid-cols-[var(--doc-reader-grid-cols)] dark:border-gray-800 dark:bg-gray-950"
                style={gridStyle}
            >
                {outlineOpen ? (
                    <aside className="hidden min-h-0 border-r border-gray-100 bg-white lg:flex lg:flex-col dark:border-gray-800 dark:bg-gray-950">
                        <ReaderPaneHeader icon={ListTree} title={outlineTitle} meta={headings.length || undefined} side="left" collapseLabel={t('docReader.collapsePane', { title: outlineTitle })} onCollapse={() => setOutlineOpen(false)} />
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
                    <ReaderCollapsedRail side="left" title={outlineTitle} icon={ListTree} toggleLabel={t('docReader.expandPane', { title: outlineTitle })} onOpen={() => setOutlineOpen(true)} />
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
                        <ReaderPaneHeader icon={PanelRight} title={rightTitle} meta={rightMeta} side="right" collapseLabel={t('docReader.collapsePane', { title: rightTitle })} onCollapse={() => setRightOpen(false)} />
                        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">{rightRail}</div>
                    </aside>
                ) : (
                    <ReaderCollapsedRail side="right" title={rightTitle} icon={PanelRight} toggleLabel={t('docReader.expandPane', { title: rightTitle })} onOpen={() => setRightOpen(true)} />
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
