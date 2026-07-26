'use client'

const TREE_ROWS = [
    { indent: 0, width: 74 },
    { indent: 1, width: 56 },
    { indent: 1, width: 68 },
    { indent: 2, width: 48 },
    { indent: 2, width: 62 },
    { indent: 1, width: 52 },
    { indent: 2, width: 70 },
    { indent: 0, width: 58 },
    { indent: 1, width: 64 },
    { indent: 2, width: 44 },
]

const CODE_LINES = [68, 42, 82, 55, 74, 36, 90, 63, 47, 79, 52, 66, 38, 72]

interface LoadingStateProps {
    ariaLabel: string
}

export function TreeLoadingSkeleton({ ariaLabel }: LoadingStateProps) {
    return (
        <div
            role="status"
            aria-busy="true"
            aria-label={ariaLabel}
            data-testid="file-browser-tree-loading"
            className="flex h-full flex-col bg-[var(--fb-bg-secondary)]"
        >
            <div aria-hidden="true" className="flex min-h-0 flex-1 flex-col">
                <div className="shrink-0 space-y-1.5 px-2 pb-1 pt-2">
                    <div className="flex items-center justify-between px-1">
                        <div className="h-3 w-20 rounded bg-[var(--fb-bg-tertiary)] motion-safe:animate-pulse" />
                        <div className="h-2.5 w-10 rounded bg-[var(--fb-bg-tertiary)] motion-safe:animate-pulse" />
                    </div>
                    <div className="h-6 rounded border border-transparent bg-[var(--fb-bg-input)] motion-safe:animate-pulse" />
                    <div className="flex items-center gap-1.5 px-1">
                        <div className="h-3.5 w-3.5 rounded bg-[var(--fb-bg-tertiary)] motion-safe:animate-pulse" />
                        <div className="h-2.5 w-16 rounded bg-[var(--fb-bg-tertiary)] motion-safe:animate-pulse" />
                    </div>
                </div>

                <div className="min-h-0 flex-1 space-y-1.5 px-2 pt-2">
                    {TREE_ROWS.map((row, index) => (
                        <div key={`${row.indent}-${row.width}-${index}`} className="flex items-center gap-1.5" style={{ paddingLeft: `${row.indent * 14}px` }}>
                            <div className="h-3.5 w-3.5 shrink-0 rounded bg-[var(--fb-bg-tertiary)] motion-safe:animate-pulse" />
                            <div className="h-3 rounded bg-[var(--fb-bg-tertiary)] motion-safe:animate-pulse" style={{ width: `${row.width}%` }} />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

export function ContentLoadingSkeleton({ ariaLabel }: LoadingStateProps) {
    return (
        <div
            role="status"
            aria-busy="true"
            aria-label={ariaLabel}
            data-testid="file-browser-content-loading"
            className="flex h-full flex-col bg-[var(--fb-bg)]"
        >
            <div aria-hidden="true" className="flex min-h-0 flex-1">
                <div className="flex w-12 shrink-0 flex-col items-end gap-2 border-r border-[var(--fb-border)] px-2 py-3">
                    {CODE_LINES.map((_, index) => (
                        <div key={`gutter-${index}`} className="h-3 w-5 rounded bg-[var(--fb-bg-tertiary)] motion-safe:animate-pulse" />
                    ))}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2 px-4 py-3">
                    {CODE_LINES.map((width, index) => (
                        <div key={`line-${width}-${index}`} className="h-3 rounded bg-[var(--fb-bg-tertiary)] motion-safe:animate-pulse" style={{ width: `${width}%` }} />
                    ))}
                </div>
            </div>
        </div>
    )
}
