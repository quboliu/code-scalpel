// 统一的"顶层分组"抽象，让 LayerTabs / V2GraphView 同时支持
// "按包结构"（默认）与"按启发式架构层"两种 view mode。
import type { KGNode } from './types'
import { groupByLayer } from './layerDetector'
import { groupByPackage } from './packageDetector'

export type GraphViewMode = 'package' | 'layer'

export interface GraphGroup {
    /** namespaced id，避免两种 mode 的 id 冲突。'layer:api' / 'pkg:etcdserver' */
    id: string
    /** tab 上显示的名字 */
    name: string
    /** hover 提示（可选） */
    description?: string
    /** tab 色条 / dot —— css color token */
    accent: string
    /** 属于该组的节点 id 列表 */
    nodeIds: string[]
}

export interface GroupDerivation {
    groups: GraphGroup[]
    ungrouped: string[]
}

/** 根据 view mode 派生顶层分组。layer 模式委托给 layerDetector，package 模式委托给 packageDetector。*/
export function deriveGroups(nodes: KGNode[], mode: GraphViewMode): GroupDerivation {
    if (mode === 'layer') {
        const lg = groupByLayer(nodes)
        return {
            groups: lg.layers.map(({ layer, nodeIds }) => ({
                id: layer.id,
                name: layer.name,
                description: layer.description,
                accent: layer.accent,
                nodeIds,
            })),
            ungrouped: lg.ungrouped,
        }
    }
    return groupByPackage(nodes)
}
