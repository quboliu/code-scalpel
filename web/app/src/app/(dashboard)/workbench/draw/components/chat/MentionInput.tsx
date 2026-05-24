'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AtSign, FileCode2, Folder, Hash, Image as ImageIcon } from 'lucide-react'
import type { MentionCandidate } from '../../lib/types'
import { useMentionCandidates } from '../../hooks/useMentionCandidates'

type Props = {
    value: string
    onChange: (next: string) => void
    onSubmit: () => void
    placeholder?: string
    /** Active project id (passed through to mention candidate fetcher). */
    activeProjectId?: string | null
    disabled?: boolean
}

/**
 * MentionInput is a single-line ↔ multi-line textarea with an "@" trigger
 * that pops a candidate list. Selecting a candidate inserts the canonical
 * `@kind:value` token at the cursor and closes the popover. Submission is
 * Enter (Shift+Enter inserts a newline) per the chat convention used
 * throughout the project.
 *
 * Design notes for P4-α:
 *  - The popover is a plain absolute element above the textarea; no portal.
 *    Good enough until the chat panel needs to be embedded somewhere with
 *    overflow:hidden ancestors (unlikely for the right-rail use case).
 *  - We deliberately don't render @-tokens as chips yet; they stay as raw text.
 *    Chip rendering belongs to a follow-up commit when AgentInspector can
 *    cross-link "this tool_use consumed @diagram:UUID" back to a chip.
 *  - Keyboard: ↑ / ↓ move selection, Enter selects, Esc closes, Tab also selects.
 */
export function MentionInput({
    value,
    onChange,
    onSubmit,
    placeholder,
    activeProjectId,
    disabled,
}: Props) {
    const textareaRef = useRef<HTMLTextAreaElement | null>(null)
    const [popover, setPopover] = useState<{ start: number; query: string } | null>(null)
    const [highlight, setHighlight] = useState(0)
    const { candidates, loading } = useMentionCandidates(
        popover?.query ?? '',
        activeProjectId ?? null,
    )

    // Reset highlight when the candidate list changes; clamp to length.
    useEffect(() => {
        setHighlight((h) => Math.min(Math.max(0, h), Math.max(0, candidates.length - 1)))
    }, [candidates.length])

    // Re-scan cursor → decide if @ popover should be open / closed / re-queried.
    const refreshPopover = useCallback(
        (text: string, caret: number) => {
            // Find the last @ before the caret that isn't already "@kind:value" complete.
            const before = text.slice(0, caret)
            const atIdx = before.lastIndexOf('@')
            if (atIdx === -1) {
                setPopover(null)
                return
            }
            const fragment = before.slice(atIdx + 1)
            // Close if the user has typed whitespace / common separators (means
            // the token is "complete" or never was a real mention).
            if (/[\s,，。;；]/.test(fragment)) {
                setPopover(null)
                return
            }
            // Close if fragment now looks like `kind:value` and looks long enough
            // to be deliberate (caret moved past a value) — keep simple: if it
            // contains `:`, hide the popover (the user picked a token already).
            if (fragment.includes(':')) {
                setPopover(null)
                return
            }
            setPopover({ start: atIdx, query: fragment })
        },
        [],
    )

    const handleChange = useCallback(
        (e: React.ChangeEvent<HTMLTextAreaElement>) => {
            const next = e.target.value
            onChange(next)
            const caret = e.target.selectionStart ?? next.length
            refreshPopover(next, caret)
        },
        [onChange, refreshPopover],
    )

    const insertMention = useCallback(
        (cand: MentionCandidate) => {
            const el = textareaRef.current
            if (!el || !popover) return
            const token = `@${cand.kind}:${cand.value}`
            const caret = el.selectionStart ?? value.length
            const next = value.slice(0, popover.start) + token + ' ' + value.slice(caret)
            onChange(next)
            const newCaret = popover.start + token.length + 1
            requestAnimationFrame(() => {
                el.focus()
                el.setSelectionRange(newCaret, newCaret)
            })
            setPopover(null)
        },
        [popover, value, onChange],
    )

    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
            if (popover) {
                if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setHighlight((h) => Math.min(h + 1, candidates.length - 1))
                    return
                }
                if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setHighlight((h) => Math.max(h - 1, 0))
                    return
                }
                if (e.key === 'Escape') {
                    e.preventDefault()
                    setPopover(null)
                    return
                }
                if ((e.key === 'Enter' || e.key === 'Tab') && candidates[highlight]) {
                    e.preventDefault()
                    insertMention(candidates[highlight])
                    return
                }
            }
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                onSubmit()
            }
        },
        [popover, candidates, highlight, insertMention, onSubmit],
    )

    const hint = useMemo(() => {
        if (!popover) return null
        if (loading) return '加载中…'
        if (candidates.length === 0) return '没有匹配的项目 / 图集 / 符号 / 文件'
        return null
    }, [popover, loading, candidates.length])

    return (
        <div className="relative">
            <textarea
                ref={textareaRef}
                value={value}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                disabled={disabled}
                rows={3}
                className="w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none disabled:opacity-50"
            />
            {popover ? (
                <div className="absolute bottom-full left-0 right-0 mb-1 max-h-64 overflow-auto rounded-md border border-border bg-popover text-popover-foreground shadow-md">
                    {hint ? (
                        <div className="px-3 py-2 text-xs text-muted-foreground">{hint}</div>
                    ) : (
                        candidates.map((c, idx) => (
                            <button
                                key={`${c.kind}:${c.value}:${idx}`}
                                type="button"
                                onMouseDown={(e) => {
                                    // mousedown 而非 click，避免 textarea 失焦先于 insert
                                    e.preventDefault()
                                    insertMention(c)
                                }}
                                className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-muted ${
                                    idx === highlight ? 'bg-muted' : ''
                                }`}
                            >
                                <KindIcon kind={c.kind} />
                                <div className="min-w-0 flex-1">
                                    <div className="truncate">{c.label}</div>
                                    {c.sub ? (
                                        <div className="truncate text-[11px] text-muted-foreground">
                                            {c.sub}
                                        </div>
                                    ) : null}
                                </div>
                                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                                    {c.kind}
                                </span>
                            </button>
                        ))
                    )}
                </div>
            ) : null}
        </div>
    )
}

function KindIcon({ kind }: { kind: MentionCandidate['kind'] }) {
    const cls = 'h-3.5 w-3.5 text-muted-foreground'
    switch (kind) {
        case 'project':
            return <Folder className={cls} />
        case 'symbol':
            return <Hash className={cls} />
        case 'file':
            return <FileCode2 className={cls} />
        case 'diagram':
            return <ImageIcon className={cls} />
        default:
            return <AtSign className={cls} />
    }
}
