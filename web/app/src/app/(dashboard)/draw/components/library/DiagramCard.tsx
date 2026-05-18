'use client'

import { Pencil, RefreshCcw } from 'lucide-react'
import type { DiagramSetRow } from '../../hooks/useDiagramSets'

type Props = {
    diagram: DiagramSetRow
    /** Insert source into the current Draw V3 editor (left rail use). */
    onInsert?: (engine: string, source: string) => void
    /** Trigger a re-index (management page use). */
    onReindex?: (id: string) => void
    /** Open detail / edit drawer (management page use). */
    onEdit?: (id: string) => void
    /** When true, action buttons render compactly without text labels. */
    compact?: boolean
}

/**
 * DiagramCard is the unit row shared by the left-rail DiagramLibraryPanel
 * and the standalone /diagram-sets management page. It surfaces:
 *   - name + engine badge
 *   - short description (first 80 chars)
 *   - up to 6 tag chips with namespace marker (· auto vs · user)
 *   - actions (insert / edit / reindex) depending on which onXxx the parent wires
 *
 * Thumbnail is intentionally skipped in P5-α — the backend has the column
 * but the indexer doesn't generate thumbnails yet (future S3-backed task).
 */
export function DiagramCard({ diagram, onInsert, onReindex, onEdit, compact }: Props) {
    const userTags = diagram.tags.filter((t) => t.namespace === 'user').slice(0, 4)
    const autoTags = diagram.tags.filter((t) => t.namespace === 'auto').slice(0, 3)
    return (
        <div className="group rounded-md border border-border bg-card p-2.5 text-card-foreground transition hover:border-primary/50">
            <div className="flex items-start gap-2">
                <button
                    type="button"
                    onClick={() => onInsert?.(diagram.engine, diagram.source)}
                    disabled={!onInsert}
                    className="min-w-0 flex-1 text-left disabled:cursor-default"
                >
                    <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium">{diagram.name}</span>
                        <span className="flex-shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                            {diagram.engine}
                        </span>
                        {diagram.source_kind === 'builtin' ? (
                            <span className="flex-shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-amber-600 dark:text-amber-300">
                                builtin
                            </span>
                        ) : null}
                    </div>
                    {diagram.description ? (
                        <div className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                            {diagram.description}
                        </div>
                    ) : null}
                </button>
                {onEdit || onReindex ? (
                    <div className="flex flex-shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                        {onReindex ? (
                            <button
                                type="button"
                                onClick={() => onReindex(diagram.id)}
                                title="重新索引"
                                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                                <RefreshCcw size={12} />
                            </button>
                        ) : null}
                        {onEdit ? (
                            <button
                                type="button"
                                onClick={() => onEdit(diagram.id)}
                                title="编辑 / 详情"
                                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                                <Pencil size={12} />
                            </button>
                        ) : null}
                    </div>
                ) : null}
            </div>
            {!compact && (userTags.length > 0 || autoTags.length > 0) ? (
                <div className="mt-2 flex flex-wrap items-center gap-1">
                    {userTags.map((t) => (
                        <span
                            key={`u:${t.tag}`}
                            className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary"
                        >
                            {t.tag}
                            {t.locked ? ' 🔒' : ''}
                        </span>
                    ))}
                    {autoTags.map((t) => (
                        <span
                            key={`a:${t.tag}`}
                            className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
                            title="auto namespace"
                        >
                            {t.tag} ·
                        </span>
                    ))}
                </div>
            ) : null}
        </div>
    )
}
