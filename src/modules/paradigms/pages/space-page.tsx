'use client'

import { useQuery } from '@tanstack/react-query'
import { AlertCircle, GitCompareArrows } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'

import {
    instanceListHref,
    ParadigmGlyph,
    ParadigmOriginFilter,
    type ParadigmOriginFilterValue,
    ParadigmSpaceCard,
    ParadigmSpaceFlip,
} from '@/components/paradigms'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { Button } from '@/components/ui/button'
import { api, type ParadigmAssetKind, type ParadigmOrigin } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

import { hydrateShelfItem } from '../model'

type Props = {
    kind: ParadigmAssetKind
}

const STAT_ORIGINS: ParadigmOrigin[] = ['system', 'user', 'fusion']

/**
 * 范式镜像空间：与实例列表页互为翻转的「另一个空间」。
 * 同类资产的范式是页面主体，每个范式展开挂着它绑定的实例。
 */
export function ParadigmSpacePage({ kind }: Props) {
    const { locale, t } = useI18n()
    const router = useRouter()
    const [origin, setOrigin] = useState<ParadigmOriginFilterValue>('all')
    const [selectionMode, setSelectionMode] = useState(false)
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

    // 与货架页共用同一 query key 形状（kind 固定即货架的 target_kind 过滤），跨页缓存互通。
    const spaceQuery = useQuery({
        queryKey: ['paradigms', 'shelf', kind, origin === 'all' ? 'all' : origin],
        queryFn: async () => {
            const response = await api.paradigms.list({
                target_kind: kind,
                origin: origin === 'all' ? undefined : origin,
            })
            const items = await Promise.all(response.paradigms.map(hydrateShelfItem))
            return {
                total: response.total,
                items: items.sort((a, b) =>
                    new Date(b.paradigm.updated_at).getTime() - new Date(a.paradigm.updated_at).getTime(),
                ),
            }
        },
    })

    const items = spaceQuery.data?.items ?? []
    const kindLabel = t(`paradigms.targetKind.${kind}`)

    const stats = useMemo(() => {
        const linkTotal = items.reduce((sum, item) => sum + (item.linkCount ?? 0), 0)
        const byOrigin = Object.fromEntries(STAT_ORIGINS.map((key) => [key, 0])) as Record<ParadigmOrigin, number>
        for (const item of items) byOrigin[item.paradigm.origin] += 1
        return { linkTotal, byOrigin }
    }, [items])

    return (
        <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
            {/* hero 顶光：极淡蓝紫 radial，白底之上（亮基调铁律） */}
            <div className="bg-[radial-gradient(90%_320px_at_18%_0%,rgb(37_99_235/0.055),transparent_70%)] dark:bg-none">
                <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-6 sm:px-6 lg:px-8">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="text-[12px] text-gray-400">
                            <span>{t('paradigms.shelf.myAssets')}</span>
                            <span className="px-1.5">/</span>
                            <Link href="/paradigms" className="transition-colors hover:text-gray-700 dark:hover:text-gray-200">
                                <ParadigmGlyph className="mr-0.5" />
                                {t('paradigms.moduleLabel')}
                            </Link>
                            <span className="px-1.5">/</span>
                            <strong className="font-semibold text-gray-700 dark:text-gray-200">{kindLabel}</strong>
                        </div>
                        <div className="ml-auto">
                            <ParadigmSpaceFlip kind={kind} active="paradigms" />
                        </div>
                    </div>

                    <h1 className="mt-5 flex items-baseline gap-2.5 text-[26px] font-semibold leading-8 tracking-tight text-gray-950 dark:text-gray-100">
                        <ParadigmGlyph className="text-[24px]" />
                        {t('paradigms.space.title', { kind: kindLabel })}
                    </h1>
                    <p className="mt-1.5 max-w-xl text-[13px] leading-5 text-gray-500 dark:text-gray-400">
                        {t('paradigms.space.subtitle', { kind: kindLabel })}
                    </p>

                    {!spaceQuery.isLoading && !spaceQuery.isError && items.length > 0 ? (
                        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[12px] text-gray-500 dark:text-gray-400">
                            <span className="font-semibold tabular-nums text-gray-900 dark:text-gray-100">
                                {t('paradigms.space.statParadigms', { count: spaceQuery.data?.total ?? items.length })}
                            </span>
                            <span aria-hidden className="text-gray-300 dark:text-gray-700">·</span>
                            <span className="tabular-nums">{t('paradigms.space.statLinks', { count: stats.linkTotal })}</span>
                            <span aria-hidden className="text-gray-300 dark:text-gray-700">·</span>
                            <span className="inline-flex items-center gap-2.5">
                                {STAT_ORIGINS.map((statOrigin) => (
                                    <span key={statOrigin} className="inline-flex items-center gap-1 tabular-nums">
                                        <span className="cs-paradigm-dot" data-origin={statOrigin} />
                                        {t(`paradigms.origin.${statOrigin}`)} {stats.byOrigin[statOrigin]}
                                    </span>
                                ))}
                            </span>
                        </div>
                    ) : null}
                </div>
            </div>

            <div className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6 lg:px-8">
                <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
                    <ParadigmOriginFilter value={origin} onChange={setOrigin} />
                    <div className="ml-auto flex items-center gap-2">
                        <Button size="sm" variant="outline" className="h-8 rounded-full px-3.5" onClick={() => { setSelectionMode((value) => !value); setSelectedIds(new Set()) }}>
                            <GitCompareArrows className="mr-1.5 h-3.5 w-3.5" />{selectionMode ? t('paradigms.actions.cancel') : t('paradigms.shelf.selectionMode')}
                        </Button>
                        {selectionMode ? <Button size="sm" className="h-8 rounded-full px-3.5" disabled={selectedIds.size < 2} onClick={() => router.push(`/paradigms/fuse?ids=${Array.from(selectedIds).map(encodeURIComponent).join(',')}`)}>
                            {t('paradigms.shelf.fuseSelected', { count: selectedIds.size })}
                        </Button> : null}
                    </div>
                </div>

                <div className="mt-5">
                    {spaceQuery.isLoading ? (
                        <AssetGrid>
                            {Array.from({ length: 6 }, (_, index) => <CardSkeleton key={index} />)}
                        </AssetGrid>
                    ) : spaceQuery.isError ? (
                        <EmptyState
                            icon={<AlertCircle className="h-9 w-9" />}
                            title={t('paradigms.shelf.errorTitle')}
                            description={spaceQuery.error instanceof Error ? spaceQuery.error.message : t('paradigms.shelf.errorDescription')}
                            action={<Button size="sm" onClick={() => spaceQuery.refetch()}>{t('paradigms.actions.retry')}</Button>}
                        />
                    ) : items.length === 0 ? (
                        <EmptyState
                            icon={<ParadigmGlyph className="text-[40px] leading-none" />}
                            title={t('paradigms.space.emptyTitle', { kind: kindLabel })}
                            description={t('paradigms.space.emptyDescription')}
                            action={(
                                <Button asChild size="sm" className="gap-1.5 rounded-full px-3.5">
                                    <Link href={instanceListHref(kind)}>{t('paradigms.space.emptyAction', { kind: kindLabel })}</Link>
                                </Button>
                            )}
                        />
                    ) : (
                        <AssetGrid>
                            {items.map((item) => (
                                <ParadigmSpaceCard
                                    key={item.paradigm.id}
                                    item={item}
                                    locale={locale}
                                    t={t}
                                    selected={selectedIds.has(item.paradigm.id)}
                                    onSelect={selectionMode ? () => setSelectedIds((current) => { const next = new Set(current); next.has(item.paradigm.id) ? next.delete(item.paradigm.id) : next.add(item.paradigm.id); return next }) : undefined}
                                    selectAriaLabel={t('paradigms.shelf.selectForFusion', { title: item.paradigm.title })}
                                />
                            ))}
                        </AssetGrid>
                    )}
                </div>
            </div>
        </main>
    )
}
