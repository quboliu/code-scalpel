// KGNode → CustomNodeData 适配器
import type { KGNode, KGEdge } from './types'
import type { CustomNodeData } from './v2Types'

/** 启发式：根据节点 type / 边数粗暴推断复杂度。后端有真实指标后替换。*/
function inferComplexity(node: KGNode, outDeg: number, inDeg: number): 'simple' | 'moderate' | 'complex' {
    const t = (node.type || '').toLowerCase()
    if (t === 'package' || t === 'module' || t === 'file') {
        if (outDeg + inDeg > 50) return 'complex'
        if (outDeg + inDeg > 15) return 'moderate'
        return 'simple'
    }
    // 函数 / 方法等
    if (outDeg + inDeg > 20) return 'complex'
    if (outDeg + inDeg > 5) return 'moderate'
    return 'simple'
}

/** v1 summary fallback：没有 AI summary 时用 type + 路径 + 度数构造一句话。*/
function buildFallbackSummary(node: KGNode, outDeg: number, inDeg: number): string {
    const type = node.type || 'entity'
    const pkg = node.package || ''
    const pieces: string[] = []
    pieces.push(type)
    if (pkg && pkg !== 'unknown') pieces.push(`in ${pkg}`)
    if (outDeg > 0 || inDeg > 0) pieces.push(`(${outDeg} out · ${inDeg} in)`)
    return pieces.join(' ')
}

export function kgNodeToCustomNodeData(
    node: KGNode,
    edges: KGEdge[],
    overrides?: Partial<CustomNodeData>,
): CustomNodeData {
    const outDeg = edges.filter((e) => e.source === node.id).length
    const inDeg = edges.filter((e) => e.target === node.id).length
    const raw = (node.raw as Record<string, unknown> | undefined) ?? {}
    const summaryFromRaw = typeof raw.summary === 'string' ? (raw.summary as string) : null
    return {
        label: node.displayLabel || node.label,
        nodeType: (node.type || 'entity').toLowerCase(),
        summary: summaryFromRaw || buildFallbackSummary(node, outDeg, inDeg),
        complexity: inferComplexity(node, outDeg, inDeg),
        isSelected: false,
        isHighlighted: false,
        incomingCount: inDeg,
        outgoingCount: outDeg,
        ...overrides,
    }
}
