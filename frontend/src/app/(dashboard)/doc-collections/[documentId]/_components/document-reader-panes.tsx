'use client'

import { ChevronsLeft, ChevronsRight, type LucideIcon } from 'lucide-react'
import { PaneRailChrome } from '@/components/hf/PaneRailChrome'

export function ReaderPaneHeader({
    icon: Icon,
    title,
    meta,
    side,
    collapseLabel,
    onCollapse,
}: {
    icon: LucideIcon
    title: string
    meta?: string | number
    side: 'left' | 'right'
    /** 折叠按钮的可访问名（必填）：由调用方按 locale 提供，不再硬编码英文。 */
    collapseLabel: string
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
                    aria-label={collapseLabel}
                    title={collapseLabel}
                >
                    <CollapseIcon className="h-4 w-4" strokeWidth={2.1} />
                </button>
            </div>
        </div>
    )
}

/**
 * 折叠轨：统一收编到共享 `PaneRailChrome`（aria-expanded / aria-controls /
 * 折叠态 hidden 面板均由共享件保证）。toggleLabel 必填，由调用方按 locale 提供。
 */
export function ReaderCollapsedRail({
    side,
    title,
    icon: Icon,
    toggleLabel,
    onOpen,
}: {
    side: 'left' | 'right'
    title: string
    icon: LucideIcon
    /** 展开按钮的可访问名（必填）：共享件不拼接英文默认。 */
    toggleLabel: string
    onOpen: () => void
}) {
    return (
        <PaneRailChrome
            side={side}
            title={title}
            expanded={false}
            onToggle={() => onOpen()}
            aria-controls={`doc-reader-${side}-panel`}
            toggleLabel={toggleLabel}
            toggleIcon={<Icon className="h-4 w-4" aria-hidden="true" />}
            className="hidden bg-white lg:flex dark:bg-gray-950"
        />
    )
}
