'use client'

import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import type { RegisteredEngineId } from '@/app/(dashboard)/draw/_v3/_internal/lib/engines/registry'
import { useDiagramSets } from '../../hooks/useDiagramSets'
import { DiagramCard } from './DiagramCard'
import { TagFilter } from './TagFilter'

type Props = {
    /** Filter list by source_kind. P5-α exposes 'builtin' (templates) and
     *  'user' (my diagrams) variants from the LeftPanel tabs. */
    sourceKind: 'builtin' | 'user'
    onInsert: (engine: RegisteredEngineId, source: string) => void
}

/**
 * DiagramLibraryPanel is the V3 left-rail library browser. One instance per tab
 * (templates / my diagrams), passing sourceKind through to the API filter.
 *
 * Layout:
 *   - search input (q ILIKE name/description)
 *   - inline tag chip row (derived from currently loaded items — i.e. the
 *     filter reflects what's available in this view rather than every tag ever)
 *   - vertical scrollable list of cards
 *   - footer with item count + indexing-still-warming hint if many items lack auto tags
 */
export function DiagramLibraryPanel({ sourceKind, onInsert }: Props) {
    const [q, setQ] = useState('')
    const [selectedTags, setSelectedTags] = useState<string[]>([])

    const { items, total, loading, error } = useDiagramSets({
        q: q.trim() || undefined,
        sourceKind,
        tags: selectedTags.length ? selectedTags : undefined,
        pageSize: 60,
    })

    const availableTags = useMemo(() => {
        const counts = new Map<string, number>()
        for (const d of items) {
            for (const t of d.tags) {
                counts.set(t.tag, (counts.get(t.tag) ?? 0) + 1)
            }
        }
        return Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([t]) => t)
    }, [items])

    const unindexed = items.filter((d) => d.tags.filter((t) => t.namespace === 'auto').length === 0).length

    return (
        <div className="flex h-full flex-col bg-background">
            <div className="space-y-2 border-b border-border px-3 py-2">
                <div className="relative">
                    <Search className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" size={12} />
                    <input
                        type="search"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder={sourceKind === 'builtin' ? '搜索模板…' : '搜索我的图集…'}
                        className="w-full rounded-md border border-border bg-background pl-7 pr-2 py-1.5 text-xs placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                    />
                </div>
                {availableTags.length > 0 ? (
                    <TagFilter
                        available={availableTags}
                        selected={selectedTags}
                        onToggle={(tag) =>
                            setSelectedTags((prev) =>
                                prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
                            )
                        }
                        onClear={() => setSelectedTags([])}
                    />
                ) : null}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
                {loading && items.length === 0 ? (
                    <PanelMessage text="加载中…" />
                ) : error ? (
                    <PanelMessage text={`加载失败：${error}`} />
                ) : items.length === 0 ? (
                    <PanelMessage
                        text={
                            sourceKind === 'builtin'
                                ? '暂无内置模板'
                                : '暂无我的图集 —— 在画布中保存后会出现在此'
                        }
                    />
                ) : (
                    <div className="space-y-1.5">
                        {items.map((d) => (
                            <DiagramCard
                                key={d.id}
                                diagram={d}
                                onInsert={(engine, source) => onInsert(engine as RegisteredEngineId, source)}
                                compact
                            />
                        ))}
                    </div>
                )}
            </div>

            <div className="flex items-center gap-2 border-t border-border bg-muted/30 px-3 py-1 text-[10px] text-muted-foreground">
                <span>{total} 条</span>
                {unindexed > 0 ? (
                    <span title="后台 indexer 尚未给这些条目打 auto 标签 / 写入 embedding">
                        · {unindexed} 待索引
                    </span>
                ) : null}
            </div>
        </div>
    )
}

function PanelMessage({ text }: { text: string }) {
    return (
        <div className="px-2 py-6 text-center text-xs text-muted-foreground">{text}</div>
    )
}
