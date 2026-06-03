'use client'

import { AtSign, X, type LucideIcon } from 'lucide-react'
import type { ComposerReference, ReferenceKind, ReferenceKindConfig } from './types'

/**
 * ReferenceTray — removable chips for confirmed `@` references (ADR 0015 §十,
 * 托盘模式). Modelled after doc's DocContextTray chip row: the textarea keeps
 * plain text; references live as structured chips here, never as inline tokens.
 *
 * Chip tone is keyed off kind so the user can eyeball codeset vs diagram vs doc
 * at a glance. Icon falls back to the registry's per-kind icon when present.
 */

type Props = {
    references: ComposerReference[]
    referenceKinds: ReferenceKindConfig[]
    onRemove: (ref: ComposerReference) => void
}

const TONE: Record<ReferenceKind, string> = {
    codeset: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-700/40 dark:bg-sky-950/30 dark:text-sky-300',
    diagram_set:
        'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-700/40 dark:bg-amber-950/30 dark:text-amber-300',
    document:
        'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-700/40 dark:bg-emerald-950/30 dark:text-emerald-300',
    writing_paradigm:
        'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-700/40 dark:bg-violet-950/30 dark:text-violet-300',
    diagram_paradigm:
        'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-700/40 dark:bg-indigo-950/30 dark:text-indigo-300',
    symbol:
        'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-700/40 dark:bg-rose-950/30 dark:text-rose-300',
    file:
        'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700/40 dark:bg-slate-950/30 dark:text-slate-300',
}

export function ReferenceTray({ references, referenceKinds, onRemove }: Props) {
    if (references.length === 0) return null
    const iconFor = (kind: ReferenceKind) => referenceKinds.find((c) => c.kind === kind)?.icon

    return (
        <div className="flex flex-wrap gap-1.5">
            {references.map((ref) => (
                <span
                    key={`${ref.kind}:${ref.id}`}
                    className={`inline-flex max-w-[180px] items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${TONE[ref.kind]}`}
                >
                    <span className="shrink-0">
                        {iconFor(ref.kind) ?? <AtSign className="h-3 w-3" />}
                    </span>
                    <span className="truncate" title={ref.label ?? ref.id}>
                        {ref.label ?? ref.id}
                    </span>
                    <button
                        type="button"
                        aria-label="移除引用"
                        onClick={() => onRemove(ref)}
                        className="ml-0.5 shrink-0 opacity-60 hover:opacity-100"
                    >
                        <X className="h-3 w-3" />
                    </button>
                </span>
            ))}
        </div>
    )
}

// Re-exported so callers can build kind icons without importing lucide directly.
export type { LucideIcon }
