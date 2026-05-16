// 移植自 Understand-Anything 原型 packages/dashboard/src/utils/containers.ts
// 把 KGNode 按"文件夹路径前缀"或"Louvain 社区"自动聚合成 container 大盒子。
import type { KGNode, KGEdge } from '../types'
import { getNodeFilePath } from '../buildFileTree'
import { detectCommunities } from './louvain'

/** 与 buildFileTree.deriveSyntheticPath 同源——后端 graph 接口暂未返回 file_path 时
 *  用 qualified_name 派生包路径（"a.b.c" → "a/b/c"），让节点能按"包路径前缀"自然聚合。*/
function getNodePathLike(node: KGNode): string | null {
    const realPath = getNodeFilePath(node)
    if (realPath) return realPath
    const raw = node.raw as { qualified_name?: unknown } | undefined
    const q = typeof raw?.qualified_name === 'string' ? raw.qualified_name : null
    const base = q || node.label || node.displayLabel || node.id
    if (!base) return null
    return base.replace(/\./g, '/').replace(/\/+/g, '/').replace(/^\/+/, '')
}

export interface DerivedContainer {
    id: string
    name: string
    nodeIds: string[]
    strategy: 'folder' | 'community'
}

export interface DeriveResult {
    containers: DerivedContainer[]
    /** 未被任何 container 收编的节点 id（直接放在容器外）*/
    ungrouped: string[]
}

const MIN_BUCKET_COUNT = 2
const MAX_CONCENTRATION = 0.7
const MIN_NODES_FOR_SUPPRESSION = 3
const ROOT_BUCKET = '~'

/** 共同目录前缀。先取 dirname，找到边界 `/` 处的最长公共串。*/
function commonPrefix(paths: string[]): string {
    if (paths.length === 0) return ''
    const dirs = paths.map((p) => {
        const slash = p.lastIndexOf('/')
        return slash >= 0 ? p.slice(0, slash) : ''
    })
    let prefix = dirs[0]
    for (const d of dirs) {
        while (!d.startsWith(prefix)) {
            prefix = prefix.slice(0, -1)
            if (!prefix) return ''
        }
    }
    const lastSlash = prefix.lastIndexOf('/')
    return lastSlash >= 0 ? prefix.slice(0, lastSlash + 1) : ''
}

function firstSegment(path: string): string {
    const slash = path.indexOf('/')
    return slash >= 0 ? path.slice(0, slash) : path
}

function groupByFolder(nodes: KGNode[]): {
    groups: Map<string, string[]>
    rooted: string[]
} {
    const withPath = nodes
        .map((n) => ({ id: n.id, path: getNodePathLike(n) }))
        .filter((x): x is { id: string; path: string } => !!x.path)
    const lcp = commonPrefix(withPath.map((n) => n.path))
    const groups = new Map<string, string[]>()
    const rooted: string[] = []
    for (const n of nodes) {
        const path = getNodePathLike(n)
        if (!path) {
            rooted.push(n.id)
            continue
        }
        const stripped = path.slice(lcp.length)
        if (!stripped.includes('/')) {
            rooted.push(n.id)
            continue
        }
        const seg = firstSegment(stripped)
        const arr = groups.get(seg) ?? []
        arr.push(n.id)
        groups.set(seg, arr)
    }
    return { groups, rooted }
}

function shouldFallbackToCommunity(
    groups: Map<string, string[]>,
    rooted: string[],
    totalNodes: number,
): boolean {
    const bucketCount = groups.size + (rooted.length > 0 ? 1 : 0)
    if (bucketCount < MIN_BUCKET_COUNT) return true
    const values = Array.from(groups.values())
    for (const ids of values) {
        if (ids.length / totalNodes > MAX_CONCENTRATION) return true
    }
    if (rooted.length / totalNodes > MAX_CONCENTRATION) return true
    return false
}

export function deriveContainers(
    nodes: KGNode[],
    edges: KGEdge[],
    forceStrategy?: 'folder' | 'community' | 'auto',
): DeriveResult {
    if (nodes.length === 0) return { containers: [], ungrouped: [] }

    const { groups, rooted } = groupByFolder(nodes)
    const useCommunity = forceStrategy === 'community'
        || (forceStrategy !== 'folder' && shouldFallbackToCommunity(groups, rooted, nodes.length))

    let containers: DerivedContainer[]
    if (useCommunity) {
        const communities = detectCommunities(nodes.map((n) => n.id), edges)
        const byCommunity = new Map<number, string[]>()
        Array.from(communities.entries()).forEach(([nodeId, cid]) => {
            const arr = byCommunity.get(cid) ?? []
            arr.push(nodeId)
            byCommunity.set(cid, arr)
        })
        const sorted = Array.from(byCommunity.entries()).sort((a, b) => a[0] - b[0])
        containers = sorted.map(([cid, ids], i) => ({
            id: `container:cluster-${cid}`,
            name: i < 26 ? `Cluster ${String.fromCharCode(65 + i)}` : `Cluster ${i + 1}`,
            nodeIds: ids,
            strategy: 'community' as const,
        }))
    } else {
        containers = Array.from(groups.entries()).map(([seg, ids]) => ({
            id: `container:${seg}`,
            name: seg,
            nodeIds: ids,
            strategy: 'folder' as const,
        }))
        if (rooted.length > 0) {
            containers.push({
                id: `container:${ROOT_BUCKET}`,
                name: ROOT_BUCKET,
                nodeIds: rooted,
                strategy: 'folder' as const,
            })
        }
    }

    // 单子节点 container 直接打散（除非节点总数 < 3，那时少量分组也有意义）
    const ungrouped: string[] = []
    if (nodes.length >= MIN_NODES_FOR_SUPPRESSION) {
        containers = containers.filter((c) => {
            if (c.nodeIds.length === 1) {
                ungrouped.push(c.nodeIds[0])
                return false
            }
            return true
        })
    }

    return { containers, ungrouped }
}
