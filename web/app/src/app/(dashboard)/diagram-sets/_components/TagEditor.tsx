'use client'

import { useState } from 'react'
import { Plus, X } from 'lucide-react'

type Tag = { namespace: 'auto' | 'user'; tag: string; weight: number; locked: boolean }

type Props = {
    tags: Tag[]
    onChange: (next: { tag: string; weight?: number }[]) => void
    /** Disable inputs while a save is in flight. */
    busy?: boolean
}

/**
 * TagEditor edits the user-namespace tag set for one diagram.
 *
 * Auto-namespace tags are shown read-only (with a "auto" badge) — they are
 * regenerated on every re-index pass; the user can pin one to survive
 * re-indexing by adding it explicitly to the user-namespace via the input
 * (the indexer's writeAutoTags ignores duplicates by composite key).
 */
export function TagEditor({ tags, onChange, busy }: Props) {
    const [draft, setDraft] = useState('')
    const userTags = tags.filter((t) => t.namespace === 'user')
    const autoTags = tags.filter((t) => t.namespace === 'auto')

    const addOne = () => {
        const value = draft.trim().toLowerCase()
        if (!value) return
        if (userTags.some((t) => t.tag === value)) {
            setDraft('')
            return
        }
        const next = [...userTags, { namespace: 'user' as const, tag: value, weight: 1, locked: false }]
        onChange(next.map((t) => ({ tag: t.tag, weight: t.weight })))
        setDraft('')
    }

    const removeOne = (tag: string) => {
        const next = userTags.filter((t) => t.tag !== tag)
        onChange(next.map((t) => ({ tag: t.tag, weight: t.weight })))
    }

    return (
        <div className="space-y-3">
            <div>
                <div className="mb-1 text-xs font-medium">用户标签</div>
                <div className="flex flex-wrap items-center gap-1">
                    {userTags.length === 0 ? (
                        <span className="text-xs text-muted-foreground">尚未添加</span>
                    ) : (
                        userTags.map((t) => (
                            <span
                                key={t.tag}
                                className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary"
                            >
                                {t.tag}
                                {!busy ? (
                                    <button
                                        type="button"
                                        onClick={() => removeOne(t.tag)}
                                        className="rounded-full p-0.5 hover:bg-primary/25"
                                        aria-label={`移除标签 ${t.tag}`}
                                    >
                                        <X size={10} />
                                    </button>
                                ) : null}
                            </span>
                        ))
                    )}
                </div>
                <div className="mt-2 flex items-center gap-1">
                    <input
                        type="text"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault()
                                addOne()
                            }
                        }}
                        placeholder="输入新标签，回车添加"
                        disabled={busy}
                        className="flex-1 rounded-md border border-border bg-background px-2 py-1 text-xs placeholder:text-muted-foreground focus:border-primary focus:outline-none disabled:opacity-50"
                    />
                    <button
                        type="button"
                        onClick={addOne}
                        disabled={busy || !draft.trim()}
                        className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50"
                    >
                        <Plus size={12} /> 添加
                    </button>
                </div>
            </div>

            <div>
                <div className="mb-1 text-xs font-medium">自动标签（后台 indexer 生成）</div>
                <div className="flex flex-wrap items-center gap-1">
                    {autoTags.length === 0 ? (
                        <span className="text-xs text-muted-foreground">
                            尚未生成 —— 触发「重新索引」会刷新
                        </span>
                    ) : (
                        autoTags.map((t) => (
                            <span
                                key={t.tag}
                                className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                                title="auto namespace · 由 heuristic 生成；重新索引会覆盖"
                            >
                                {t.tag}
                            </span>
                        ))
                    )}
                </div>
            </div>
        </div>
    )
}
