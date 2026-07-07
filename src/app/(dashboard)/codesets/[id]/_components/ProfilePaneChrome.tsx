'use client'

import { ChevronsLeft, ChevronsRight, type LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

export function ProfilePaneHeader({
    icon: Icon,
    title,
    meta,
    side,
    onCollapse,
}: {
    icon: LucideIcon
    title: string
    meta?: string | number
    side: 'left' | 'right'
    onCollapse: () => void
}) {
    const CollapseIcon = side === 'left' ? ChevronsLeft : ChevronsRight

    return (
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-[var(--fb-border)] px-3">
            <div className="flex min-w-0 items-center gap-2">
                <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--fb-text-muted)]" strokeWidth={1.8} />
                <span className="truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--fb-text-heading)]">{title}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
                {meta ? <span className="text-[10px] text-[var(--fb-text-muted)]">{meta}</span> : null}
                <button
                    type="button"
                    onClick={onCollapse}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gray-50 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300"
                    aria-label={side === 'left' ? 'Collapse outline' : 'Collapse source files'}
                    title={side === 'left' ? 'Collapse outline' : 'Collapse source files'}
                >
                    <CollapseIcon className="h-4 w-4" strokeWidth={2.1} />
                </button>
            </div>
        </div>
    )
}

export function ProfileCollapsedRail({
    side,
    title,
    icon: Icon,
    onOpen,
}: {
    side: 'left' | 'right'
    title: string
    icon: LucideIcon
    onOpen: () => void
}) {
    const OpenIcon = side === 'left' ? ChevronsRight : ChevronsLeft
    return (
        <aside
            className={cn(
                'hidden min-h-0 bg-white lg:flex lg:flex-col lg:items-center',
                side === 'left' ? 'border-r border-[var(--fb-border)]' : 'border-l border-[var(--fb-border)]',
            )}
        >
            <div className="flex h-11 w-full items-center justify-center border-b border-[var(--fb-border)]">
                <button
                    type="button"
                    onClick={onOpen}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gray-50 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300"
                    aria-label={`Open ${title}`}
                    title={`Open ${title}`}
                >
                    <OpenIcon className="h-4 w-4" strokeWidth={2.1} />
                </button>
            </div>
            <div className="mt-3 flex flex-col items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--fb-text-muted)]">
                <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                <span className="[writing-mode:vertical-rl]">{title}</span>
            </div>
        </aside>
    )
}
