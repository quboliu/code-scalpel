import type { FileNode, FlatTreeNode } from './types'

export function nodeMatchesFilter(node: FileNode, filter: string): boolean {
    if (!filter) return true
    const target = filter.toLowerCase()
    if (node.name.toLowerCase().includes(target)) return true
    if (node.children && node.children.length > 0) {
        return node.children.some((child) => nodeMatchesFilter(child, filter))
    }
    return false
}

export function findFirstBrowsableFile(node: FileNode | null): string | null {
    if (!node) return null
    if (node.type === 'file') return node.path
    for (const child of node.children || []) {
        const found = findFirstBrowsableFile(child)
        if (found) return found
    }
    return null
}

export function collectAncestorPaths(filePath: string | null): string[] {
    if (!filePath) return []
    const parts = filePath.split('/').filter(Boolean)
    const ancestors: string[] = []
    let current = ''
    for (let index = 0; index < parts.length - 1; index += 1) {
        current = current ? `${current}/${parts[index]}` : parts[index]
        ancestors.push(current)
    }
    return ancestors
}

export function collectAllFilePaths(node: FileNode | null, result: Set<string>): void {
    if (!node) return
    if (node.type === 'file' && node.path) result.add(node.path)
    for (const child of node.children || []) {
        collectAllFilePaths(child, result)
    }
}

export function resolveRelativePath(absolutePath: string, knownPaths: Set<string>): string | null {
    if (!absolutePath) return null
    const p = absolutePath.replace(/^\/+/, '')
    if (knownPaths.has(p)) return p
    const segments = p.split('/')
    for (let i = 1; i < segments.length; i++) {
        const candidate = segments.slice(i).join('/')
        if (knownPaths.has(candidate)) return candidate
    }
    return null
}

export function countVisibleNodes(node: FileNode | null): number {
    if (!node) return 0
    return 1 + (node.children || []).reduce((sum, child) => sum + countVisibleNodes(child), 0)
}

export function humanizeBytes(size: number): string {
    if (!Number.isFinite(size) || size < 1024) return `${size} B`
    const units = ['KB', 'MB', 'GB']
    let value = size
    let unitIndex = -1
    while (value >= 1024 && unitIndex < units.length - 1) {
        value /= 1024
        unitIndex += 1
    }
    return `${value.toFixed(value >= 10 || unitIndex === 0 ? 1 : 2)} ${units[unitIndex]}`
}

export function splitLines(content: string): string[] {
    if (!content) return []
    const normalized = content.replace(/\r\n/g, '\n')
    const lines = normalized.split('\n')
    if (normalized.endsWith('\n')) lines.pop()
    return lines
}

export function nodeHasGraphFile(node: FileNode, graphPaths: Set<string>): boolean {
    if (node.type === 'file') {
        // graphPaths 已经包含 Neo4j 每条 file 路径的所有后缀（见 files/page.tsx）。
        // 但 tree path 也可能比 Neo4j path 更长（Java: tree=src/main/java/org/x/Foo.java,
        // neo4j=org/x/Foo.java；C++: tree=benchmarks/db_bench.cc, neo4j=leveldb-1.23/benchmarks/db_bench.cc）。
        // 所以再对 tree path 枚举后缀，任一命中 graphPaths 即算命中（双向 suffix match）。
        if (graphPaths.has(node.path)) return true
        const segments = node.path.split('/')
        for (let i = 1; i < segments.length; i++) {
            if (graphPaths.has(segments.slice(i).join('/'))) return true
        }
        return false
    }
    if (!node.children?.length) return false
    return node.children.some(child => nodeHasGraphFile(child, graphPaths))
}

/** Flatten a tree into a list for virtualized rendering */
export function flattenTree(
    node: FileNode,
    expanded: Set<string>,
    depth: number,
    filter: string,
    graphFilterOn: boolean,
    graphFilePaths: Set<string>,
): FlatTreeNode[] {
    const result: FlatTreeNode[] = []

    const walk = (n: FileNode, d: number) => {
        // Apply filters
        if (filter && !nodeMatchesFilter(n, filter)) return
        if (graphFilterOn && graphFilePaths.size > 0 && !nodeHasGraphFile(n, graphFilePaths)) return

        const isDir = n.type === 'dir'
        const forceExpand = !!(filter || (graphFilterOn && graphFilePaths.size > 0))
        const isExpanded = forceExpand || expanded.has(n.path)

        result.push({ node: n, depth: d, isExpanded, isDir })

        if (isDir && isExpanded && n.children?.length) {
            for (const child of n.children) {
                walk(child, d + 1)
            }
        }
    }

    // Start from children of root to skip root node itself
    if (node.children) {
        for (const child of node.children) {
            walk(child, depth)
        }
    }

    return result
}

import type { FGNode, FGEdge } from './types'

export function computeDefaultVisible(nodes: FGNode[], edges: FGEdge[]): Set<string> {
    const ids = new Set<string>()
    const externalIds: string[] = []
    for (const n of nodes) {
        if (n.internal) ids.add(n.id)
        else externalIds.push(n.id)
    }
    if (externalIds.length <= 20) {
        externalIds.forEach(id => ids.add(id))
    } else {
        const degreeMap = new Map<string, number>()
        for (const e of edges) {
            degreeMap.set(e.source, (degreeMap.get(e.source) || 0) + 1)
            degreeMap.set(e.target, (degreeMap.get(e.target) || 0) + 1)
        }
        externalIds
            .sort((a, b) => (degreeMap.get(b) || 0) - (degreeMap.get(a) || 0))
            .slice(0, 20)
            .forEach(id => ids.add(id))
    }
    return ids
}
