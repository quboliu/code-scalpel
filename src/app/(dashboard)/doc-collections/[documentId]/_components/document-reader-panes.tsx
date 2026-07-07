'use client'

import { ChevronsLeft, ChevronsRight, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export function ReaderPaneHeader({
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
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-gray-100 px-3 dark:border-gray-800">
            <div className="flex min-w-0 items-center gap-2">
                <Icon className="h-3.5 w-3.5 shrink-0 text-gray-400" strokeWidth={1.8} />
                <span className="truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-600 dark:text-gray-300">{title}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
                {meta ? <span className="text-[10px] text-gray-400">{meta}</span> : null}
                <button
                    type="button"
                    onClick={onCollapse}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gray-50 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 dark:bg-gray-900 dark:hover:bg-gray-800 dark:hover:text-gray-100"
                    aria-label={side === 'left' ? 'Collapse outline' : 'Collapse side panel'}
                    title={side === 'left' ? 'Collapse outline' : 'Collapse side panel'}
                >
                    <CollapseIcon className="h-4 w-4" strokeWidth={2.1} />
                </button>
            </div>
        </div>
    )
}

export function ReaderCollapsedRail({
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
                'hidden min-h-0 bg-white lg:flex lg:flex-col lg:items-center dark:bg-gray-950',
                side === 'left' ? 'border-r border-gray-100 dark:border-gray-800' : 'border-l border-gray-100 dark:border-gray-800',
            )}
        >
            <div className="flex h-11 w-full items-center justify-center border-b border-gray-100 dark:border-gray-800">
                <button
                    type="button"
                    onClick={onOpen}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gray-50 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 dark:bg-gray-900 dark:hover:bg-gray-800 dark:hover:text-gray-100"
                    aria-label={`Open ${title}`}
                    title={`Open ${title}`}
                >
                    <OpenIcon className="h-4 w-4" strokeWidth={2.1} />
                </button>
            </div>
            <div className="mt-3 flex flex-col items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-gray-400">
                <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                <span className="[writing-mode:vertical-rl]">{title}</span>
            </div>
        </aside>
    )
}
