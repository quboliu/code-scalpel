'use client'

// /codesets/[id]/graph/map —— MapLibre 真地图视图路由（ADR 0023 修订三 / M2）。
// 取代旧 deck.gl + protobuf 瓦片渲染：只读后端 GeoJSON（固化布局投影 lng/lat），
// 用开源地图引擎 MapLibre GL JS 渲染（缩放/平移/标签碰撞/LOD 引擎自带）。
import { useParams } from 'next/navigation'
import dynamic from 'next/dynamic'

// ssr:false：MapLibre GL JS 依赖 window/WebGL，禁止 SSR 期 evaluate。
const MapLibreView = dynamic(() => import('./_map/MapLibreView'), {
    ssr: false,
    loading: () => (
        <div className="flex h-full min-h-0 flex-1 items-center justify-center bg-slate-50">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-slate-500" />
        </div>
    ),
})

export default function GraphMapPage() {
    const params = useParams()
    const id = typeof params.id === 'string' ? params.id : Array.isArray(params.id) ? params.id[0] : ''
    if (!id) return null
    return <MapLibreView projectId={id} />
}
