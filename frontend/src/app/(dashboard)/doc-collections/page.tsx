'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Sparkles } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, type DocumentItem, type DocumentTagCount } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { buildDraftHref } from '@/modules/paradigms/draft-navigation'
import { SelectionActionBar } from '@/components/hf/SelectionActionBar'
import { emptyMessage } from './_components/doc-collections-model'
import { DocFilterChips } from './_components/doc-filter-chips'
import { DocFilterRail } from './_components/doc-filter-rail'
import { DocLibraryRow, DocRowSkeleton } from './_components/doc-library-row'
import { DocPreviewRail } from './_components/doc-preview-rail'
import { DocToolbar } from './_components/doc-toolbar'
import { useDocLibrary } from './_components/use-doc-library'
import { Button } from '@/components/ui/button'

// T8-G：原 globals.css 的 paper-list/pwc-empty/chip-clear/load-more/doc-collection-index-grid
// 全部迁移为组件内 token utilities（消费 .pwc 提供的 CSS 变量），globals.css 定义已删除。
const PAPER_LIST_CLASS = 'flex flex-col'
const PWC_EMPTY_CLASS =
    'p-12 rounded-lg border border-dashed [border-color:var(--hairline-strong)] text-center [font-family:var(--serif)] [color:var(--ink-soft)]'
const CHIP_CLEAR_CLASS =
    'cursor-pointer border-none bg-transparent [font-family:var(--mono)] text-[11px] [color:var(--accent-text)] hover:underline'
const LOAD_MORE_CLASS =
    'cursor-pointer rounded border [border-color:var(--hairline-strong)] [background-color:var(--bg-elevated)] px-4 py-2 [font-family:var(--mono)] text-[11px] [color:var(--ink-soft)] transition-colors hover:[border-color:var(--ink)] hover:[color:var(--ink)]'
