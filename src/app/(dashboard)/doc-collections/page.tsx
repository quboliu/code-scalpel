'use client'

import { Suspense, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Sparkles } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, type DocumentItem, type DocumentTagCount } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { buildDraftHref } from '@/modules/paradigms/draft-navigation'
import { emptyMessage } from './_components/doc-collections-model'
import { DocFilterChips } from './_components/doc-filter-chips'
import { DocFilterRail } from './_components/doc-filter-rail'
import { DocLibraryRow, DocRowSkeleton } from './_components/doc-library-row'
import { DocPreviewRail } from './_components/doc-preview-rail'
import { DocToolbar } from './_components/doc-toolbar'
import { useDocLibrary } from './_components/use-doc-library'
import { Button } from '@/components/ui/button'

export default function DocCollectionsPage() {
    return (
        <Suspense fallback={<DocCollectionsFallback />}>
            <DocCollectionsInner />
        </Suspense>
    )
}

function DocCollectionsFallback() {
    return (
        <main className="flex h-full min-h-0 overflow-hidden bg-white dark:bg-gray-950">
            <div className="pwc">
                <div className="paper-list">
                    {Array.from({ length: 5 }).map((_, index) => (
                        <DocRowSkeleton key={index} />
                    ))}
                </div>
            </div>
        </main>
    )
}

