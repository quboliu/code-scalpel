'use client'

type Props = {
    /** All known tags in the current view (deduplicated upstream). */
    available: string[]
    /** Selected tag set; AND semantics enforced server-side. */
    selected: string[]
    onToggle: (tag: string) => void
    onClear?: () => void
    max?: number
}

/**
 * TagFilter renders a row of toggleable chips. Tags overflow into a +N
 * "more" pseudo-chip; clicking the +N currently does nothing (the V3-α
 * intent is just to surface "there are more"; full overflow popover lives
 * in the management page in P5-β if needed).
 */
export function TagFilter({ available, selected, onToggle, onClear, max = 12 }: Props) {
    if (available.length === 0) return null
    const visible = available.slice(0, max)
    const hiddenCount = Math.max(0, available.length - visible.length)
    const selectedSet = new Set(selected)

    return (
        <div className="flex flex-wrap items-center gap-1">
            {visible.map((tag) => {
                const active = selectedSet.has(tag)
                return (
                    <button
                        key={tag}
                        type="button"
                        onClick={() => onToggle(tag)}
                        className={`rounded-full border px-2 py-0.5 text-[11px] transition ${
                            active
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground'
                        }`}
                    >
                        {tag}
                    </button>
                )
            })}
            {hiddenCount > 0 ? (
                <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                    +{hiddenCount}
                </span>
            ) : null}
            {selected.length > 0 && onClear ? (
                <button
                    type="button"
                    onClick={onClear}
                    className="text-[11px] text-muted-foreground underline-offset-2 hover:underline"
                >
                    清空
                </button>
            ) : null}
        </div>
    )
}
