'use client'

/**
 * Market 类型卡（task 202606022000-market-rich-preview）。
 *
 * 设计取舍：DiagramCard 已是独立可复用组件（workbench/draw/.../library/DiagramCard），
 * Market 图集卡直接复用它（见 page.tsx 的 toDiagramSetRow 适配）。本文件提供
 * doc / skill / codeset / diagram_paradigm 四类 Market 专用卡——它们直接消费富化后的
 * MarketAsset（description / tags / icon / language / visibility 等已内联在列表项），
 * 视觉对齐各源页（/doc-collections、/skills、/codesets）的卡片风格，但只读、点击触发
 * Quick-look 弹窗而非跳转，避免与源页状态耦合产生回归。
 */

import * as Icons from 'lucide-react'
import {
    BookOpen,
    ClipboardList,
    FolderGit2,
    Globe,
    Lock,
    Palette,
} from 'lucide-react'
import type { MarketAsset } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import type { DiagramSetRow } from '@/app/(dashboard)/workbench/draw/hooks/useDiagramSets'

type CardProps = {
    asset: MarketAsset
    onOpen: () => void
    t: (key: string, vars?: Record<string, string>) => string
}

const CARD_BASE =
    'group relative flex h-full min-h-[148px] cursor-pointer flex-col rounded-xl border border-border/60 bg-card p-4 text-left shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-border/90 hover:shadow-[0_8px_24px_rgba(0,0,0,0.10)] focus:outline-none focus:ring-2 focus:ring-ring/40'

function cardKeyDown(onOpen: () => void) {
    return (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onOpen()
        }
    }
}

/** 解析 lucide 图标名（skill 卡用）；非法名回落 ClipboardList。 */
function lucideIcon(name?: string) {
    if (!name) return ClipboardList
    const pascal = name
        .split(/[-_ ]/)
        .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
        .join('')
    const Comp = (Icons as Record<string, unknown>)[pascal] as
        | React.ComponentType<{ className?: string }>
        | undefined
    return Comp ?? ClipboardList
}

// ── Doc ──────────────────────────────────────────────────────────────────────

export function MarketDocCard({ asset, onOpen, t }: CardProps) {
    const title = asset.title.trim() || t('market.assets.untitled')
    const tags = (asset.tags ?? []).slice(0, 4)
    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onOpen}
            onKeyDown={cardKeyDown(onOpen)}
            aria-label={t('market.assets.openAsset', { title })}
            className={CARD_BASE}
        >
            <div className="flex items-start justify-between gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-violet-100 bg-violet-50 text-violet-700">
                    <BookOpen className="h-5 w-5" />
                </div>
                <Badge variant="outline" className="shrink-0 text-xs">
                    {t('market.assets.kind.doc')}
                </Badge>
            </div>
            <div className="mt-4 min-w-0 flex-1">
                <h2 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">{title}</h2>
                {asset.description ? (
                    <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">{asset.description}</p>
                ) : null}
            </div>
            {tags.length ? (
                <div className="mt-2 flex flex-wrap gap-1">
                    {tags.map((tag) => (
                        <span key={tag} className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                            {tag}
                        </span>
                    ))}
                </div>
            ) : null}
        </div>
    )
}

// ── Skill ──────────────────────────────────────────────────────────────────────

export function MarketSkillCard({ asset, onOpen, t }: CardProps) {
    const title = asset.title.trim() || t('market.assets.untitled')
    const Icon = lucideIcon(asset.icon)
    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onOpen}
            onKeyDown={cardKeyDown(onOpen)}
            aria-label={t('market.assets.openAsset', { title })}
            className={CARD_BASE}
        >
            <div className="flex items-start justify-between gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-100 bg-amber-50 text-amber-700">
                    <Icon className="h-5 w-5" />
                </div>
                <Badge variant="outline" className="shrink-0 text-xs">
                    {t('market.assets.kind.skill')}
                </Badge>
            </div>
            <div className="mt-4 min-w-0 flex-1">
                <h2 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">{title}</h2>
                {asset.description ? (
                    <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">{asset.description}</p>
                ) : null}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1">
                {asset.category ? (
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{asset.category}</span>
                ) : null}
                {asset.namespace ? (
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{asset.namespace}</span>
                ) : null}
            </div>
        </div>
    )
}

// ── Codeset ──────────────────────────────────────────────────────────────────

export function MarketCodesetCard({ asset, onOpen, t }: CardProps) {
    const title = asset.title.trim() || t('market.assets.untitled')
    const isPrivate = asset.visibility === 'private'
    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onOpen}
            onKeyDown={cardKeyDown(onOpen)}
            aria-label={t('market.assets.openAsset', { title })}
            className={CARD_BASE}
        >
            <div className="flex items-start justify-between gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-100 bg-emerald-50 text-emerald-700">
                    <FolderGit2 className="h-5 w-5" />
                </div>
                <Badge variant="outline" className="shrink-0 text-xs">
                    {t('market.assets.kind.codeset')}
                </Badge>
            </div>
            <div className="mt-4 min-w-0 flex-1">
                <h2 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">{title}</h2>
                {asset.description ? (
                    <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">{asset.description}</p>
                ) : null}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {asset.language ? (
                    <Badge variant="secondary" className="gap-1 px-2 py-0.5 text-[11px] font-medium">
                        {asset.language}
                    </Badge>
                ) : null}
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground/60">
                    {isPrivate ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                    {isPrivate ? t('newProject.private') : t('newProject.public')}
                </span>
            </div>
        </div>
    )
}

// ── Diagram paradigm ──────────────────────────────────────────────────────────

export function MarketParadigmCard({ asset, onOpen, t }: CardProps) {
    const title = asset.title.trim() || t('market.assets.untitled')
    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onOpen}
            onKeyDown={cardKeyDown(onOpen)}
            aria-label={t('market.assets.openAsset', { title })}
            className={CARD_BASE}
        >
            <div className="flex items-start justify-between gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-indigo-700">
                    <Palette className="h-5 w-5" />
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {asset.engine ? (
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                            {asset.engine}
                        </span>
                    ) : null}
                    <Badge variant="outline" className="shrink-0 text-xs">
                        {t('market.assets.kind.diagram_paradigm')}
                    </Badge>
                </div>
            </div>
            <div className="mt-4 min-w-0 flex-1">
                <h2 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">{title}</h2>
                {asset.description ? (
                    <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">{asset.description}</p>
                ) : null}
            </div>
        </div>
    )
}

/** 把 MarketAsset 适配为 DiagramCard 需要的 DiagramSetRow（仅 grid 只读用途）。 */
export function toDiagramSetRow(asset: MarketAsset): DiagramSetRow {
    return {
        id: asset.id,
        name: asset.title,
        engine: asset.engine ?? '',
        source: asset.source ?? '',
        description: asset.description,
        thumbnail: asset.thumbnail,
        source_kind: (asset.source_kind as 'builtin' | 'user' | 'ai_generated') ?? 'user',
        visibility: asset.visibility === 'private' ? 'private' : 'public',
        owner_id: asset.owner_id,
        published_version_id: asset.published_version_id,
        forked_from_id: asset.forked_from_id,
        can_edit: false,
        tags: (asset.tags ?? []).map((tag) => ({
            namespace: 'user' as const,
            tag,
            weight: 1,
            locked: false,
        })),
        created_at: asset.created_at,
        updated_at: asset.updated_at,
    }
}
