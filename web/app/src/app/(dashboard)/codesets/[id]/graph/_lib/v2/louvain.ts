// 移植自 Understand-Anything 原型 packages/dashboard/src/utils/louvain.ts
// 在节点集 + 边子集上跑 Louvain 社区检测，返回 nodeId → communityId。
import Graph from 'graphology'
import louvain from 'graphology-communities-louvain'
import type { KGEdge } from '../types'

export function detectCommunities(
    nodeIds: string[],
    edges: KGEdge[],
): Map<string, number> {
    const ids = new Set(nodeIds)
    const g = new Graph({ type: 'undirected', multi: false })
    for (const id of nodeIds) g.addNode(id)
    for (const e of edges) {
        if (!ids.has(e.source) || !ids.has(e.target)) continue
        if (e.source === e.target) continue
        if (g.hasEdge(e.source, e.target)) continue
        g.addEdge(e.source, e.target)
    }
    const result = louvain(g) as Record<string, number>
    const map = new Map<string, number>()
    for (const id of nodeIds) {
        map.set(id, result[id] ?? -1)
    }
    // 防御：把任何 -1（断连节点）赋为唯一新 id，避免坍缩进一个 cluster
    let next = Math.max(...Array.from(map.values()).filter((v) => v >= 0), -1) + 1
    Array.from(map.entries()).forEach(([id, c]) => {
        if (c === -1) map.set(id, next++)
    })
    return map
}
