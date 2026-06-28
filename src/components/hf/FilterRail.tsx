'use client'

import { useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface FilterRailItem {
    id: string
    label: ReactNode
    count?: number
    selected: boolean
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
}

export interface FilterRailProps {
    title?: ReactNode
    activeCount?: number
    sections: FilterRailSection[]
    clearLabel?: ReactNode
    onClear?: () => void
    className?: string
}

export function FilterRail({ title, activeCount = 0, sections, clearLabel, onClear, className }: FilterRailProps) {
    return (
        <aside className={cn('bg-white text-sm text-gray-950 dark:bg-gray-950 dark:text-gray-100', className)}>
            {(title || onClear) && (
                <div className="mb-1 flex items-center justify-between gap-3 px-1">
                    {title && (
                        <div className="flex items-center gap-2">
                            <h2 className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{title}</h2>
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
                <FilterRailFacet key={section.id} section={section} />
            ))}
        </aside>
    )
}

function FilterRailFacet({ section }: { section: FilterRailSection }) {
    const [open, setOpen] = useState(true)
    const liveItems = section.items.filter((item) => !item.disabled || item.selected || (item.count ?? 0) > 0)
    const selectedCount = liveItems.filter((item) => item.selected).length

    if (!liveItems.length) return null

    return (
        <section className="border-b border-gray-100 py-3 dark:border-gray-800">
            <button type="button" onClick={() => setOpen((value) => !value)} className="mb-2 flex w-full items-center gap-1.5 px-1 text-left">
                <span className="text-[13px] font-semibold text-gray-900 dark:text-gray-100">{section.title}</span>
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
                <div className="flex flex-wrap gap-1.5 px-1">
                    {liveItems.map((item) => (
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
                            {item.color ? (
                                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                            ) : item.icon ? (
                                <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center text-gray-400">{item.icon}</span>
                            ) : null}
                            <span className="truncate">{item.label}</span>
                            {item.count !== undefined && <span className="text-gray-400">{item.count}</span>}
                        </button>
                    ))}
                </div>
            )}
        </section>
    )
}
