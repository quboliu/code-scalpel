'use client'

// page.tsx —— 图谱主视图 dispatcher。
//
// 2026-06-13 cutover：上线新「MapLibre 真地图」为默认主视图（有机城区 → treemap 街区 →
// 文件楼 → 函数房间，四级缩放 + 分级走廊路网）。旧两套图谱前端**已下线**（不再有任何 UI 入口）：
//   - React Flow（_v2/）
//   - G6 city-map + 深度功能（_legacy/）
// 二者仅保留 `?engine=rf` / `?engine=g6` 隐藏逃生口（待确认地图功能对等后清理删除）。
// 正式 view 参数目前支持：
//   - view=map/default：MapLibre 真地图
//   - view=cards：Understand Anything 风格 Cards graph
import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { useParams } from 'next/navigation'

type GraphTarget = 'map' | 'cards' | 'rf' | 'g6'

function resolveTarget(): GraphTarget {
    if (typeof window === 'undefined') return 'map'
    const params = new URLSearchParams(window.location.search)
    const engine = params.get('engine')
    if (engine === 'g6' || engine === 'rf') return engine
    const view = params.get('view')
    if (view === 'cards') return 'cards'
    return 'map'
}

// dynamic import：各自打包、按需加载、ssr:false（MapLibre/React Flow/G6 均依赖 window/WebGL）。
const MapLibreView = dynamic(() => import('./map/_map/MapLibreView'), {
    ssr: false,
    loading: () => <GraphPageLoading />,
})
const V2GraphPage = dynamic(() => import('./_v2/V2GraphPage'), {
    ssr: false,
    loading: () => <GraphPageLoading />,
})
const LegacyGraphPage = dynamic(() => import('./_legacy/LegacyGraphPage'), {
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
    const id = typeof params.id === 'string' ? params.id : Array.isArray(params.id) ? params.id[0] : ''
    const [target, setTarget] = useState<GraphTarget>('map')
    useEffect(() => {
        setTarget(resolveTarget())
    }, [])
    if (target === 'g6') return <LegacyGraphPage />
    if (target === 'rf') return <V2GraphPage />
    if (!id) return null
    if (target === 'cards') return <CardsGraphPage projectId={id} />
    return <MapLibreView projectId={id} />
}
