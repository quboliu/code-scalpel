import type { ExplorerEdge, ExplorerNode } from './explorerStore'

export interface ExplorerSnapshot {
    id: string
    name: string
    savedAt: string
    projectId: string
    nodes: Record<string, ExplorerNode>
    edges: Record<string, ExplorerEdge>
}

const KEY = 'cs-explorer-snapshots'
const MAX_SNAPSHOTS = 50

function readAll(): ExplorerSnapshot[] {
    try {
        return JSON.parse(localStorage.getItem(KEY) || '[]') as ExplorerSnapshot[]
    } catch {
        return []
    }
}

function writeAll(snapshots: ExplorerSnapshot[]) {
    localStorage.setItem(KEY, JSON.stringify(snapshots.slice(0, MAX_SNAPSHOTS)))
}

export function listSnapshots(projectId: string): ExplorerSnapshot[] {
    return readAll().filter((snapshot) => snapshot.projectId === projectId)
}

export function saveSnapshot(projectId: string, name: string, nodes: Record<string, ExplorerNode>, edges: Record<string, ExplorerEdge>): ExplorerSnapshot {
    const snapshot: ExplorerSnapshot = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        // 默认名保持 locale 中性（ISO 时间戳）；用户可见的默认名由调用方按 locale 提供。
        name: name || `Snapshot ${new Date().toISOString()}`,
        savedAt: new Date().toISOString(),
        projectId,
        nodes,
        edges,
    }
    writeAll([snapshot, ...readAll()])
    return snapshot
}

export function deleteSnapshot(id: string) {
    writeAll(readAll().filter((snapshot) => snapshot.id !== id))
}

export function exportSnapshotJSON(snapshot: ExplorerSnapshot) {
    downloadText(`${snapshot.name.replace(/[^\w一-龥-]+/g, '_')}.json`, JSON.stringify(snapshot, null, 2), 'application/json')
}

export function parseSnapshotJSON(text: string): ExplorerSnapshot | null {
    try {
        const parsed = JSON.parse(text) as ExplorerSnapshot
        if (!parsed || typeof parsed !== 'object' || !parsed.nodes || !parsed.edges) return null
        return parsed
    } catch {
        return null
    }
}

export function exportCanvasCSV(nodes: Record<string, ExplorerNode>, edges: Record<string, ExplorerEdge>) {
    const nodeLines = ['id,type,name,qualified_name']
    for (const node of Object.values(nodes)) {
        const qualifiedName = typeof node.raw?.properties?.qualified_name === 'string' ? node.raw.properties.qualified_name : ''
        nodeLines.push([node.id, node.type, node.label, qualifiedName].map(csvCell).join(','))
    }
    const edgeLines = ['source,target,type']
    for (const edge of Object.values(edges)) {
        edgeLines.push([edge.source, edge.target, edge.type].map(csvCell).join(','))
    }
    downloadText('explorer-nodes.csv', nodeLines.join('\n'), 'text/csv')
    downloadText('explorer-edges.csv', edgeLines.join('\n'), 'text/csv')
}

function csvCell(value: string): string {
    return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

export function downloadText(filename: string, text: string, mime: string) {
    const blob = new Blob([text], { type: mime })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.click()
    URL.revokeObjectURL(url)
}

export function downloadDataURL(filename: string, dataURL: string) {
    const anchor = document.createElement('a')
    anchor.href = dataURL
    anchor.download = filename
    anchor.click()
}
