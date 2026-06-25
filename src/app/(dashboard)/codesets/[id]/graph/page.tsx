'use client'

// page.tsx —— 图谱主视图 dispatcher。
//
// 2026-06-24 R2：旧 engine 逃生口已删除，graph route 只保留正式
// Graph View Variant：
//   - view=map/default：MapLibre 真地图
//   - view=cards：Understand Anything 风格 Cards graph
import { useCallback } from 'react'
import dynamic from 'next/dynamic'
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation'

type PublicGraphTarget = 'map' | 'cards'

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
    const pathname = usePathname()
    const router = useRouter()
    const searchParams = useSearchParams()
    const id = typeof params.id === 'string' ? params.id : Array.isArray(params.id) ? params.id[0] : ''
    const target: PublicGraphTarget = searchParams.get('view') === 'cards' ? 'cards' : 'map'

    const switchView = useCallback((nextTarget: PublicGraphTarget) => {
        const search = new URLSearchParams(searchParams.toString())
        search.delete('engine')
        if (nextTarget === 'cards') {
            search.set('view', 'cards')
        } else {
            search.delete('view')
        }
        const query = search.toString()
        router.push(query ? `${pathname}?${query}` : pathname)
    }, [pathname, router, searchParams])

    if (!id) return null

    const viewSwitch = (
        <GraphViewSwitch current={target} onChange={switchView} />
    )
    if (target === 'cards') return <CardsGraphPage projectId={id} viewSwitch={viewSwitch} />
    return <MapLibreView projectId={id} viewSwitch={viewSwitch} />
}

function GraphViewSwitch({ current, onChange }: { current: PublicGraphTarget; onChange: (target: PublicGraphTarget) => void }) {
    return (
        <div
            data-testid="graph-view-switch"
            className="pointer-events-auto inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white/95 p-0.5 text-xs font-semibold shadow-md backdrop-blur-sm"
            aria-label="图谱视图切换"
        >
            <button
                type="button"
                data-testid="graph-view-map"
                aria-pressed={current === 'map'}
                onClick={() => onChange('map')}
                className={`rounded-md px-3 py-1.5 transition ${current === 'map' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
                地图
            </button>
            <button
                type="button"
                data-testid="graph-view-cards"
                aria-pressed={current === 'cards'}
                onClick={() => onChange('cards')}
                className={`rounded-md px-3 py-1.5 transition ${current === 'cards' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            >
                Cards
            </button>
        </div>
    )
}
