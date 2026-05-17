'use client'

// page.tsx —— 仅是 engine dispatcher，无任何业务逻辑。
//
// 物理隔离的两套前端：
//   - 默认: V2 React Flow + LayerTabs + Container 折叠展开（_v2/）
//   - ?engine=g6: G6 city-map + 全套深度功能（Snapshot Diff / Analysis / CFG / 热力图 /
//                 Bookmark / PathFinder / Insights / Catalog）（_legacy/）
//
// 两套各自独立 chrome、独立 state、独立组件、独立算法；互不 import、互不污染。

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'

type GraphEngine = 'rf' | 'g6'

function resolveEngine(): GraphEngine {
    if (typeof window === 'undefined') return 'rf'
    const params = new URLSearchParams(window.location.search)
    const v = params.get('engine')
    if (v === 'g6' || v === 'rf') return v
    return 'rf'
}

// dynamic import：两套各自打包，按需加载，互不连带；ssr: false 避免 V2 (React Flow) /
// Legacy (G6) 客户端依赖在 SSR 期被无谓 evaluate。
const V2GraphPage = dynamic(() => import('./_v2/V2GraphPage'), {
    ssr: false,
    loading: () => <GraphPageLoading />,
})
const LegacyGraphPage = dynamic(() => import('./_legacy/LegacyGraphPage'), {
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
    const [engine, setEngine] = useState<GraphEngine>('rf')
    useEffect(() => { setEngine(resolveEngine()) }, [])
    return engine === 'g6' ? <LegacyGraphPage /> : <V2GraphPage />
}
