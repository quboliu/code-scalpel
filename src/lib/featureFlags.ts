/**
 * Feature flag helpers for the graph "city map" v2 experience.
 *
 * Resolution order (first match wins):
 *   1. URL param ?legacy=1 → forced OFF (escape hatch)
 *   2. URL param ?city_map=1 → forced ON (small-flow opt-in)
 *   3. env NEXT_PUBLIC_GRAPH_CITY_MAP_V2=1 → default ON
 *   4. otherwise OFF
 *
 * Safe to call on the server: returns false there (no window).
 */
export type GraphColorMode = 'legacy' | 'city'

export function isCityMapModeEnabled(search?: string): boolean {
    if (typeof window === 'undefined') return false
    const params = new URLSearchParams(search ?? window.location.search)
    if (params.get('legacy') === '1') return false
    if (params.get('city_map') === '1') return true
    return process.env.NEXT_PUBLIC_GRAPH_CITY_MAP_V2 === '1'
}

export function resolveGraphColorMode(search?: string): GraphColorMode {
    return isCityMapModeEnabled(search) ? 'city' : 'legacy'
}
