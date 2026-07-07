'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FolderTree, ListTree } from 'lucide-react'

import { api } from '@/lib/api'
import { extractMarkdownHeadings } from '@/components/doc-collection/markdown-headings'
import {
    findActiveMarkdownHeading,
    findMarkdownHeadingElement,
    scrollMarkdownHeadingIntoContainer,
} from '@/components/doc-collection/markdown-scroll-sync'
import { MarkdownOutline } from '@/components/doc-collection/MarkdownOutline'
import { collectAllFilePaths, FILE_BROWSER_THEME_VARS } from '@/components/file-browser'

import { ProfilePaneHeader, ProfileCollapsedRail } from './ProfilePaneChrome'
import { ProfileDocumentHeader } from './ProfileDocumentHeader'
import { ProfileMarkdownArticle } from './ProfileMarkdownArticle'
import { ProfileSourceRail } from './ProfileSourceRail'
import { ProfileSourcePreviewPopover } from './ProfileSourcePreviewPopover'
import {
    buildSourcePreviewPlacement,
    PROFILE_HEADING_PREFIX,
    resolveProfileSourcePath,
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
    const headings = useMemo(() => extractMarkdownHeadings(markdown, PROFILE_HEADING_PREFIX), [markdown])
    const [activeId, setActiveId] = useState('')
    const [outlineOpen, setOutlineOpen] = useState(true)
    const [sourceOpen, setSourceOpen] = useState(true)
    const [readerPreferences, setReaderPreferences] = useState<ProfileReaderPreferences>(() => readProfileReaderPreferences())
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
                        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                            <MarkdownOutline
                                headings={headings}
                                activeHeadingId={activeId}
                                emptyLabel="No outline"
                                ariaLabel="Profile outline"
                                onJump={(headingId, event) => scrollToHeading(event, headingId)}
                            />
                        </div>
                    </aside>
                ) : (
                    <ProfileCollapsedRail side="left" title="Outline" icon={ListTree} onOpen={() => setOutlineOpen(true)} />
                )}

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
