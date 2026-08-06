'use client'

import { Slash, X } from 'lucide-react'

/**
 * CommandChip — the arm-the-turn mode chip for a selected `/` skill command
 * (ADR 0015 §八, flavor B). Selecting a domain (skill-backed) command does NOT
 * send immediately; it drops this persistent chip while the user types body +
 * `@` slots, and Enter fires one ordinary agent turn carrying the command.
 *
 * Built-in 转控 commands execute on select and never reach this chip.
 */

type Props = {
    /** Display name of the armed command (without leading slash). */
    name: string
    onClear: () => void
}

export function CommandChip({ name, onClear }: Props) {
    return (
        <span className="inline-flex items-center gap-1 rounded-full border border-foreground/20 bg-foreground/5 px-2 py-0.5 text-[11px] font-medium text-foreground">
            <Slash className="h-3 w-3" />
            {name}
            <button
                type="button"
                aria-label="取消命令"
                onClick={onClear}
                className="ml-0.5 rounded-full opacity-60 hover:opacity-100"
            >
                <X className="h-3 w-3" />
            </button>
        </span>
    )
}
