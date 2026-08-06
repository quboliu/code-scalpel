'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FolderTree, ListTree, X } from 'lucide-react'

import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { extractMarkdownHeadings } from '@/components/doc-collection/markdown-headings'
import {
    findActiveMarkdownHeading,
    findMarkdownHeadingElement,
    scrollMarkdownHeadingIntoContainer,
} from '@/components/doc-collection/markdown-scroll-sync'
import { MarkdownOutline } from '@/components/doc-collection/MarkdownOutline'
import { collectAllFilePaths, FILE_BROWSER_THEME_VARS } from '@/components/file-browser'
import { PaneRailChrome } from '@/components/hf/PaneRailChrome'
import { Skeleton } from '@/components/ui/skeleton'

import { ProfileDocumentHeader } from './ProfileDocumentHeader'
import { ProfileMarkdownArticle } from './ProfileMarkdownArticle'
import { ProfileSourceTreeNode } from './ProfileSourceTreeNode'
import { ProfileSourcePreviewPopover } from './ProfileSourcePreviewPopover'
import {
    buildSourcePreviewPlacement,
    PROFILE_HEADING_PREFIX,
    resolveProfileSourcePath,
    sortFileNodes,
    type SourcePreviewTarget,
} from './profile-source-utils'
import { readProfileReaderPreferences, writeProfileReaderPreferences, type ProfileReaderPreferences } from './profile-reader-preferences'

