'use client'

import { GitFork, Loader2, Lock, UploadCloud } from 'lucide-react'
import { type DiagramParadigmListItem } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { EngineBadge } from './EngineBadge'
import { firstMarkdownParagraph } from './diagramParadigmUtils'

export function DiagramParadigmCard({
    paradigm,
    onOpen,
    onFork,
    isForking,
    canPublish,
    isPublishing,
    onTogglePublish,
}: {
    paradigm: DiagramParadigmListItem
    onOpen: () => void
    onFork?: () => void
    isForking?: boolean
    canPublish: boolean
    isPublishing: boolean
    onTogglePublish: () => void
}) {
    const summary =
        firstMarkdownParagraph(paradigm.default_version?.body_markdown) ||
        paradigm.description ||
        paradigm.slug
    const published = isDiagramParadigmPublished(paradigm)
    const hasUnpublishedChanges = hasDiagramParadigmUnpublishedChanges(paradigm)

    return (
        <article
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onOpen()
                }
            }}
            className="group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:-translate-y-1 hover:border-border/90 hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)] focus-visible:ring-2 focus-visible:ring-ring/40"
        >
            <div
                onClick={onOpen}
                className="flex h-full min-h-[168px] flex-col text-left outline-none"
            >
                {/* 去封面色条，图标内联（左上中性图标块 + 标题列同排） */}
                <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border/50 bg-muted/40 text-muted-foreground">
                            <GitFork className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                            {/* pr-14 给 hover 态右上 Fork 按钮让位，避免压住 Badge */}
                            <div className="flex items-start justify-between gap-2 pr-14">
                                <h3 className="line-clamp-2 pt-0.5 text-[15px] font-semibold leading-snug text-foreground">
                                    {paradigm.name}
                                </h3>
                                <Badge variant={published ? 'secondary' : 'outline'} className="shrink-0">
                                    {published ? '已发布' : '草稿'}
                                </Badge>
                            </div>
                            <div className="mt-1.5">
                                <EngineBadge engine={paradigm.engine} />
                            </div>
                        </div>
                    </div>
                    <p className="mt-3 line-clamp-2 text-[12px] leading-relaxed text-muted-foreground">
                        {summary || '未提供图范式摘要'}
                    </p>
                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border/30 pt-3 text-[11px] text-muted-foreground">
                        <Badge variant="outline">v{paradigm.default_version?.version_no ?? '-'}</Badge>
                        <span>{paradigm.versions_count} 个版本</span>
                        {hasUnpublishedChanges ? (
                            <span className="text-amber-600">有未发布修改</span>
                        ) : null}
                    </div>
                </div>
            </div>
            {/* Fork 按钮：public/system 图范式显示，ADR 0014 §一 §3 */}
            {onFork && (
                <button
                    type="button"
                    aria-label="Fork 图范式"
                    disabled={isForking}
                    onClick={(e) => {
                        e.stopPropagation()
                        onFork()
                    }}
                    className="absolute right-2 top-2 flex items-center gap-1 rounded-md border border-border/60 bg-background/90 px-2 py-1 text-[11px] font-medium text-muted-foreground opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <GitFork className="h-3 w-3" />
                    {isForking ? '...' : 'Fork'}
                </button>
            )}
            {canPublish ? (
                <button
                    type="button"
                    aria-label={published ? '撤回图范式' : '发布图范式'}
                    disabled={isPublishing}
                    onClick={(e) => {
                        e.stopPropagation()
                        onTogglePublish()
                    }}
                    className={
                        published
                            ? 'absolute right-2 top-10 flex items-center gap-1 rounded-md border border-border/60 bg-background/90 px-2 py-1 text-[11px] font-medium text-muted-foreground opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50'
                            : 'absolute right-2 top-10 flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-50/95 px-2 py-1 text-[11px] font-medium text-emerald-700 opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50'
                    }
                >
                    {isPublishing ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                    ) : published ? (
                        <Lock className="h-3 w-3" />
                    ) : (
                        <UploadCloud className="h-3 w-3" />
                    )}
                    {published ? '撤回' : '发布'}
                </button>
            ) : null}
        </article>
    )
}

export function isDiagramParadigmPublished(
    paradigm: Pick<DiagramParadigmListItem, 'visibility' | 'published_version_id'>,
) {
    return paradigm.visibility === 'public' && Boolean(paradigm.published_version_id)
}

export function hasDiagramParadigmUnpublishedChanges(
    paradigm: Pick<DiagramParadigmListItem, 'default_version_id' | 'published_version_id'>,
) {
    return Boolean(
        paradigm.published_version_id &&
            paradigm.default_version_id &&
            paradigm.published_version_id !== paradigm.default_version_id,
    )
}
