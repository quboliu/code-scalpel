import { api } from '@/lib/api'

import type { ExplorerNode, ExplorerOverlayKind } from './explorerStore'

// analysis 端点说 property-id 方言，画布节点键是 elementId；实体节点的
// raw.properties.id 携带 property id，据此建桥。命不中再按 name+type 兜底。
function buildBridges(nodes: Record<string, ExplorerNode>) {
    const byPropertyId = new Map<string, string>()
    const byName = new Map<string, string>()
    for (const node of Object.values(nodes)) {
        if (node.kind !== 'entity') continue
        const propertyId = node.raw?.properties?.id
        if (typeof propertyId === 'string' && propertyId) byPropertyId.set(propertyId, node.id)
        if (node.label) byName.set(node.label, node.id)
    }
    return { byPropertyId, byName }
}

// 返回 nodeId → 强度(0..1)。canvas 上没有对应节点的分析结果直接丢弃。
export async function fetchOverlayData(
    kind: Exclude<ExplorerOverlayKind, 'none'>,
    projectId: string,
    nodes: Record<string, ExplorerNode>,
): Promise<Record<string, number>> {
    const { byPropertyId, byName } = buildBridges(nodes)
    const resolve = (id: string | undefined, name: string | undefined): string | undefined =>
        (id && byPropertyId.get(id)) || (name && byName.get(name)) || undefined

    const data: Record<string, number> = {}
    if (kind === 'complexity') {
        const items = await api.graph.analysis.complexity(projectId, 1, 200)
        const max = Math.max(1, ...items.map((item) => item.count))
        for (const item of items) {
            const nodeId = resolve(item.id, item.name)
            if (nodeId) data[nodeId] = item.count / max
        }
    } else if (kind === 'hotspot') {
        const items = await api.graph.analysis.callHotspots(projectId, 100)
        const max = Math.max(1, ...items.map((item) => item.count))
        for (const item of items) {
            const nodeId = resolve(item.id, item.name)
            if (nodeId) data[nodeId] = item.count / max
        }
    } else if (kind === 'deadcode') {
        const items = await api.graph.analysis.deadCode(projectId)
        for (const item of items) {
            const nodeId = resolve(item.id, item.name)
            if (nodeId) data[nodeId] = 1
        }
    } else if (kind === 'cycles') {
        const { cycles } = await api.graph.analysis.circularDeps(projectId)
        const cyclePkgs = new Set(cycles.flat())
        for (const node of Object.values(nodes)) {
            if (node.kind !== 'entity') continue
            const qualifiedName = node.raw?.properties?.qualified_name
            const pkg = node.raw?.properties?.package
            const hit =
                (typeof pkg === 'string' && cyclePkgs.has(pkg)) ||
                (typeof qualifiedName === 'string' && [...cyclePkgs].some((cycle) => qualifiedName.startsWith(`${cycle}.`)))
            if (hit) data[node.id] = 1
        }
    }
    return data
}

// 叠加层种类的稳定顺序；用户可见 label 走 messages/* 的 graph.overlay* 翻译键，
// 由 ExplorerView 用 useTranslations('graph') 解析（见 OVERLAY_LABEL_KEYS）。
export const OVERLAY_KINDS: Array<Exclude<ExplorerOverlayKind, 'none'>> = ['complexity', 'hotspot', 'deadcode', 'cycles']
