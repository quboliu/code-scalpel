'use client'

/**
 * Market Quick-look 弹窗（task 202606022000-market-rich-preview）。
 *
 * 点 Market 卡不再跳走，而是在 Market 内弹出预览：按 asset.kind 渲染对应预览
 * （diagram 用服务端 thumbnail 或 GraphRenderer 兜底；doc 渲 markdown 摘要；
 * skill / codeset 显示描述 + 元数据）+ Fork/借用 + 「打开完整页」深链。
 * 预览数据优先用列表项已内联的富字段，避免逐条二次 fetch。
 */

import { ExternalLink, GitFork, Link2 } from 'lucide-react'
import type { MarketAsset } from '@/lib/api'
import { resolveApiBase } from '@/lib/api'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'

const RENDERABLE_ENGINES: ReadonlySet<string> = new Set(['mermaid', 'graphviz', 'd2', 'plantuml'])

function resolveThumbnailUrl(thumbnail: string): string {
    if (/^https?:\/\//i.test(thumbnail)) return thumbnail
    return `${resolveApiBase()}${thumbnail}`
}

/** kind → 完整页深链。skill 暂链 /skills 列表（无独立详情路由）。 */
function fullPageHref(asset: MarketAsset): string {
    switch (asset.kind) {
        case 'codeset':
            return `/codesets/${asset.id}`
        case 'diagram':
            return `/diagram-sets/${asset.id}`
        case 'doc':
            return `/doc-collections/${asset.id}`
        case 'diagram_paradigm':
            return `/diagram-sets`
        case 'skill':
        default:
            return `/skills`
    }
}

type Props = {
    asset: MarketAsset | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onFork: (asset: MarketAsset) => void
    onBorrow: (asset: MarketAsset) => void
    isForking: boolean
    t: (key: string, vars?: Record<string, string>) => string
}

export function MarketQuickLook({ asset, open, onOpenChange, onFork, onBorrow, isForking, t }: Props) {
    if (!asset) return null

    const title = asset.title.trim() || t('market.assets.untitled')
    const canFork = asset.kind === 'diagram' || asset.kind === 'doc' || asset.kind === 'diagram_paradigm'
    const canBorrow = asset.kind === 'diagram_paradigm'

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl">
                <DialogHeader>
                    <div className="flex items-center gap-2">
                        <DialogTitle className="min-w-0 flex-1 truncate">{title}</DialogTitle>
                        <Badge variant="outline" className="shrink-0 text-xs">
                            {t(`market.assets.kind.${asset.kind}`)}
                        </Badge>
                    </div>
                    {asset.description ? (
                        <DialogDescription className="line-clamp-3">{asset.description}</DialogDescription>
                    ) : null}
                </DialogHeader>

                <div className="max-h-[55vh] overflow-y-auto">
                    <QuickLookPreview asset={asset} t={t} />
                </div>

                <DialogFooter className="flex-row items-center justify-between gap-2 sm:justify-between">
                    <a
                        href={fullPageHref(asset)}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                    >
                        <ExternalLink className="h-4 w-4" />
                        {t('market.quicklook.openFull')}
                    </a>
                    <div className="flex items-center gap-2">
                        {canBorrow ? (
                            <Button variant="outline" size="sm" onClick={() => onBorrow(asset)} className="gap-1.5">
                                <Link2 className="h-3.5 w-3.5" />
                                {t('reference.borrow')}
                            </Button>
                        ) : null}
                        {canFork ? (
                            <Button size="sm" onClick={() => onFork(asset)} isLoading={isForking} className="gap-1.5">
                                <GitFork className="h-3.5 w-3.5" />
                                {isForking ? t('market.forking') : t('market.fork')}
                            </Button>
                        ) : null}
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

function QuickLookPreview({
    asset,
    t,
}: {
    asset: MarketAsset
    t: (key: string, vars?: Record<string, string>) => string
}) {
    switch (asset.kind) {
        case 'diagram':
            return <DiagramPreview asset={asset} />
        case 'doc':
            return <DocPreview asset={asset} t={t} />
        case 'skill':
            return <MetaPreview asset={asset} t={t} />
        case 'codeset':
            return <MetaPreview asset={asset} t={t} />
        case 'diagram_paradigm':
            return <MetaPreview asset={asset} t={t} />
        default:
            return null
    }
}

function DiagramPreview({ asset }: { asset: MarketAsset }) {
    const canRender = !asset.thumbnail && asset.engine && RENDERABLE_ENGINES.has(asset.engine) && (asset.source?.length ?? 0) > 0
    return (
        <div className="overflow-hidden rounded-lg border border-border/60 bg-gray-50/70 dark:bg-zinc-900/60">
            {asset.thumbnail ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                    src={resolveThumbnailUrl(asset.thumbnail)}
                    alt={asset.title}
                    loading="lazy"
                    decoding="async"
                    className="max-h-[45vh] w-full object-contain"
                />
            ) : canRender ? (
                <div className="h-[45vh] w-full">
                    <GraphRenderer
                        engine={asset.engine as GraphEngine}
                        source={asset.source ?? ''}
                        interactionMode="static"
                        className="h-full w-full rounded-none border-0 bg-transparent"
                    />
                </div>
            ) : (
                <div className="flex h-40 items-center justify-center text-sm uppercase tracking-wide text-muted-foreground/60">
                    {asset.engine}
                </div>
            )}
        </div>
    )
}

function DocPreview({
    asset,
    t,
}: {
    asset: MarketAsset
    t: (key: string, vars?: Record<string, string>) => string
}) {
    const tags = asset.tags ?? []
    return (
        <div className="space-y-3">
            {asset.description ? (
                <p className="rounded-lg border border-border/50 bg-muted/20 p-3 text-sm leading-relaxed text-foreground">
                    {asset.description}
                </p>
            ) : (
                <p className="text-sm italic text-muted-foreground/60">{t('market.quicklook.noPreview')}</p>
            )}
            {tags.length ? (
                <div className="flex flex-wrap gap-1.5">
                    {tags.map((tag) => (
                        <span key={tag} className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                            {tag}
                        </span>
                    ))}
                </div>
            ) : null}
        </div>
    )
}

function MetaPreview({
    asset,
    t,
}: {
    asset: MarketAsset
    t: (key: string, vars?: Record<string, string>) => string
}) {
    const rows: Array<{ label: string; value?: string }> = [
        { label: t('market.quicklook.meta.engine'), value: asset.engine },
        { label: t('market.quicklook.meta.language'), value: asset.language },
        { label: t('market.quicklook.meta.category'), value: asset.category },
        { label: t('market.quicklook.meta.namespace'), value: asset.namespace },
        { label: t('market.quicklook.meta.visibility'), value: asset.visibility },
    ].filter((r) => r.value)

    return (
        <div className="space-y-3">
            {asset.description ? (
                <p className="rounded-lg border border-border/50 bg-muted/20 p-3 text-sm leading-relaxed text-foreground">
                    {asset.description}
                </p>
            ) : (
                <p className="text-sm italic text-muted-foreground/60">{t('market.quicklook.noPreview')}</p>
            )}
            {rows.length ? (
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                    {rows.map((r) => (
                        <div key={r.label} className="contents">
                            <dt className="text-muted-foreground">{r.label}</dt>
                            <dd className="font-medium text-foreground">{r.value}</dd>
                        </div>
                    ))}
                </dl>
            ) : null}
        </div>
    )
}
