import type { ReactNode } from 'react'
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
        <aside className={cn('space-y-4 bg-white text-sm lg:border-r lg:border-black/[0.06] lg:pr-4', className)}>
            {(title || onClear) && (
                <div className="flex items-center justify-between gap-3 px-1">
                    {title && (
                        <div className="flex items-center gap-2">
                            <h2 className="text-sm font-semibold text-neutral-900">{title}</h2>
                            {activeCount > 0 && (
                                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground">
                                    {activeCount}
                                </span>
                            )}
                        </div>
                    )}
                    {onClear && activeCount > 0 && (
                        <button
                            type="button"
                            onClick={onClear}
                            className="text-[12px] text-neutral-500 underline-offset-2 hover:text-neutral-900 hover:underline"
                        >
                            {clearLabel}
                        </button>
                    )}
                </div>
            )}

            {sections.map((section) => (
                <section key={section.id}>
                    <h3 className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                        {section.title}
                    </h3>
                    <div className="space-y-0.5">
                        {section.items.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                aria-pressed={item.selected}
                                disabled={item.disabled}
                                title={item.title}
                                onClick={item.onToggle}
                                className={cn(
                                    'flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                                    item.selected
                                        ? 'bg-neutral-100 text-neutral-950 shadow-inner'
                                        : 'text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950'
                                )}
                            >
                                <span className="flex h-4 w-4 shrink-0 items-center justify-center text-neutral-400">
                                    {item.color ? (
                                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                                    ) : item.icon ? (
                                        item.icon
                                    ) : (
                                        <span className="h-1.5 w-1.5 rounded-full bg-neutral-300" />
                                    )}
                                </span>
                                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                                {item.count !== undefined && (
                                    <span className="shrink-0 text-[11px] tabular-nums text-neutral-400">{item.count}</span>
                                )}
                            </button>
                        ))}
                    </div>
                </section>
            ))}
        </aside>
    )
}
