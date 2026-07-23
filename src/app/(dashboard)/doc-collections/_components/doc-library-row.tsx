'use client'

import { useMemo } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import type { DocumentItem } from '@/lib/api'
import { formatDate } from '@/lib/utils'
import { cn } from '@/lib/utils'
import { useI18n, type Locale } from '@/lib/i18n'
import { extractFirstParagraph } from '@/lib/tag-color'
import { articleTagColor, compactNumber, countModules } from './doc-collections-model'

export function DocRowSkeleton() {
    return (
        <div className="paper-card">
            <Skeleton className="h-[132px] w-[96px] rounded-sm sm:h-[190px] sm:w-[140px]" />
            <div className="min-w-0 space-y-3 pt-1">
                <Skeleton className="h-3 w-32 rounded" />
                <Skeleton className="h-7 w-4/5 rounded" />
                <Skeleton className="h-4 w-full rounded" />
                <Skeleton className="h-4 w-11/12 rounded" />
                <Skeleton className="h-4 w-2/3 rounded" />
            </div>
        </div>
    )
}

function DocThumb({ doc, previewLabel, onPreview }: { doc: DocumentItem; previewLabel: string; onPreview: () => void }) {
    return (
        <div className="paper-thumb-wrap">
            {/* T8-G：缩略区是「预览」的显式触发点（键盘可达）；点击打开详情已移交给标题。 */}
            <div
                className="paper-thumb-card"
                role="button"
                tabIndex={0}
                aria-label={previewLabel}
                onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        event.stopPropagation()
                        onPreview()
                    }
                }}
            >
                <div className="tt-kicker">{doc.icon ? `${doc.icon} ` : ''}Article</div>
                <div className="tt-title">{doc.title || 'Untitled'}</div>
                <div className="tt-rule" />
                <div className="tt-body">{extractFirstParagraph(doc.markdown || '', 260)}</div>
            </div>
        </div>
    )
}

export function DocLibraryRow({
    doc,
    locale,
    selectedTags,
    onPreview,
    onOpen,
    onTagClick,
    selected = false,
    onToggleSelect,
}: {
    doc: DocumentItem
    locale: Locale
    selectedTags: Set<string>
    onPreview: () => void
    onOpen: () => void
    onTagClick: (tag: string) => void
    selected?: boolean
    onToggleSelect?: () => void
}) {
    const { t } = useI18n()
    const summary = useMemo(() => extractFirstParagraph(doc.markdown || '', 320), [doc.markdown])
    const modules = countModules(doc)
    const tags = (doc.tags || []).slice(0, 6)
    const title = doc.title || (locale === 'zh' ? '无标题' : 'Untitled')
    // 预览与打开是两个不同动作，aria 名称必须可区分。
    const previewLabel = t('docCollections.previewDocument', { title })
    const openLabel = t('docCollections.openDocument', { title })

    return (
        <article
            // T8-G：不再 hover/focus 自动刷新预览；明确点击行（或缩略区）才预览。
            onClick={onPreview}
            className="paper-card cursor-pointer"
        >
            {onToggleSelect ? <label className="absolute z-10 m-3 flex cursor-pointer items-center gap-1 rounded bg-white/90 px-2 py-1 text-xs shadow-sm dark:bg-gray-950/90"><input type="checkbox" checked={selected} onChange={onToggleSelect} onClick={(event) => event.stopPropagation()} />{locale === 'zh' ? '圈选' : 'Select'}</label> : null}
            <DocThumb doc={doc} previewLabel={previewLabel} onPreview={onPreview} />
            <div className="paper-body">
                <div className="paper-body-main">
                    <div className="paper-meta-line">
                        <span>{formatDate(doc.updated_at, locale)}</span>
                        <span className="sep">·</span>
                        <span>{locale === 'zh' ? `${doc.word_count || 0} 字` : `${compactNumber(doc.word_count || 0)} words`}</span>
                        {doc.is_pinned ? (
                            <>
                                <span className="sep">·</span>
                                <span className="accent">{locale === 'zh' ? '置顶' : 'Pinned'}</span>
                            </>
                        ) : null}
                        {modules > 0 ? (
                            <>
                                <span className="sep">·</span>
                                <span>{modules} {locale === 'zh' ? '模块' : 'modules'}</span>
                            </>
                        ) : null}
                    </div>
                    <h3
                        className="paper-title"
                        role="button"
                        tabIndex={0}
                        aria-label={openLabel}
                        onClick={(event) => {
                            event.stopPropagation()
                            onOpen()
                        }}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault()
                                event.stopPropagation()
                                onOpen()
                            }
                        }}
                    >
                        {title}
                    </h3>
                    {summary ? <p className="paper-abstract">{summary}</p> : null}
                    {tags.length > 0 ? (
                        <div className="paper-tags">
                            {tags.map((tag) => {
                                const color = articleTagColor(tag)
                                return (
                                    <button
                                        type="button"
                                        key={tag}
                                        className={cn('tag-chip', selectedTags.has(tag) && 'sel')}
                                        style={{ background: color.bg, color: color.fg }}
                                        aria-pressed={selectedTags.has(tag)}
                                        onClick={(event) => {
                                            event.stopPropagation()
                                            onTagClick(tag)
                                        }}
                                    >
                                        <span className="dot" />
                                        {tag}
                                    </button>
                                )
                            })}
                        </div>
                    ) : null}
                </div>
            </div>
        </article>
    )
}
