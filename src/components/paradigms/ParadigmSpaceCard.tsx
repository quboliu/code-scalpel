'use client'

import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ExternalLink, FileText } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { Skeleton } from '@/components/ui/skeleton'
import type { Locale } from '@/lib/i18n'

import { fetchLinkedAssets } from './linked-assets'
import { ParadigmShelfCardContent, type ParadigmShelfCardItem } from './ParadigmShelfCard'

type Props = {
    item: ParadigmShelfCardItem
    locale: Locale
    t: (key: string, vars?: Record<string, string | number>) => string
    /** 圈选融合模式：整卡变按钮回填，与货架卡同规格。 */
    onSelect?: () => void
    selectAriaLabel?: string
    selected?: boolean
}

const cardClassName = 'group flex min-h-[178px] w-full flex-col rounded-xl border border-gray-200 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-[0_5px_18px_rgb(37_99_235/0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cs-accent)]/30 dark:border-gray-800 dark:bg-gray-950'

/**
 * 范式空间卡：范式为主体，展开区内嵌绑定实例直达实例页。
 * 展开区带交互元素，不能像货架卡那样整卡包 Link，
 * 因此头部单独作为详情入口，展开懒加载 links（规避 N+1 全量水合）。
 */
export function ParadigmSpaceCard({ item, locale, t, onSelect, selectAriaLabel, selected = false }: Props) {
    const { paradigm } = item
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
                className={`${cardClassName} ${selected ? 'ring-2 ring-[var(--cs-accent)] ring-offset-2' : ''}`}
            >
                <ParadigmShelfCardContent item={item} locale={locale} t={t} />
            </button>
        )
    }

    return (
        <div className={cardClassName}>
            <Link
                href={`/paradigms/${paradigm.id}`}
                aria-label={t('paradigms.shelf.open', { title: paradigm.title })}
                className="flex min-h-0 flex-1 flex-col focus-visible:outline-none"
            >
                <ParadigmShelfCardContent item={item} locale={locale} t={t} />
            </Link>

            <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                aria-expanded={expanded}
                className="mt-3 inline-flex items-center gap-1.5 self-start rounded-lg px-2 py-1 text-[11.5px] font-medium text-gray-500 transition-colors hover:bg-blue-50/60 hover:text-[var(--cs-accent-text)] dark:text-gray-400 dark:hover:bg-blue-950/20"
            >
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                {t('paradigms.space.expandLinks', { count: item.linkCount ?? 0 })}
            </button>

            {expanded ? (
                <div className="mt-2 space-y-1.5">
                    {linkedAssetsQuery.isLoading ? (
                        <>
                            <Skeleton className="h-9 w-full" />
                            <Skeleton className="h-9 w-full" />
                        </>
                    ) : linkedAssetsQuery.isError ? (
                        <p className="text-[12px] leading-5 text-red-600">{t('paradigms.space.linksError')}</p>
                    ) : assets.length === 0 ? (
                        <p className="text-[12px] leading-5 text-gray-400">{t('paradigms.space.linksEmpty')}</p>
                    ) : (
                        assets.map((asset) => (
                            <Link
                                key={asset.link.id}
                                href={asset.href}
                                className="group/link flex items-center gap-2 rounded-lg border border-gray-100 px-2.5 py-2 text-[12px] text-gray-700 transition-colors hover:border-blue-100 hover:bg-blue-50/60 hover:text-[var(--cs-accent-text)] dark:border-gray-800 dark:text-gray-200 dark:hover:bg-blue-950/20"
                            >
                                <FileText className="h-3.5 w-3.5 shrink-0 text-gray-400 group-hover/link:text-[var(--cs-accent)]" />
                                <span className="min-w-0 flex-1 truncate">{asset.title}</span>
                                <ExternalLink className="h-3 w-3 shrink-0 text-gray-300" />
                            </Link>
                        ))
                    )}
                </div>
            ) : null}
        </div>
    )
}