export function ProfileCardReader({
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
    const { t } = useI18n()
    const headings = useMemo(() => extractMarkdownHeadings(markdown, PROFILE_HEADING_PREFIX), [markdown])
    const [activeId, setActiveId] = useState('')
    const [outlineOpen, setOutlineOpen] = useState(true)
    const [sourceOpen, setSourceOpen] = useState(true)
    const [readerPreferences, setReaderPreferences] = useState<ProfileReaderPreferences>(() => readProfileReaderPreferences())
    const [previewTarget, setPreviewTarget] = useState<SourcePreviewTarget | null>(null)
    const scrollContainerRef = useRef<HTMLDivElement | null>(null)
    const markdownBodyRef = useRef<HTMLDivElement | null>(null)
    const { data: treeData, isLoading: sourceTreeLoading, error: sourceTreeError } = useQuery({
        queryKey: ['file-tree', projectId],
        queryFn: () => api.files.tree(projectId),
        staleTime: 10 * 60 * 1000,
    })
    const knownFilePaths = useMemo(() => {
        const paths = new Set<string>()
        if (treeData?.root) collectAllFilePaths(treeData.root, paths)
        return paths
    }, [treeData])
    const articleWidthClassName = readerPreferences.fullWidth ? 'max-w-[1120px]' : 'max-w-[820px]'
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
        writeProfileReaderPreferences(readerPreferences)
    }, [readerPreferences])

    useEffect(() => {
        setActiveId(headings[0]?.id || '')
    }, [headings])

    useEffect(() => {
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
    }, [headings])

    const scrollToHeading = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
        event.preventDefault()
        const container = scrollContainerRef.current
        const target = container ? findMarkdownHeadingElement(container, id) : null
        if (!container || !target) return

        scrollMarkdownHeadingIntoContainer(container, target, { behavior: 'smooth' })
        setActiveId(id)
        window.history.replaceState(null, '', `#${id}`)
    }

    const outlineTitle = t('profileReader.outlineTitle')
    const sourceFilesTitle = t('profileReader.sourceFilesTitle')
    // 恢复旧 ProfileSourceRail 的文件计数徽标（`${total_files}F`）：treeData 就绪即显示。
    const sourceFilesMeta = treeData ? t('profileReader.sourceFilesMeta', { count: treeData.total_files }) : null
    const sourceFilesMetaBadge = sourceFilesMeta ? (
        <span className="shrink-0 text-[10px] font-medium text-[var(--fb-text-muted)]">{sourceFilesMeta}</span>
    ) : null

    const renderSourceTreeBody = () => {
        if (sourceTreeLoading) {
            return (
                <div className="space-y-2 px-3 py-3" role="status" aria-label={t('profileReader.sourceTreeLoading')}>
                    {Array.from({ length: 12 }).map((_, index) => <Skeleton key={index} className="h-5 rounded-md" />)}
                </div>
            )
        }
        if (sourceTreeError) {
            return <p className="px-3 py-4 text-[13px] leading-5 text-red-500">{t('profileReader.sourceTreeError')}</p>
        }
        if (treeData?.root) {
            return sortFileNodes(treeData.root.children).map((node) => (
                <ProfileSourceTreeNode key={`${node.type}:${node.path}`} node={node} depth={0} onOpenFile={openSourcePreview} />
            ))
        }
        return <p className="px-3 py-4 text-[12px] leading-5 text-[var(--fb-text-muted)]">{t('profileReader.sourceTreeEmpty')}</p>
    }

    const gridStyle = {
        '--profile-grid-cols': `${outlineOpen ? '260px' : '36px'} minmax(0, 1fr) ${sourceOpen ? '320px' : '36px'}`,
    } as CSSProperties

    return (
        <>
            <div
                className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)] overflow-hidden border-t border-[var(--fb-border)] bg-[var(--fb-bg)] lg:grid-cols-[var(--profile-grid-cols)]"
                style={{ ...FILE_BROWSER_THEME_VARS, ...gridStyle } as CSSProperties}
            >
                <PaneRailChrome
                    side="left"
                    title={outlineTitle}
                    expanded={outlineOpen}
                    onToggle={setOutlineOpen}
                    aria-controls="profile-outline-panel"
                    toggleLabel={outlineOpen ? t('profileReader.collapseOutline') : t('profileReader.expandOutline')}
                    className="hidden bg-white lg:flex"
                >
                    <MarkdownOutline
                        headings={headings}
                        activeHeadingId={activeId}
                        emptyLabel={t('profileReader.noOutline')}
                        ariaLabel={t('profileReader.outlineAriaLabel')}
                        onJump={(headingId, event) => scrollToHeading(event, headingId)}
                    />
                </PaneRailChrome>

                <section className="flex min-h-0 min-w-0 flex-col bg-white">
                    <ProfileDocumentHeader
                        path={profilePath}
                        preferences={readerPreferences}
                        outlineOpen={outlineOpen}
                        sourceOpen={sourceOpen}
                        onTypographyChange={(typography) => setReaderPreferences((current) => ({ ...current, typography }))}
                        onLineSpacingChange={(lineSpacing) => setReaderPreferences((current) => ({ ...current, lineSpacing }))}
                        onSmallTextChange={(smallText) => setReaderPreferences((current) => ({ ...current, smallText }))}
                        onFullWidthChange={(fullWidth) => setReaderPreferences((current) => ({ ...current, fullWidth }))}
                        onOutlineOpenChange={setOutlineOpen}
                        onSourceOpenChange={setSourceOpen}
                    />
                    {outlineOpen ? (
                        <section aria-label={outlineTitle} className="shrink-0 border-b border-[var(--fb-border)] bg-white lg:hidden">
                            <div className="flex items-center gap-2 px-5 pt-3">
                                <ListTree className="h-3.5 w-3.5 shrink-0 text-[var(--fb-text-muted)]" strokeWidth={1.8} />
                                <h2 className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--fb-text-heading)]">{outlineTitle}</h2>
                                <button
                                    type="button"
                                    onClick={() => setOutlineOpen(false)}
                                    aria-expanded="true"
                                    aria-controls="profile-mobile-outline-panel"
                                    aria-label={t('profileReader.closeOutline')}
                                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300"
                                >
                                    <X className="h-4 w-4" strokeWidth={2.1} />
                                </button>
                            </div>
                            <p className="px-5 pt-1 text-[12px] leading-5 text-[var(--fb-text-muted)]">{t('profileReader.mobileOutlineDescription')}</p>
                            <div id="profile-mobile-outline-panel" className="max-h-64 overflow-y-auto overscroll-contain py-2">
                                <MarkdownOutline
                                    headings={headings}
                                    activeHeadingId={activeId}
                                    emptyLabel={t('profileReader.noOutline')}
                                    ariaLabel={t('profileReader.outlineAriaLabel')}
                                    onJump={(headingId, event) => scrollToHeading(event, headingId)}
                                />
                            </div>
                        </section>
                    ) : null}
                    {sourceOpen ? (
                        <section aria-label={sourceFilesTitle} className="shrink-0 border-b border-[var(--fb-border)] bg-white lg:hidden">
                            <div className="flex items-center gap-2 px-5 pt-3">
                                <FolderTree className="h-3.5 w-3.5 shrink-0 text-[var(--fb-text-muted)]" strokeWidth={1.8} />
                                <h2 className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--fb-text-heading)]">{sourceFilesTitle}</h2>
                                {sourceFilesMetaBadge}
                                <button
                                    type="button"
                                    onClick={() => setSourceOpen(false)}
                                    aria-expanded="true"
                                    aria-controls="profile-mobile-source-panel"
                                    aria-label={t('profileReader.closeSourceFiles')}
                                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300"
                                >
                                    <X className="h-4 w-4" strokeWidth={2.1} />
                                </button>
                            </div>
                            <p className="px-5 pt-1 text-[12px] leading-5 text-[var(--fb-text-muted)]">{t('profileReader.mobileSourceDescription')}</p>
                            <nav id="profile-mobile-source-panel" aria-label={sourceFilesTitle} className="max-h-64 overflow-y-auto overscroll-contain py-2">
                                {renderSourceTreeBody()}
                            </nav>
                        </section>
                    ) : null}
                    <ProfileMarkdownArticle
                        markdown={markdown}
                        fileLinkBase={fileLinkBase}
                        readerPreferences={readerPreferences}
                        articleWidthClassName={articleWidthClassName}
                        scrollContainerRef={scrollContainerRef}
                        markdownBodyRef={markdownBodyRef}
                        onFileReferenceClick={openSourcePreview}
                    />
                </section>

                <PaneRailChrome
                    side="right"
                    title={sourceFilesTitle}
                    expanded={sourceOpen}
                    onToggle={setSourceOpen}
                    aria-controls="profile-source-panel"
                    toggleLabel={sourceOpen ? t('profileReader.collapseSourceFiles') : t('profileReader.expandSourceFiles')}
                    className="hidden bg-[var(--fb-bg-secondary)] lg:flex"
                >
                    <nav aria-label={sourceFilesTitle} className="py-1">
                        {sourceFilesMetaBadge ? (
                            <div className="flex items-center justify-end px-3 pb-1">{sourceFilesMetaBadge}</div>
                        ) : null}
                        {renderSourceTreeBody()}
                    </nav>
                </PaneRailChrome>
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
