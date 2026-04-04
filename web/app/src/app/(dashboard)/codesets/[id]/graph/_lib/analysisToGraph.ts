/**
 * Convert analysis API responses into { nodes, edges } format
 * suitable for KGGraphRenderer.
 */
import type { KGNode, KGEdge } from './types'
import type {
    AnalysisCallerInfo,
    AnalysisCallPath,
    AnalysisImpactReport,
    AnalysisImplementor,
    AnalysisInterfaceInfo,
    AnalysisFieldAccess,
    AnalysisCoupling,
    AnalysisEntity,
} from '@/lib/api'

/* ── Helpers ── */

function entityToNode(e: { id: string; name: string; kind?: string; file?: string }, fallbackKind = 'Function'): KGNode {
    return {
        id: e.id,
        label: e.name,
        displayLabel: e.name,
        package: e.file?.split('/').slice(0, -1).join('/') || 'unknown',
        type: e.kind || fallbackKind,
    }
}

function callerInfoToNode(c: AnalysisCallerInfo): KGNode {
    return {
        id: c.id,
        label: c.name,
        displayLabel: c.name,
        package: c.file?.split('/').slice(0, -1).join('/') || 'unknown',
        type: c.kind || 'Function',
    }
}

/* ── Converters ── */

export type AnalysisGraphResult = {
    nodes: KGNode[]
    edges: KGEdge[]
    title: string
    subtitle?: string
}

/** Callers of a function → tree of upstream callers */
export function callersToGraph(callers: AnalysisCallerInfo[], targetNode: KGNode): AnalysisGraphResult {
    const nodes: KGNode[] = [targetNode]
    const edges: KGEdge[] = []
    const seen = new Set<string>([targetNode.id])

    // Sort by depth for hierarchical layering
    const sorted = [...callers].sort((a, b) => a.depth - b.depth)
    for (const c of sorted) {
        if (seen.has(c.id)) continue
        nodes.push(callerInfoToNode(c))
        seen.add(c.id)
        // Callers call the target
        edges.push({ source: c.id, target: targetNode.id, label: 'CALLS' })
    }

    return { nodes, edges, title: '上游调用者', subtitle: targetNode.displayLabel }
}

/** Callees of a function → tree of downstream calls */
export function calleesToGraph(callees: AnalysisCallerInfo[], sourceNode: KGNode): AnalysisGraphResult {
    const nodes: KGNode[] = [sourceNode]
    const edges: KGEdge[] = []
    const seen = new Set<string>([sourceNode.id])

    const sorted = [...callees].sort((a, b) => a.depth - b.depth)
    for (const c of sorted) {
        if (seen.has(c.id)) continue
        nodes.push(callerInfoToNode(c))
        seen.add(c.id)
        edges.push({ source: sourceNode.id, target: c.id, label: 'CALLS' })
    }

    return { nodes, edges, title: '下游被调用', subtitle: sourceNode.displayLabel }
}

/** Shortest call path between two functions */
export function callPathToGraph(result: AnalysisCallPath): AnalysisGraphResult {
    if (!result.found || result.path.length === 0) {
        return { nodes: [], edges: [], title: '调用路径', subtitle: '未找到路径' }
    }
    const nodes: KGNode[] = result.path.map(e => entityToNode(e))
    const edges: KGEdge[] = []
    for (let i = 0; i < result.path.length - 1; i++) {
        edges.push({ source: result.path[i].id, target: result.path[i + 1].id, label: 'CALLS' })
    }
    return { nodes, edges, title: '调用路径', subtitle: `深度 ${result.depth}` }
}

