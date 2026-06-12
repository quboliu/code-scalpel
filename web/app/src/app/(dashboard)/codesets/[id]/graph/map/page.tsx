'use client'

// /codesets/[id]/graph/map —— deck.gl 地图视图路由（S3）。
// 本期独立挂载，旧 graph 页面零改动；S5 对等验证后才替换旧画布。
import { useParams } from 'next/navigation'
import dynamic from 'next/dynamic'

// ssr:false：deck.gl / luma.gl 依赖 WebGL，禁止 SSR 期 evaluate。
const MapGraphView = dynamic(() => import('./_map/MapGraphView'), {
    ssr: false,
    loading: () => (
        <div className="flex h-full min-h-0 flex-1 items-center justify-center bg-background">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-muted border-t-primary" />
        </div>
    ),
})

export default function GraphMapPage() {
    const params = useParams()
    const id = typeof params.id === 'string' ? params.id : Array.isArray(params.id) ? params.id[0] : ''
    if (!id) return null
    return <MapGraphView projectId={id} />
}
