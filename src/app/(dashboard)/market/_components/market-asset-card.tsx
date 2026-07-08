import { Globe, Lock } from 'lucide-react'
import type { KeyboardEvent } from 'react'
import type { MarketAsset } from '@/lib/api'
import type { Locale } from '@/lib/i18n'
import { AssetCard } from '@/components/hf/AssetCard'
import { formatDate } from '@/lib/utils'
import { assetTags, marketKindIconClass } from './market-model'
import { marketKindIcon } from './market-icons'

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
    const isPrivate = asset.visibility === 'private'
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
            className="h-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-black/[0.12]"
            aria-label={t('market.assets.openAsset', { title })}
        >
            <AssetCard
                title={title}
                titleText={title}
                description={description}
                emptyDescription={locale === 'zh' ? '暂无描述' : 'No description'}
                typeLabel={t(`market.assets.kind.${asset.kind}`)}
                typeIcon={marketKindIcon(asset.kind, asset.icon)}
                typeIconClassName={marketKindIconClass(asset.kind)}
                updatedLabel={formatDate(asset.updated_at, locale)}
                updatedTitle={formatDate(asset.updated_at, locale)}
                tags={assetTags(asset)}
                footerItems={[
                    ...(asset.visibility
                        ? [
                              {
                                  key: 'visibility',
                                  icon: isPrivate ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />,
                                  label: isPrivate ? t('newProject.private') : t('newProject.public'),
                              },
                          ]
                        : []),
                    ...(asset.source_kind
                        ? [
                              {
                                  key: 'source',
                                  label: asset.source_kind,
                                  title: asset.source_kind,
                              },
                          ]
                        : []),
                ]}
            />
        </div>
    )
}