/** Impact analysis → multi-ring: direct callers, transitive callers, readers/writers */
export function impactToGraph(report: AnalysisImpactReport, targetNode: KGNode): AnalysisGraphResult {
    const nodes: KGNode[] = [targetNode]
    const edges: KGEdge[] = []
    const seen = new Set<string>([targetNode.id])

    const addEntity = (e: AnalysisEntity | AnalysisCallerInfo, edgeLabel: string, direction: 'in' | 'out') => {
        if (seen.has(e.id)) return
        nodes.push(entityToNode(e))
        seen.add(e.id)
        if (direction === 'in') edges.push({ source: e.id, target: targetNode.id, label: edgeLabel })
        else edges.push({ source: targetNode.id, target: e.id, label: edgeLabel })
    }

    report.direct_callers?.forEach(e => addEntity(e, 'CALLS', 'in'))
    report.transitive_callers?.forEach(e => addEntity(e, 'CALLS', 'in'))
    report.implementors?.forEach(e => addEntity(e, 'IMPLEMENTS', 'in'))
    report.readers?.forEach(e => addEntity(e, 'READS', 'in'))
    report.writers?.forEach(e => addEntity(e, 'WRITES', 'in'))

    return {
        nodes, edges,
        title: '影响面分析',
        subtitle: `${targetNode.displayLabel} — 影响 ${report.affected_packages?.length || 0} 个包`,
    }
}

/** Interface implementations → star graph */
export function implementationsToGraph(impls: AnalysisImplementor[], interfaceNode: KGNode): AnalysisGraphResult {
    const nodes: KGNode[] = [interfaceNode]
    const edges: KGEdge[] = []

    for (const impl of impls) {
        const node: KGNode = {
            id: impl.type_id,
            label: impl.type_name,
            displayLabel: impl.type_name,
            package: impl.file?.split('/').slice(0, -1).join('/') || 'unknown',
            type: impl.kind || 'Struct',
        }
        nodes.push(node)
        edges.push({ source: impl.type_id, target: interfaceNode.id, label: 'IMPLEMENTS' })
    }

    return { nodes, edges, title: '接口实现', subtitle: interfaceNode.displayLabel }
}

/** Interfaces implemented by a type → star graph */
export function interfacesOfToGraph(interfaces: AnalysisInterfaceInfo[], typeNode: KGNode): AnalysisGraphResult {
    const nodes: KGNode[] = [typeNode]
    const edges: KGEdge[] = []

    for (const iface of interfaces) {
        const node: KGNode = {
            id: iface.interface_id,
            label: iface.interface_name,
            displayLabel: iface.interface_name,
            package: iface.file?.split('/').slice(0, -1).join('/') || 'unknown',
            type: 'Interface',
        }
        nodes.push(node)
        edges.push({ source: typeNode.id, target: iface.interface_id, label: 'IMPLEMENTS' })
    }

    return { nodes, edges, title: '实现的接口', subtitle: typeNode.displayLabel }
}

/** Field access → readers and writers */
export function fieldAccessToGraph(access: AnalysisFieldAccess, fieldNode: KGNode): AnalysisGraphResult {
    const nodes: KGNode[] = [fieldNode]
    const edges: KGEdge[] = []
    const seen = new Set<string>([fieldNode.id])

    access.readers?.forEach(e => {
        if (seen.has(e.id)) return
        nodes.push(entityToNode(e))
        seen.add(e.id)
        edges.push({ source: e.id, target: fieldNode.id, label: 'READS' })
    })
    access.writers?.forEach(e => {
        if (seen.has(e.id)) return
        nodes.push(entityToNode(e))
        seen.add(e.id)
        edges.push({ source: e.id, target: fieldNode.id, label: 'WRITES' })
    })

    return { nodes, edges, title: '字段读写', subtitle: fieldNode.displayLabel }
}

/** Package coupling → bipartite graph */
export function couplingToGraph(couplings: AnalysisCoupling[]): AnalysisGraphResult {
    const nodes: KGNode[] = []
    const edges: KGEdge[] = []

    for (const c of couplings) {
        nodes.push({
            id: c.package_path,
            label: c.package_path,
            displayLabel: c.package_path.split('/').pop() || c.package_path,
            package: c.package_path,
            type: 'Package',
        })
    }

    // Connect packages with high coupling (instability > 0.5 to instability < 0.5)
    const stable = couplings.filter(c => c.instability <= 0.5)
    const unstable = couplings.filter(c => c.instability > 0.5)
    for (const u of unstable) {
        for (const s of stable.slice(0, 3)) {
            edges.push({ source: u.package_path, target: s.package_path, label: 'IMPORTS' })
        }
    }

    return { nodes, edges, title: '包耦合度', subtitle: `${couplings.length} 个包` }
}
