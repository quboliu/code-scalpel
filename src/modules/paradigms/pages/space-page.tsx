'use client'

import { useQuery } from '@tanstack/react-query'
import { AlertCircle, GitCompareArrows, LibraryBig } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { instanceListHref, ParadigmSpaceCard, ParadigmSpaceFlip } from '@/components/paradigms'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { api, type ParadigmAssetKind, type ParadigmOrigin } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

import { hydrateShelfItem } from '../model'

type OriginFilter = 'all' | ParadigmOrigin

const ORIGINS: ParadigmOrigin[] = ['system', 'user', 'fusion']

type Props = {
    kind: ParadigmAssetKind
}

/**
 * 范式镜像空间：与实例列表页互为翻转的「另一个空间」。
 * 同类资产的范式是页面主体，每个范式展开挂着它绑定的实例。
 */
export function ParadigmSpacePage({ kind }: Props) {
    const { locale, t } = useI18n()
    const router = useRouter()
    const [origin, setOrigin] = useState<OriginFilter>('all')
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

    return (
        <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
            <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
                <div className="flex flex-wrap items-center gap-3">
                    <div className="text-[12px] text-gray-400">
                        <span>{t('paradigms.shelf.myAssets')}</span>
                        <span className="px-1.5">/</span>
                        <Link href="/paradigms" className="transition-colors hover:text-gray-700 dark:hover:text-gray-200">
                            ✦ {t('paradigms.moduleLabel')}
                        </Link>
                        <span className="px-1.5">/</span>
                        <strong className="font-semibold text-gray-700 dark:text-gray-200">{kindLabel}</strong>
                    </div>
                    <div className="ml-auto">
                        <ParadigmSpaceFlip kind={kind} active="paradigms" />
                    </div>
                </div>

                <h1 className="mt-4 text-[17px] font-semibold text-gray-950 dark:text-gray-100">
                    <span className="mr-1.5 text-[var(--cs-accent)]">✦</span>
                    {t('paradigms.space.title', { kind: kindLabel })}
                </h1>
                <p className="mt-1 text-[12.5px] leading-5 text-gray-500 dark:text-gray-400">
                    {t('paradigms.space.subtitle', { kind: kindLabel })}
                </p>

                <section className="mt-4 overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950">
                    <div className="p-4 sm:p-5">
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="w-44 max-w-full">
                                <Select
                                    aria-label={t('paradigms.shelf.originFilterLabel')}
                                    value={origin}
                                    onChange={(event) => setOrigin(event.target.value as OriginFilter)}
                                    className="h-8 rounded-lg py-1 text-[12px]"
                                >
                                    <option value="all">{t('paradigms.origin.all')}</option>
                                    {ORIGINS.map((itemOrigin) => (
                                        <option key={itemOrigin} value={itemOrigin}>{t(`paradigms.origin.${itemOrigin}`)}</option>
                                    ))}
                                </Select>
                            </div>
                            <Button size="sm" variant="outline" onClick={() => { setSelectionMode((value) => !value); setSelectedIds(new Set()) }}>
                                <GitCompareArrows className="mr-1.5 h-3.5 w-3.5" />{selectionMode ? t('paradigms.actions.cancel') : t('paradigms.shelf.selectionMode')}
                            </Button>
                            {selectionMode ? <Button size="sm" disabled={selectedIds.size < 2} onClick={() => router.push(`/paradigms/fuse?ids=${Array.from(selectedIds).map(encodeURIComponent).join(',')}`)}>
                                {t('paradigms.shelf.fuseSelected', { count: selectedIds.size })}
                            </Button> : null}
                            {!spaceQuery.isLoading && !spaceQuery.isError ? (
                                <span className="ml-auto text-[11px] text-gray-400">{spaceQuery.data?.total ?? items.length}</span>
                            ) : null}
                        </div>

                        <div className="mt-4">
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
                                    icon={<LibraryBig className="h-10 w-10" />}
                                    title={t('paradigms.space.emptyTitle', { kind: kindLabel })}
                                    description={t('paradigms.space.emptyDescription')}
                                    action={(
                                        <Button asChild size="sm" variant="outline" className="gap-1.5">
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
                </section>
            </div>
        </main>
    )
}
