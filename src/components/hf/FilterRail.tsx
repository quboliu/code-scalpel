'use client'

import { useState, type ReactNode } from 'react'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export interface FilterRailItem {
    id: string
    label: ReactNode
    count?: number
    selected: boolean
    countAsActive?: boolean
    onToggle: () => void
    color?: string
    icon?: ReactNode
    disabled?: boolean
    title?: string
}

export interface FilterRailSection {
    id: string
    title: ReactNode
    items: FilterRailItem[]
    badge?: ReactNode
    content?: ReactNode
    searchable?: boolean
    searchPlaceholder?: string
    showLessLabel?: ReactNode
    showMoreLabel?: (count: number) => ReactNode
    defaultOpen?: boolean
}

export interface FilterRailProps {
    title?: ReactNode
    activeCount?: number
    sections: FilterRailSection[]
    clearLabel?: ReactNode
    onClear?: () => void
    className?: string
    showCounts?: boolean
    facetButtonClassName?: string
}

export function FilterRail({
    title,
    activeCount = 0,
    sections,
    clearLabel,
    onClear,
    className,
    showCounts = true,
    facetButtonClassName = 'leading-[21px]',
}: FilterRailProps) {
    return (
        <aside className={cn('bg-white text-sm text-gray-950 dark:bg-gray-950 dark:text-gray-100', className)}>
            {(title || onClear) && (
                <div className="mb-1 flex items-center justify-between gap-3 px-1">
                    {title && (
                        <div className="flex items-center gap-2">
                            <span className="text-[11px] font-semibold uppercase leading-[16.5px] tracking-wide text-gray-400">{title}</span>
                            {activeCount > 0 && (
                                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-black px-1 text-[10px] font-semibold leading-none text-white dark:bg-white dark:text-black">
                                    {activeCount}
                                </span>
                            )}
                        </div>
                    )}
                    {onClear && activeCount > 0 && (
                        <button
                            type="button"
                            onClick={onClear}
                            className="text-[12px] text-gray-500 underline-offset-2 hover:text-gray-900 hover:underline"
                        >
                            {clearLabel}
                        </button>
                    )}
                </div>
            )}

            {sections.map((section) => (
                <FilterRailFacet key={section.id} section={section} showCounts={showCounts} facetButtonClassName={facetButtonClassName} />
            ))}
        </aside>
    )
}

function FilterRailFacet({ section, showCounts, facetButtonClassName }: { section: FilterRailSection; showCounts: boolean; facetButtonClassName: string }) {
    const { t } = useI18n()
    const [open, setOpen] = useState(section.defaultOpen ?? true)
    const [query, setQuery] = useState('')
    const [showAll, setShowAll] = useState(false)

    if (section.content) {
        return (
            <section className="border-b border-gray-100 py-3 dark:border-gray-800">
                <div className="mb-2 flex w-full items-center gap-1.5 px-1 text-left leading-[21px]">
                    <span className="text-[13px] font-semibold leading-[19.5px] text-gray-900 dark:text-gray-100">{section.title}</span>
                    {section.badge ? (
                        <span className="rounded-full bg-black px-1.5 text-[10px] text-white dark:bg-white dark:text-black">
                            {section.badge}
                        </span>
                    ) : null}
                </div>
                <div className="px-1">{section.content}</div>
            </section>
        )
    }

    const liveItems = section.items.filter((item) => !item.disabled || item.selected || (item.count ?? 0) > 0)
    const selectedCount = liveItems.filter((item) => item.selected && item.countAsActive !== false).length

    if (!liveItems.length) return null

    const trimmedQuery = query.trim().toLowerCase()
    const filteredItems = trimmedQuery
        ? liveItems.filter((item) => String(item.label).toLowerCase().includes(trimmedQuery))
        : liveItems
    const limit = 12
    const visibleItems = showAll ? filteredItems : filteredItems.slice(0, limit)
    const titleText = typeof section.title === 'string' ? section.title : ''

    return (
        <section className="border-b border-gray-100 py-3 dark:border-gray-800">
            <button type="button" onClick={() => setOpen((value) => !value)} className={cn('mb-2 flex w-full items-center gap-1.5 px-1 text-left', facetButtonClassName)}>
                <span className="text-[13px] font-semibold leading-[19.5px] text-gray-900 dark:text-gray-100">{section.title}</span>
                {selectedCount > 0 && (
                    <span className="rounded-full bg-black px-1.5 text-[10px] leading-4 text-white dark:bg-white dark:text-black">
                        {selectedCount}
                    </span>
                )}
                <svg
                    className={cn('ml-auto h-3.5 w-3.5 flex-none text-gray-400 transition-transform', open && 'rotate-90')}
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden="true"
                >
                    <path d="M6 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            </button>

            {open && (
                <div className="px-1">
                    {section.searchable && liveItems.length > limit ? (
                        <input
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder={section.searchPlaceholder ?? t('workbench.picker.filterFacetByName', { title: titleText })}
                            className="mb-2 h-7 w-full rounded-full border border-gray-200/70 bg-white pl-3 pr-3 text-sm placeholder-gray-400 outline-none dark:border-gray-700 dark:bg-gray-950"
                        />
                    ) : null}
                    <div className="flex flex-wrap gap-1.5">
                        {visibleItems.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                aria-pressed={item.selected}
                                disabled={item.disabled}
                                title={item.title}
                                onClick={item.onToggle}
                                className={cn(
                                    'tag max-w-full disabled:cursor-not-allowed disabled:opacity-50',
                                    item.selected ? 'tag-active' : 'tag-white',
                                )}
                            >
                                {item.icon ? (
                                    <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">{item.icon}</span>
                                ) : item.color ? (
                                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                                ) : null}
                                <span className="truncate">{item.label}</span>
                                {showCounts && item.count !== undefined ? <span className="text-gray-400">{item.count}</span> : null}
                            </button>
                        ))}
                        {filteredItems.length > limit ? (
                            <button type="button" onClick={() => setShowAll((value) => !value)} className="tag tag-white text-blue-600 dark:text-blue-400">
                                {showAll
                                    ? (section.showLessLabel ?? t('workbench.picker.showLess'))
                                    : (section.showMoreLabel?.(filteredItems.length - limit) ?? `+ ${filteredItems.length - limit}`)}
                            </button>
                        ) : null}
                    </div>
                </div>
            )}
        </section>
    )
}