// 筛选栏宽度随视口四分之一收缩，并在 xl(1280)/2xl(1536) 上限处封顶——与原
// .doc-collection-index-grid 的 calc + 两档 media query 一一对应。
const INDEX_GRID_COLUMNS =
    'lg:grid-cols-[minmax(calc((100vw_-_18.5rem)_/_4_+_3rem_-_1.5px),calc((100vw_-_18.5rem)_/_4_+_3rem_-_1.5px))_minmax(0,1fr)] xl:grid-cols-[minmax(calc((1280px_-_18.5rem)_/_4_+_3rem_-_1.5px),calc((1280px_-_18.5rem)_/_4_+_3rem_-_1.5px))_minmax(0,1fr)] 2xl:grid-cols-[minmax(calc((1536px_-_18.5rem)_/_4_+_3rem_-_1.5px),calc((1536px_-_18.5rem)_/_4_+_3rem_-_1.5px))_minmax(0,1fr)]'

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
                <div className={PAPER_LIST_CLASS}>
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
    const pathname = usePathname()
    const searchParams = useSearchParams()
    // 预览选中文档以 URL `?doc=` 为外部选择意图，交给 useDocLibrary 派生与回落。
    const previewDocId = searchParams.get('doc')
    const [selectionMode, setSelectionMode] = useState(false)
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

    const collectionsQuery = useQuery({
        queryKey: ['doc-collections-resolve-default'],
        queryFn: () => api.docCollections.list(),
        // 默认 collection 很少变化：十分钟内复用缓存，不做 sessionStorage 持久化。
        staleTime: 10 * 60 * 1000,
    })
    const collectionIds = useMemo(
        () => (collectionsQuery.data?.collections || []).map(collection => collection.id).sort(),
        [collectionsQuery.data],
    )
    const documentsQuery = useQuery({
        enabled: collectionsQuery.isSuccess,
        queryKey: ['doc-flat', collectionIds],
        queryFn: async () => {
            const pages = await Promise.all(collectionIds.map(id => api.docCollections.listDocuments(id)))
            return pages.flatMap(page => page.documents || [])
        },
    })
    const tagsQuery = useQuery({
        enabled: collectionsQuery.isSuccess,
        queryKey: ['doc-flat-tags', collectionIds],
        queryFn: async () => {
            const pages = await Promise.all(collectionIds.map(id => api.docCollections.listTags(id)))
            const merged = new Map<string, DocumentTagCount>()
            for (const page of pages) {
                for (const tag of page.tags || []) {
                    const existing = merged.get(tag.name)
                    merged.set(tag.name, existing ? { ...existing, count: existing.count + tag.count } : tag)
                }
            }
            return Array.from(merged.values())
        },
    })
    const allDocuments: DocumentItem[] = useMemo(() => documentsQuery.data || [], [documentsQuery.data])
    const tags: DocumentTagCount[] = useMemo(() => tagsQuery.data || [], [tagsQuery.data])
    const isLoading = collectionsQuery.isLoading || documentsQuery.isLoading || tagsQuery.isLoading

    const library = useDocLibrary(allDocuments, tags, locale, previewDocId)

    const hasError = collectionsQuery.isError || documentsQuery.isError || tagsQuery.isError
    const showLibraryControls = library.hasDocuments
    const showPreviewRail = library.hasDocuments && !hasError

    // 预览 URL 闭环：selectDoc（useDocLibrary）负责写入 ?doc=；这里负责清参——
    // 关闭预览、或参数失效（id 不在当前 feed，如分享后文档被删/被筛掉）时移除，
    // replace + scroll:false 不产生 history 噪音。
    const clearPreviewParam = () => {
        if (!searchParams.get('doc')) return
        const params = new URLSearchParams(searchParams.toString())
        params.delete('doc')
        const query = params.toString()
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
    }
    useEffect(() => {
        if (!previewDocId || isLoading) return
        if (library.feed.some((entry) => entry.doc.id === previewDocId)) return
        const params = new URLSearchParams(searchParams.toString())
        params.delete('doc')
        const query = params.toString()
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
    }, [previewDocId, isLoading, library.feed, searchParams, pathname, router])

    const handlePreviewOpenChange = (open: boolean) => {
        library.setPreviewOpen(open)
        if (!open) clearPreviewParam()
    }

    // 移动端（<xl）无右轨，显式预览意图（?doc= 有效）以底部抽屉呈现；刷新/分享可恢复。
    const mobilePreviewOpen =
        showPreviewRail && !!previewDocId && library.feed.some((entry) => entry.doc.id === previewDocId)

    // ESC 退出圈选：清空选择并恢复常规模式（与 /codesets、/diagram-sets 同一契约）。
    useEffect(() => {
        if (!selectionMode) return
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setSelectionMode(false)
                setSelectedIds(new Set())
            }
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [selectionMode])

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
                            <div className={PWC_EMPTY_CLASS}>
                                <p className="[color:var(--ink)]">
                                    {locale === 'zh' ? '文档库暂时无法加载。' : 'Document library could not be loaded.'}
                                </p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        collectionsQuery.refetch()
                                        documentsQuery.refetch()
                                        tagsQuery.refetch()
                                    }}
                                    className={cn(LOAD_MORE_CLASS, 'mt-4')}
                                >
                                    {locale === 'zh' ? '重试' : 'Retry'}
                                </button>
                            </div>
                        ) : (
                            <div className={cn('min-h-0 lg:grid lg:items-start lg:gap-6', showLibraryControls ? INDEX_GRID_COLUMNS : 'lg:grid-cols-[minmax(0,1fr)]')}>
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

                                    {selectionMode ? (
                                        <p
                                            role="status"
                                            aria-live="polite"
                                            className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200"
                                        >
                                            {t('docCollections.selectionModeHint')}
                                        </p>
                                    ) : null}

                                    <DocFilterChips library={library} locale={locale} />

                                    {showLibraryControls && library.filtersOpen ? (
                                        <div className="mb-4 rounded-xl border border-gray-100 px-3 lg:hidden dark:border-gray-800">
                                            <DocFilterRail library={library} locale={locale} isLoading={isLoading} />
                                        </div>
                                    ) : null}

                                    {isLoading ? (
                                        <div className={PAPER_LIST_CLASS}>
                                            {Array.from({ length: 5 }).map((_, index) => (
                                                <DocRowSkeleton key={index} />
                                            ))}
                                        </div>
                                    ) : library.feed.length === 0 ? (
                                        <div className={PWC_EMPTY_CLASS}>
                                            {emptyMessage({ locale, search: library.search, activeTags: library.activeTags, source: library.source })}
                                            {library.activeFilterCount > 0 ? (
                                                <div>
                                                    <button className={cn(CHIP_CLEAR_CLASS, 'mt-2.5')} onClick={library.clearAllFilters}>
                                                        {locale === 'zh' ? '清除筛选' : 'Clear filters'}
                                                    </button>
                                                </div>
                                            ) : null}
                                        </div>
                                    ) : (
                                        <>
                                            <div className={PAPER_LIST_CLASS}>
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
                                                <div className="mt-7 flex justify-center">
                                                    <button type="button" className={LOAD_MORE_CLASS} onClick={library.loadMore}>
                                                        {t('docCollections.loadMore', { count: library.feed.length - library.visible })}
                                                    </button>
                                                </div>
                                            ) : null}
                                            <span role="status" aria-live="polite" className="sr-only">
                                                {t('docCollections.loadMoreAnnouncement', { visible: Math.min(library.visible, library.feed.length), total: library.feed.length })}
                                            </span>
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
                        onOpenChange={handlePreviewOpenChange}
                        mobileOpen={mobilePreviewOpen}
                        onMobileClose={clearPreviewParam}
                    />
                ) : null}
            </div>
            {selectionBarVisible ? (
                <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                    <SelectionActionBar
                        count={selectedIds.size}
                        label={t('docCollections.selectionBarLabel')}
                        clearLabel={t('cards.common.clearSelection')}
                        formatCount={(count) => t('docCollections.selectedCount', { count })}
                        onClear={() => setSelectedIds(new Set())}
                        primaryAction={
                            <Button size="sm" onClick={extractParadigm}>
                                <Sparkles className="mr-1.5 h-3.5 w-3.5" />{t('docCollections.extractParadigm')}
                            </Button>
                        }
                        className="w-fit shadow-lg"
                    />
                </div>
            ) : null}
        </main>
    )
}
