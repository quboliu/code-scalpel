import type { ExplorerOverlayKind } from './explorerStore'

// URL 深链接：只编「重放指令」（种子/拓展深度/叠加层），不编完整画布状态
// （完整状态走快照）。可贴进 PR / issue 直接还原视图。
export interface ExplorerURLState {
    seed?: string
    depth?: number
    overlay?: Exclude<ExplorerOverlayKind, 'none'>
}

const OVERLAY_KINDS = new Set(['complexity', 'hotspot', 'deadcode', 'cycles'])

export function parseExplorerURL(search: URLSearchParams): ExplorerURLState {
    const state: ExplorerURLState = {}
    const seed = search.get('seed')
    if (seed) state.seed = seed
    const depth = Number(search.get('depth'))
    if (Number.isInteger(depth) && depth >= 1 && depth <= 3) state.depth = depth
    const overlay = search.get('overlay')
    if (overlay && OVERLAY_KINDS.has(overlay)) state.overlay = overlay as ExplorerURLState['overlay']
    return state
}

// 用 replaceState 静默更新，不触发 Next 路由重渲染。保留 view 之外的既有参数。
export function writeExplorerURL(state: ExplorerURLState) {
    const url = new URL(window.location.href)
    url.searchParams.delete('seed')
    url.searchParams.delete('depth')
    url.searchParams.delete('overlay')
    if (state.seed) url.searchParams.set('seed', state.seed)
    if (state.depth) url.searchParams.set('depth', String(state.depth))
    if (state.overlay) url.searchParams.set('overlay', state.overlay)
    window.history.replaceState(null, '', url.toString())
}
