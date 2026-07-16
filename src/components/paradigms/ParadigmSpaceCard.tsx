'use client'

import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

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

    const linkedAssetsQuery = useQuery({
        queryKey: ['paradigms', 'links', paradigm.id],
        queryFn: () => fetchLinkedAssets(paradigm.id),
        enabled: expanded,
    })
    const assets = linkedAssetsQuery.data?.assets ?? []

    if (onSelect) {
        return (
            <button
                type="button"
                onClick={onSelect}
                aria-label={selectAriaLabel ?? t('paradigms.shelf.open', { title: paradigm.title })}
                className={`${PARADIGM_CARD_CLASS} ${selected ? 'ring-2 ring-[var(--cs-accent)] ring-offset-2' : ''}`}
            >
                <ParadigmShelfCardContent item={item} locale={locale} t={t} />
            </button>
        )
    }

    return (
        <div className={PARADIGM_CARD_CLASS}>
            <button
                type="button"
                onClick={() => openParadigm(paradigm.id)}
                aria-label={t('paradigms.shelf.open', { title: paradigm.title })}
                className="flex min-h-0 flex-1 flex-col text-left focus-visible:outline-none"
            >
                <ParadigmShelfCardContent item={item} locale={locale} t={t} />
            </button>

            <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                aria-expanded={expanded}
                className="mt-3 inline-flex items-center gap-1.5 self-start rounded-lg px-2 py-1 text-[11.5px] font-semibold text-gray-500 transition-colors hover:bg-[var(--cs-paradigm-soft)] hover:text-[var(--cs-accent-text)] dark:text-gray-400 dark:hover:bg-blue-950/20"
            >
                <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
                {t('paradigms.space.expandLinks', { count: item.linkCount ?? 0 })}
            </button>

            {expanded ? (
                <div className="mt-2 space-y-1.5 duration-200 animate-in fade-in slide-in-from-top-1">
                    {linkedAssetsQuery.isLoading ? (
                        <>
                            <Skeleton className="h-9 w-full rounded-lg" />
                            <Skeleton className="h-9 w-full rounded-lg" />
                        </>
                    ) : linkedAssetsQuery.isError ? (
                        <p className="text-[12px] leading-5 text-red-600">{t('paradigms.space.linksError')}</p>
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
