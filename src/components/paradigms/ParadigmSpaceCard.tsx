'use client'

import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { useId, useState } from 'react'

import { Skeleton } from '@/components/ui/skeleton'
import type { Locale } from '@/lib/i18n'

import { fetchLinkedAssets } from './linked-assets'
import { PARADIGM_KIND_ICONS } from './ParadigmKindBadge'
import { useParadigmPeek } from './ParadigmPeekDrawer'
import { ParadigmShelfCardContent, type ParadigmShelfCardItem } from './ParadigmShelfCard'
import { PARADIGM_CARD_CLASS } from './paradigm-ui'

type Props = {
    item: ParadigmShelfCardItem
    locale: Locale
    t: (key: string, vars?: Record<string, string | number>) => string
    /** 圈选融合模式：整卡变按钮回填，与货架卡同规格。 */
    onSelect?: () => void
    selectAriaLabel?: string
    selected?: boolean
}

/**
 * 范式空间卡：范式为主体，展开区内嵌绑定实例直达实例页。
 * 展开区带交互元素，不能像货架卡那样整卡作为按钮，
 * 因此头部单独作为速览入口，展开懒加载 links（规避 N+1 全量水合）。
 */
export function ParadigmSpaceCard({ item, locale, t, onSelect, selectAriaLabel, selected = false }: Props) {
    const { paradigm } = item
    const { openParadigm } = useParadigmPeek()
    const [expanded, setExpanded] = useState(false)
    // 展开控制与展开内容容器的 aria-controls 对应；useId 保证同页多卡全局唯一。
    const linksRegionId = useId()

    const linkedAssetsQuery = useQuery({
        queryKey: ['paradigms', 'links', paradigm.id],
        queryFn: () => fetchLinkedAssets(paradigm.id),
        enabled: expanded,
    })
    const assets = linkedAssetsQuery.data?.assets ?? []

    if (onSelect) {
        // 圈选模式：整卡 action 覆盖层，与货架卡同规格；disclosure 与 action 同级。
        return (
            <div className={`${PARADIGM_CARD_CLASS} ${selected ? 'ring-2 ring-[var(--cs-accent)] ring-offset-2' : ''}`}>
                <ParadigmShelfCardContent item={item} locale={locale} t={t} />
                <button
                    type="button"
                    onClick={onSelect}
                    aria-label={selectAriaLabel ?? t('paradigms.shelf.open', { title: paradigm.title })}
                    className="absolute inset-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cs-accent)]/30"
                />
            </div>
        )
    }

    return (
        <div className={PARADIGM_CARD_CLASS}>
            {/* 卡头速览区：内容在普通流，action 覆盖层只盖卡头区，
                不覆盖下方“关联实例”展开 button 与展开内容。 */}
            <div className="relative flex min-h-0 flex-1 flex-col">
                <ParadigmShelfCardContent item={item} locale={locale} t={t} />
                <button
                    type="button"
                    onClick={() => openParadigm(paradigm.id)}
                    aria-label={t('paradigms.shelf.open', { title: paradigm.title })}
                    className="absolute inset-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cs-accent)]/30"
                />
            </div>

            <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                aria-expanded={expanded}
                aria-controls={linksRegionId}
                className="mt-3 inline-flex items-center gap-1.5 self-start rounded-lg px-2 py-1 text-[11.5px] font-semibold text-gray-500 transition-colors hover:bg-[var(--cs-paradigm-soft)] hover:text-[var(--cs-accent-text)] dark:text-gray-400 dark:hover:bg-blue-950/20"
            >
                <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
                {t('paradigms.space.expandLinks', { count: item.linkCount ?? 0 })}
            </button>

            {expanded ? (
                <div
                    id={linksRegionId}
                    className="mt-2 space-y-1.5 duration-200 animate-in fade-in slide-in-from-top-1"
                >
                    {linkedAssetsQuery.isLoading ? (
                        <>
                            <Skeleton className="h-9 w-full rounded-lg" />
                            <Skeleton className="h-9 w-full rounded-lg" />
                        </>
                    ) : linkedAssetsQuery.isError ? (
                        // 诚实内联错误块：保留展开状态，不伪装为空，Retry 走同一 query 的 refetch。
                        <div
                            role="alert"
                            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-red-200/70 bg-red-50/60 px-3 py-2 dark:border-red-900/50 dark:bg-red-950/20"
                        >
                            <p className="min-w-0 flex-1 text-[12px] leading-5 text-red-600 dark:text-red-400">
                                {t('paradigms.space.linksError')}
                            </p>
                            <button
                                type="button"
                                onClick={() => linkedAssetsQuery.refetch()}
                                className="shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold text-red-700 ring-1 ring-red-200 transition-colors hover:bg-red-100/80 dark:text-red-300 dark:ring-red-900/60 dark:hover:bg-red-950/40"
                            >
                                {t('paradigms.space.linksRetry')}
                            </button>
                        </div>
                    ) : assets.length === 0 ? (
                        <p className="text-[12px] leading-5 text-gray-400">{t('paradigms.space.linksEmpty')}</p>
                    ) : (
                        assets.map((asset) => {
                            const KindIcon = PARADIGM_KIND_ICONS[asset.link.asset_kind]
                            return (
                                <Link
                                    key={asset.link.id}
                                    href={asset.href}
                                    className="group/link flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] text-gray-700 ring-1 ring-gray-100 transition-all hover:bg-[var(--cs-paradigm-soft)]/70 hover:ring-blue-200/60 dark:text-gray-200 dark:ring-gray-800 dark:hover:bg-blue-950/20"
                                >
                                    <KindIcon className="h-3.5 w-3.5 shrink-0 text-gray-400 transition-colors group-hover/link:text-[var(--cs-accent)]" />
                                    <span className="min-w-0 flex-1 truncate font-medium">{asset.title}</span>
                                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-gray-300 transition-transform duration-150 group-hover/link:translate-x-0.5 group-hover/link:text-[var(--cs-accent)]" />
                                </Link>
                            )
                        })
                    )}
                </div>
            ) : null}
        </div>
    )
}
