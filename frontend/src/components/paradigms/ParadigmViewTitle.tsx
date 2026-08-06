'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { api, type ParadigmAssetKind } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

import { instanceListHref, paradigmSpaceHref } from './paradigm-ui'

type Props = {
    kind: ParadigmAssetKind
    active: 'instances' | 'paradigms'
    /** 实例侧标签沿用各页面现有文案（文章/代码集/图谱集），不改名。 */
    instanceLabel: string
    /** 实例侧计数节点：列表页传现成值；空间页不传时由组件获取总数。 */
    instanceCount?: ReactNode
}

async function fetchInstanceTotal(kind: ParadigmAssetKind): Promise<number> {
    switch (kind) {
        case 'codeset': {
            const response = await api.projects.list({ page_size: 1 })
            return response.total
        }
        case 'document': {
            const response = await api.docCollections.list()
            const collection = response.collections.find((item) => item.slug === 'default')
                ?? response.collections[0]
            if (!collection) return 0
            const documents = await api.docCollections.listDocuments(collection.id)
            return documents.total
        }
        case 'diagram': {
            const response = await api.diagramSets.list({ scope: 'mine', page_size: 1 })
            return response.total
        }
    }
}

export function ParadigmViewTitle({
    kind,
    active,
    instanceLabel,
    instanceCount,
}: Props) {
    const { t } = useI18n()
    const paradigmTotalQuery = useQuery({
        queryKey: ['paradigms', 'count', kind],
        queryFn: async () => {
            const response = await api.paradigms.list({ target_kind: kind })
            return response.total
        },
    })
    const instanceTotalQuery = useQuery({
        queryKey: ['instances', 'count', kind],
        queryFn: () => fetchInstanceTotal(kind),
        enabled: instanceCount === undefined,
    })

    const displayedInstanceCount = instanceCount ?? instanceTotalQuery.data ?? '…'
    const displayedParadigmTotal = paradigmTotalQuery.data ?? '…'

    return (
        <div className="flex items-baseline gap-2 text-lg">
            {active === 'instances' ? (
                <h1 className="font-semibold leading-7">{instanceLabel}</h1>
            ) : (
                <Link
                    href={instanceListHref(kind)}
                    className="font-semibold leading-7 text-gray-400 transition-colors hover:text-gray-900 dark:hover:text-gray-100"
                >
                    {instanceLabel}
                </Link>
            )}
            <span className="text-sm font-normal tabular-nums text-gray-400">
                {displayedInstanceCount}
            </span>

            <span
                aria-hidden
                className="mx-1 h-4 w-px self-center bg-gray-200 dark:bg-gray-700"
            />

            {active === 'paradigms' ? (
                <h1 className="font-semibold leading-7">{t('paradigms.moduleLabel')}</h1>
            ) : (
                <Link
                    href={paradigmSpaceHref(kind)}
                    className="font-semibold leading-7 text-gray-400 transition-colors hover:text-gray-900 dark:hover:text-gray-100"
                >
                    {t('paradigms.moduleLabel')}
                </Link>
            )}
            <span className="text-sm font-normal tabular-nums text-gray-400">
                {displayedParadigmTotal}
            </span>
        </div>
    )
}
