'use client'

// page.tsx —— 图谱主视图 dispatcher。
//
// 2026-06-24 R2：旧 engine 逃生口已删除，graph route 只保留正式
// Graph View Variant：
//   - view=graph/default：实体图谱
//   - view=map：MapLibre 真地图
//   - view=cards：Understand Anything 风格 Cards graph
import dynamic from 'next/dynamic'
import { GitBranch, Globe2, LayoutDashboard } from 'lucide-react'
import { useParams, useSearchParams } from 'next/navigation'
import { AnimatedSegmentedSwitch } from '@/components/codeset-workspace/AnimatedSegmentedSwitch'
import { GraphEntityView } from './_components/GraphEntityView'

type PublicGraphTarget = 'graph' | 'map' | 'cards'

// dynamic import：各自打包、按需加载、ssr:false（MapLibre/React Flow 均依赖 window/WebGL）。
const MapLibreView = dynamic(() => import('./map/_map/MapLibreView'), {
    ssr: false,
    loading: () => <GraphPageLoading />,
})
const CardsGraphPage = dynamic(() => import('./cards/CardsGraphPage'), {
    ssr: false,
    loading: () => <GraphPageLoading />,
})

function GraphPageLoading() {
    return (
        <div className="flex h-full min-h-0 flex-1 items-center justify-center bg-background">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-muted border-t-primary" />
        </div>
    )
}

export default function GraphPage() {
    const params = useParams()
    const searchParams = useSearchParams()
    const id = typeof params.id === 'string' ? params.id : Array.isArray(params.id) ? params.id[0] : ''
    const rawTarget = searchParams.get('view')
    const target: PublicGraphTarget = rawTarget === 'map' || rawTarget === 'cards' ? rawTarget : 'graph'

    if (!id) return null

    const viewSwitch = (
        <GraphViewSwitch projectId={id} current={target} />
    )
    if (target === 'cards') return <CardsGraphPage projectId={id} viewSwitch={viewSwitch} />
    if (target === 'graph') return <GraphEntityView projectId={id} viewSwitch={viewSwitch} />
    return <MapLibreView projectId={id} viewSwitch={viewSwitch} />
}

function GraphViewSwitch({ projectId, current }: { projectId: string; current: PublicGraphTarget }) {
    return (
        <AnimatedSegmentedSwitch
            testId="graph-view-switch"
            items={[
                { key: 'graph', href: `/codesets/${projectId}/graph`, label: 'Graph', icon: GitBranch, testId: 'graph-view-graph' },
                { key: 'map', href: `/codesets/${projectId}/graph?view=map`, label: 'Map', icon: Globe2, testId: 'graph-view-map' },
                { key: 'cards', href: `/codesets/${projectId}/graph?view=cards`, label: 'Card', icon: LayoutDashboard, testId: 'graph-view-cards' },
            ]}
            activeKey={current}
            ariaLabel="图谱视图切换"
            showLabels
            variant="topbar"
            className="pointer-events-auto bg-gray-50/90"
        />
    )
}
