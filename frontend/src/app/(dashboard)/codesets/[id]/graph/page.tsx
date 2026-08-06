'use client'

// page.tsx —— 图谱主视图 dispatcher。
//
// 2026-06-24 R2：旧 engine 逃生口已删除，graph route 只保留正式
// Graph View Variant：
//   - view=graph/default：图探索器（融合 Nebula Explorer / Neo4j Browser，
//     task 202607042205-graph-explorer-fusion；旧实体列表收编为其左栏）
//   - view=map：MapLibre 真地图
//   - view=cards：Understand Anything 风格 Cards graph
import dynamic from 'next/dynamic'
import { useParams, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { ErrorBoundary, type ErrorBoundaryLabels } from '@/components/common/ErrorBoundary'
import { GraphLoadingShell, type GraphLoadingVariant } from './_components/GraphLoadingShell'

type PublicGraphTarget = 'graph' | 'map' | 'cards'

// dynamic import：各自打包、按需加载、ssr:false（MapLibre/React Flow/G6 均依赖 window/WebGL）。
// loading fallback 全部同源到 GraphLoadingShell，按视图传 variant，
// 深链 map/cards 不再先看到错误的形状。
const MapLibreView = dynamic(() => import('./map/_map/MapLibreView'), {
    ssr: false,
    loading: () => <GraphPageLoading variant="map" />,
})
const CardsGraphPage = dynamic(() => import('./cards/CardsGraphPage'), {
    ssr: false,
    loading: () => <GraphPageLoading variant="cards" />,
})
const ExplorerView = dynamic(() => import('./explorer/ExplorerView').then((mod) => mod.ExplorerView), {
    ssr: false,
    loading: () => <GraphPageLoading variant="graph" />,
})

function GraphPageLoading({ variant }: { variant: GraphLoadingVariant }) {
    return <GraphLoadingShell variant={variant} />
}

export default function GraphPage() {
    const params = useParams()
    const searchParams = useSearchParams()
    const t = useTranslations('common.errorBoundary')
    const id = typeof params.id === 'string' ? params.id : Array.isArray(params.id) ? params.id[0] : ''
    const rawTarget = searchParams.get('view')
    const target: PublicGraphTarget = rawTarget === 'map' || rawTarget === 'cards' ? rawTarget : 'graph'
    const labels: ErrorBoundaryLabels = {
        title: t('title'),
        description: t('description'),
        retry: t('retry'),
        detailPrefix: t('detailPrefix'),
    }

    if (!id) return null

    if (target === 'cards') {
        return (
            <ErrorBoundary labels={labels} testId="cards-graph-error-boundary" resetKeys={[id, target]}>
                <CardsGraphPage projectId={id} />
            </ErrorBoundary>
        )
    }
    if (target === 'graph') {
        return (
            <ErrorBoundary labels={labels} testId="explorer-graph-error-boundary" resetKeys={[id, target]}>
                <ExplorerView projectId={id} />
            </ErrorBoundary>
        )
    }
    return (
        <ErrorBoundary labels={labels} testId="map-libre-error-boundary" resetKeys={[id, target]}>
            <MapLibreView projectId={id} />
        </ErrorBoundary>
    )
}
