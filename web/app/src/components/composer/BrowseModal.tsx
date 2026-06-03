'use client'

import { useEffect, useMemo, useState } from 'react'
import { AtSign, Loader2, X } from 'lucide-react'
import { useCandidates } from './useCandidates'
import type { ComposerReference, ReferenceKindConfig } from './types'

/**
 * BrowseModal — the "浏览全部…" escape hatch (ADR 0015 §九, second level).
 *
 * v1 is a basic modal shell: a kind switcher + search box + flat list, reusing
 * the registry's per-kind fetchers via useCandidates. Deep preview (right rail)
 * and Market "Fork to my assets" land later — kept deliberately minimal here so
 * we don't over-build ahead of the doc/Market slices.
 */

type Props = {
    open: boolean
    onClose: () => void
    referenceKinds: ReferenceKindConfig[]
    engine?: string
    /** Confirm a reference; Composer dedups + appends to the tray. */
    onPick: (ref: ComposerReference) => void
    title: string
    searchPlaceholder: string
    emptyLabel: string
    loadingLabel: string
}

export function BrowseModal({
    open,
    onClose,
    referenceKinds,
    engine,
    onPick,
    title,
    searchPlaceholder,
    emptyLabel,
    loadingLabel,
}: Props) {
    const [activeKind, setActiveKind] = useState(referenceKinds[0]?.kind)
    const [query, setQuery] = useState('')

    // Reset kind when the registry changes / modal re-opens with a different set.
    useEffect(() => {
        if (open) {
            setActiveKind((prev) => prev ?? referenceKinds[0]?.kind)
        }
    }, [open, referenceKinds])

    // Scope candidate fetch to the single active kind for browse-all clarity.
    const activeConfig = useMemo(
        () => referenceKinds.filter((c) => c.kind === activeKind),
        [referenceKinds, activeKind],
    )
    const { candidates, loading } = useCandidates(activeConfig, query, { engine, pageSize: 30 })

    if (!open) return null

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onMouseDown={onClose}
        >
            <div
                className="flex max-h-[70vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-border bg-background shadow-xl"
                onMouseDown={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                        <AtSign className="h-4 w-4" />
                        {title}
                    </span>
                    <button
                        type="button"
                        aria-label="关闭"
                        onClick={onClose}
                        className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* kind 切换 */}
                {referenceKinds.length > 1 ? (
                    <div className="flex flex-wrap gap-1 border-b border-border px-4 py-2">
                        {referenceKinds.map((cfg) => (
                            <button
                                key={cfg.kind}
                                type="button"
                                onClick={() => setActiveKind(cfg.kind)}
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${
                                    cfg.kind === activeKind
                                        ? 'border-foreground/30 bg-foreground/10 text-foreground'
                                        : 'border-border text-muted-foreground hover:bg-muted'
                                }`}
                            >
                                {cfg.icon}
                                {cfg.label}
                            </button>
                        ))}
                    </div>
                ) : null}

                <div className="border-b border-border px-4 py-2">
                    <input
                        autoFocus
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={searchPlaceholder}
                        className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                    />
                </div>

                <div className="min-h-0 flex-1 overflow-auto py-1">
                    {loading && candidates.length === 0 ? (
                        <div className="flex items-center gap-2 px-4 py-4 text-sm text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" /> {loadingLabel}
                        </div>
                    ) : candidates.length === 0 ? (
                        <div className="px-4 py-4 text-sm text-muted-foreground">{emptyLabel}</div>
                    ) : (
                        candidates.map((c) => {
                            const sub = c.item.meta?.sub ?? c.item.meta?.engine
                            return (
                                <button
                                    key={`${c.kind}:${c.item.id}`}
                                    type="button"
                                    onClick={() => {
                                        onPick({ kind: c.kind, id: c.item.id, label: c.item.name })
                                        onClose()
                                    }}
                                    className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-muted"
                                >
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate">{c.item.name}</span>
                                        {sub ? (
                                            <span className="block truncate text-[11px] text-muted-foreground">
                                                {sub}
                                            </span>
                                        ) : null}
                                    </span>
                                </button>
                            )
                        })
                    )}
                </div>
            </div>
        </div>
    )
}