function DocCollectionsInner() {
    const { locale, t } = useI18n()
    const router = useRouter()
    const searchParams = useSearchParams()
    // 预览选中文档以 URL `?doc=` 为外部选择意图，交给 useDocLibrary 派生与回落。
    const previewDocId = searchParams.get('doc')
    const [selectionMode, setSelectionMode] = useState(false)
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

    const collectionsQuery = useQuery({
        queryKey: ['doc-collections-resolve-default'],
        queryFn: () => api.docCollections.list(),
    })
    const defaultCollectionId = useMemo(() => {
        const list = collectionsQuery.data?.collections || []
        return (list.find((c) => c.slug === 'default') || list[0])?.id
    }, [collectionsQuery.data])

    const documentsQuery = useQuery({
        enabled: !!defaultCollectionId,
        queryKey: ['doc-flat', defaultCollectionId],
        queryFn: () => api.docCollections.listDocuments(defaultCollectionId!),
    })

    const tagsQuery = useQuery({
        enabled: !!defaultCollectionId,
        queryKey: ['doc-flat-tags', defaultCollectionId],
        queryFn: () => api.docCollections.listTags(defaultCollectionId!),
    })

    const allDocuments: DocumentItem[] = useMemo(() => documentsQuery.data?.documents || [], [documentsQuery.data?.documents])
    const tags: DocumentTagCount[] = useMemo(() => tagsQuery.data?.tags || [], [tagsQuery.data?.tags])
    const isLoading = collectionsQuery.isLoading || documentsQuery.isLoading || tagsQuery.isLoading

    const library = useDocLibrary(allDocuments, tags, locale, previewDocId)

    const hasError = collectionsQuery.isError || documentsQuery.isError || tagsQuery.isError
    const showLibraryControls = library.hasDocuments
    const showPreviewRail = library.hasDocuments && !hasError

    const selectionBarVisible = selectionMode && selectedIds.size > 0
    // T4-B：短选择走 ?assets= 深链，超 URL 预算走 selection_key handoff；
    // storage 不可用时只报错，不导航、不清空已选项。
    const extractParadigm = () => {
        const assets = library.feed
            .filter((entry) => selectedIds.has(entry.doc.id))
            .map((entry) => ({
                asset_kind: 'document' as const,
                id: entry.doc.id,
                name: entry.doc.title,
                description: entry.doc.markdown?.slice(0, 240),
            }))
        const result = buildDraftHref(assets, '/doc-collections')
        if (result.ok) {
            router.push(result.href)
        } else if (result.error !== 'empty-selection') {
            toast.error(t('paradigms.canvas.selectionHandoffError'))
        }
    }

    return (
        <main className="flex h-full min-h-0 overflow-hidden bg-white dark:bg-gray-950">
            <div
                className={cn(
                    'grid h-full min-h-0 flex-1 grid-cols-[minmax(0,1fr)] border-t border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-950',
                    showPreviewRail ? (library.previewOpen ? 'xl:grid-cols-[minmax(0,1fr)_360px]' : 'xl:grid-cols-[minmax(0,1fr)_44px]') : '',
                )}
            >
                <section className={cn('doc-collection-list-scroll min-h-0 min-w-0 overflow-y-auto overscroll-contain bg-white dark:bg-gray-950', selectionBarVisible && 'pb-28')}>
                    <div className="pwc">
                        {hasError ? (
                            <div className="pwc-empty">
                                <p style={{ color: 'var(--ink)' }}>
                                    {locale === 'zh' ? '文档库暂时无法加载。' : 'Document library could not be loaded.'}
                                </p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        collectionsQuery.refetch()
                                        documentsQuery.refetch()
                                        tagsQuery.refetch()
                                    }}
                                    className="load-more"
                                    style={{ marginTop: 16 }}
                                >
                                    {locale === 'zh' ? '重试' : 'Retry'}
                                </button>
                            </div>
                        ) : (
                            <div className={cn('doc-collection-index-grid min-h-0 lg:grid lg:items-start lg:gap-6', !showLibraryControls && 'doc-collection-index-grid-empty')}>
                                {showLibraryControls ? (
                                    <aside className="no-scrollbar hidden lg:sticky lg:top-0 lg:block lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain">
                                        <div className="mb-1 flex items-center justify-between px-1">
                                            <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                                                {locale === 'zh' ? '筛选' : 'Filters'}
                                            </span>
                                            {library.activeFilterCount > 0 ? (
                                                <button onClick={library.clearAllFilters} className="text-xs text-blue-600 hover:underline dark:text-blue-400">
                                                    {locale === 'zh' ? `清除 ${library.activeFilterCount}` : `Clear ${library.activeFilterCount}`}
                                                </button>
                                            ) : null}
                                        </div>
                                        <DocFilterRail library={library} locale={locale} isLoading={isLoading} />
                                    </aside>
                                ) : null}

                                <div className="min-w-0">
                                    <div className="flex items-start gap-2">
                                        <div className="min-w-0 flex-1">
                                            <DocToolbar library={library} locale={locale} isLoading={isLoading} />
                                        </div>
                                        <Button size="sm" variant="outline" className="mt-0.5 flex-none" onClick={() => { setSelectionMode((value) => !value); setSelectedIds(new Set()) }}><Sparkles className="mr-1 h-3.5 w-3.5" />{t(selectionMode ? 'paradigms.actions.cancel' : 'paradigms.actions.distill')}</Button>
                                    </div>

                                    <DocFilterChips library={library} locale={locale} />

                                    {showLibraryControls && library.filtersOpen ? (
                                        <div className="mb-4 rounded-xl border border-gray-100 px-3 lg:hidden dark:border-gray-800">
                                            <DocFilterRail library={library} locale={locale} isLoading={isLoading} />
                                        </div>
                                    ) : null}

                                    {isLoading ? (
                                        <div className="paper-list">
                                            {Array.from({ length: 5 }).map((_, index) => (
                                                <DocRowSkeleton key={index} />
                                            ))}
                                        </div>
                                    ) : library.feed.length === 0 ? (
                                        <div className="pwc-empty">
                                            {emptyMessage({ locale, search: library.search, activeTags: library.activeTags, source: library.source })}
                                            {library.activeFilterCount > 0 ? (
                                                <div>
                                                    <button className="chip-clear" style={{ marginTop: 10 }} onClick={library.clearAllFilters}>
                                                        {locale === 'zh' ? '清除筛选' : 'Clear filters'}
                                                    </button>
                                                </div>
                                            ) : null}
                                        </div>
                                    ) : (
                                        <>
                                            <div className="paper-list">
                                                {library.feed.slice(0, library.visible).map((entry) => (
                                                    <DocLibraryRow
                                                        key={entry.key}
                                                        doc={entry.doc}
                                                        locale={locale}
                                                        selectedTags={library.activeTags}
                                                        onPreview={() => library.selectDoc(entry.doc.id)}
                                                        onOpen={() => library.openDocument(entry.doc.id)}
                                                        onTagClick={library.onTagClick}
                                                        selected={selectedIds.has(entry.doc.id)}
                                                        onToggleSelect={selectionMode ? () => setSelectedIds((current) => { const next = new Set(current); next.has(entry.doc.id) ? next.delete(entry.doc.id) : next.add(entry.doc.id); return next }) : undefined}
                                                    />
                                                ))}
                                            </div>
                                            {library.visible < library.feed.length ? (
                                                <div style={{ marginTop: 28, display: 'flex', justifyContent: 'center' }}>
                                                    <button className="load-more" onClick={library.loadMore}>
                                                        {locale === 'zh' ? `加载更多 ${library.feed.length - library.visible}` : `Load more ${library.feed.length - library.visible}`}
                                                    </button>
                                                </div>
                                            ) : null}
                                        </>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </section>

                {showPreviewRail ? (
                    <DocPreviewRail
                        doc={library.selectedDoc}
                        locale={locale}
                        open={library.previewOpen}
                        onOpenChange={library.setPreviewOpen}
                    />
                ) : null}
            </div>
            {selectionBarVisible ? <div className="fixed inset-x-0 bottom-5 z-30 mx-auto flex w-fit items-center gap-3 rounded-xl border border-blue-200 bg-white px-4 py-3 shadow-lg"><span className="text-sm font-medium">{locale === 'zh' ? `已圈选 ${selectedIds.size} 个资产` : `${selectedIds.size} assets selected`}</span><Button size="sm" onClick={extractParadigm}><Sparkles className="mr-1.5 h-3.5 w-3.5" />{locale === 'zh' ? '✦ 提取范式' : '✦ Extract paradigm'}</Button></div> : null}
        </main>
    )
}
