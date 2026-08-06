import type { KeyboardEvent } from 'react'
import { resolveCsApiUrl, type MarketAsset } from '@/lib/api'
import type { Locale } from '@/lib/i18n'
import { Tag } from '@/components/hf/Tag'
import { cn, formatDate } from '@/lib/utils'
import { assetTags, marketKindIconClass } from './market-model'
import { marketKindIcon } from './market-icons'

/* Market 专属资产卡（重设计，脱离共享 AssetCard）：
   - 有 thumbnail（服务端富预览内联）时顶部自动出图，无图走纯文字形态；
   - 去掉「Public」徽章（市场里全是公开，零信息量）与 namespace 冗余标签；
   - engine 以 mono 弱化文本放右上，更新时间沉到底部 meta 行。 */

export function MarketAssetCard({
    asset,
    locale,
    onOpen,
    t,
}: {
    asset: MarketAsset
    locale: Locale
    onOpen: () => void
    t: (key: string, vars?: Record<string, string>) => string
}) {
    const title = asset.title.trim() || t('market.assets.untitled')
    const description = asset.description || asset.summary
    // thumbnail 是 API 相对路径（如 /diagrams/:id/thumbnail），必须过 BFF 解析器
    // 才能带凭证命中后端（直接塞 img src 会打到前端 404）。
    const thumbnail = asset.thumbnail ? resolveCsApiUrl(asset.thumbnail) : ''
    const tags = assetTags(asset)
        .filter((tag) => tag.key !== 'namespace' && tag.key !== 'engine')
        .slice(0, 3)
    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onOpen()
        }
    }

    return (
        <div
            data-testid="market-asset-card"
            data-asset-kind={asset.kind}
            data-asset-id={asset.id}
            data-owner-id={asset.owner_id}
            role="button"
            tabIndex={0}
            onClick={onOpen}
            onKeyDown={handleKeyDown}
            aria-label={t('market.assets.openAsset', { title })}
            className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-gray-200 bg-white outline-none transition-all duration-150 hover:-translate-y-0.5 hover:border-gray-300 hover:shadow-[0_4px_16px_rgb(0_0_0/0.06)] focus-visible:ring-2 focus-visible:ring-gray-950/20 dark:border-gray-800 dark:bg-gray-950 dark:hover:border-gray-700"
        >
            {thumbnail ? (
                <div className="flex aspect-[16/9] w-full items-center justify-center overflow-hidden border-b border-gray-100 bg-gray-50 dark:border-gray-800 dark:bg-gray-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={thumbnail}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                </div>
            ) : null}

            <div className="flex min-h-[150px] flex-1 flex-col p-4">
                <header className="flex min-w-0 items-center gap-2">
                    <span
                        className={cn(
                            'flex h-6 w-6 shrink-0 items-center justify-center rounded-md border',
                            marketKindIconClass(asset.kind),
                        )}
                    >
                        {marketKindIcon(asset.kind, asset.icon)}
                    </span>
                    <span className="truncate text-[11px] font-medium uppercase tracking-wide text-gray-400">
                        {t(`market.assets.kind.${asset.kind}`)}
                    </span>
                    {asset.engine ? (
                        <span className="ml-auto shrink-0 font-mono text-[10px] text-gray-400">{asset.engine}</span>
                    ) : null}
                </header>

                <h3
                    className="mt-2.5 truncate text-[15px] font-semibold leading-snug text-gray-950 transition-colors group-hover:text-blue-700 dark:text-gray-100"
                    title={title}
                >
                    {title}
                </h3>

                <p className="mt-1.5 line-clamp-2 min-h-[40px] text-[13px] leading-5 text-gray-500 dark:text-gray-400">
                    {description || (locale === 'zh' ? '暂无描述' : 'No description')}
                </p>

                {tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {tags.map((tag) => (
                            <Tag
                                key={tag.key || tag.label}
                                label={tag.label}
                                variant={tag.variant}
                                value={tag.value}
                                title={tag.title}
                            />
                        ))}
                    </div>
                )}

                <footer className="mt-auto flex items-center justify-between gap-2 pt-3 text-[11px] leading-tight text-gray-400">
                    <span className="truncate">
                        {[asset.namespace, asset.source_kind].filter(Boolean).join(' · ')}
                    </span>
                    <span className="shrink-0" title={formatDate(asset.updated_at, locale)}>
                        {formatDate(asset.updated_at, locale)}
                    </span>
                </footer>
            </div>
        </div>
    )
}
