import type { Edge, Node, Viewport } from '@xyflow/react'

import type { CardsFlowEdge, CardsFlowNode, CardsGraphModel, CardsNodeData } from './cardsModel'
import { normalizeSourcePath } from './cardsViewUtils'

type ExportableNode = Pick<Node, 'id' | 'position' | 'width' | 'height' | 'type' | 'data'> & { hidden?: boolean }
type ExportableEdge = Pick<Edge, 'id' | 'source' | 'target' | 'type' | 'data'> & { hidden?: boolean }

export function buildCardsOverviewExport(model: CardsGraphModel, exportedAt = new Date().toISOString()) {
    return {
        exportedAt,
        stats: model.stats,
        layers: model.layers.map((layer) => ({
            id: layer.id,
            nodeId: layer.nodeId,
            packages: layer.packageCount,
            files: layer.fileCount,
            symbols: layer.symbolCount,
        })),
        packages: model.packages.map((pkg) => ({
            id: pkg.id,
            nodeId: pkg.nodeId,
            title: pkg.title,
            files: pkg.files.length,
            symbols: pkg.files.reduce((sum, file) => sum + file.symbolCount, 0),
            islandCount: pkg.islandCount,
            spread: pkg.spread,
        })),
    }
}

export function buildCardsCurrentGraphExport(
    model: CardsGraphModel,
    nodes: CardsFlowNode[],
    edges: CardsFlowEdge[],
    viewport: Viewport,
    exportedAt = new Date().toISOString(),
) {
    const visibleGraph = buildCardsVisibleGraph(nodes, edges)
    return {
        exportedAt,
        stats: model.stats,
        viewport,
        nodes: visibleGraph.nodes.map((node) => ({
            id: node.id,
            type: node.type ?? null,
            position: node.position,
            width: node.width ?? null,
            height: node.height ?? null,
            data: sanitizeNodeData(node.data),
        })),
        edges: visibleGraph.edges.map((edge) => ({
            id: edge.id,
            source: edge.source,
            target: edge.target,
            type: edge.type ?? null,
            data: sanitizeEdgeData(edge.data),
        })),
    }
}

export function buildCardsNodesCsv(model: CardsGraphModel): string {
    const packageIdByFile = new Map(model.files.map((file) => [file.id, file.packageId]))
    const rows: string[][] = [[
        'kind',
        'id',
        'nodeId',
        'label',
        'packageId',
        'fileId',
        'symbolKind',
        'loc',
        'degree',
    ]]
    for (const layer of model.layers) {
        rows.push(['layer', layer.id, layer.nodeId, layer.title, '', '', '', '', ''])
    }
    for (const pkg of model.packages) {
        rows.push(['package', pkg.id, pkg.nodeId, pkg.title, pkg.id, '', '', '', ''])
    }
    for (const file of model.files) {
        rows.push(['file', file.id, file.nodeId, file.name, file.packageId, file.id, '', String(file.loc), ''])
    }
    for (const symbol of model.symbols) {
        rows.push([
            'symbol',
            symbol.id,
            symbol.nodeId,
            symbol.name,
            packageIdByFile.get(symbol.fileId) ?? '',
            symbol.fileId,
            symbol.kind,
            String(symbol.loc),
            String(symbol.degree),
        ])
    }
    return rowsToCsv(rows)
}

export function buildCardsEdgesCsv(model: CardsGraphModel): string {
    const rows: string[][] = [[
        'id',
        'sourceNodeId',
        'targetNodeId',
        'sourceEntity',
        'targetEntity',
        'relType',
        'scope',
        'aggregated',
    ]]
    for (const relation of model.relations) {
        rows.push([
            relation.id,
            relation.sourceNodeId,
            relation.targetNodeId,
            relation.source,
            relation.target,
            relation.relType,
            relation.scope ?? '',
            relation.aggregated ? 'true' : 'false',
        ])
    }
    return rowsToCsv(rows)
}

export function buildCardsCleanSvg(nodes: ExportableNode[], edges: ExportableEdge[]): { svgContent: string; width: number; height: number } | null {
    const visibleGraph = buildCardsVisibleGraph(nodes, edges)
    const visibleNodes = visibleGraph.nodes
    const visibleEdges = visibleGraph.edges
    if (visibleNodes.length === 0) return null

    const bounds = graphBounds(visibleNodes)
    const padding = 56
    const width = Math.ceil(bounds.maxX - bounds.minX + padding * 2)
    const height = Math.ceil(bounds.maxY - bounds.minY + padding * 2)
    const offsetX = -bounds.minX + padding
    const offsetY = -bounds.minY + padding
    const nodeById = new Map(visibleNodes.map((node) => [node.id, node]))

    const edgeSvg = visibleEdges.map((edge) => {
        const source = nodeById.get(edge.source)
        const target = nodeById.get(edge.target)
        if (!source || !target) return ''
        const sourceBox = nodeBox(source)
        const targetBox = nodeBox(target)
        const sx = source.position.x + sourceBox.width / 2 + offsetX
        const sy = source.position.y + sourceBox.height / 2 + offsetY
        const tx = target.position.x + targetBox.width / 2 + offsetX
        const ty = target.position.y + targetBox.height / 2 + offsetY
        const mx = (sx + tx) / 2
        const my = (sy + ty) / 2 - Math.min(120, Math.max(32, Math.abs(tx - sx) * 0.12))
        return `<path d="M ${round(sx)} ${round(sy)} Q ${round(mx)} ${round(my)} ${round(tx)} ${round(ty)}" fill="none" stroke="rgba(212,165,116,0.42)" stroke-width="2" stroke-linecap="round"/>`
    }).join('')

    const nodeSvg = visibleNodes.map((node) => {
        const box = nodeBox(node)
        const x = node.position.x + offsetX
        const y = node.position.y + offsetY
        const data = (node.data ?? {}) as Partial<CardsNodeData>
        const accent = typeof data.accent === 'string' ? data.accent : '#d4a574'
        const label = typeof data.label === 'string' ? data.label : node.id
        const subtitle = typeof data.subtitle === 'string' ? data.subtitle : ''
        return [
            `<rect x="${round(x)}" y="${round(y)}" width="${round(box.width)}" height="${round(box.height)}" rx="8" fill="#141414" stroke="${escapeXml(accent)}" stroke-width="1.5"/>`,
            `<rect x="${round(x)}" y="${round(y)}" width="6" height="${round(box.height)}" rx="3" fill="${escapeXml(accent)}"/>`,
            `<text x="${round(x + 18)}" y="${round(y + 34)}" fill="#f6efe5" font-family="Inter, Arial, sans-serif" font-size="15">${escapeXml(label)}</text>`,
            subtitle ? `<text x="${round(x + 18)}" y="${round(y + 58)}" fill="#9f9387" font-family="Inter, Arial, sans-serif" font-size="11">${escapeXml(subtitle)}</text>` : '',
        ].join('')
    }).join('')

    const svgContent = [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
        '<rect width="100%" height="100%" fill="#0b0a09"/>',
        edgeSvg,
        nodeSvg,
        '</svg>',
    ].join('')

    return { svgContent, width, height }
}

export function buildCardsVisibleGraph<N extends ExportableNode, E extends ExportableEdge>(
    nodes: N[],
    edges: E[],
): { nodes: N[]; edges: E[] } {
    const visibleNodes = nodes.filter((node) => node.hidden !== true)
    const visibleNodeIds = new Set(visibleNodes.map((node) => node.id))
    const visibleEdges = edges.filter((edge) => (
        edge.hidden !== true
        && visibleNodeIds.has(edge.source)
        && visibleNodeIds.has(edge.target)
    ))
    return { nodes: visibleNodes, edges: visibleEdges }
}

export function rowsToCsv(rows: string[][]): string {
    return rows.map((row) => row.map(csvEscape).join(',')).join('\n') + '\n'
}

export function downloadText(filename: string, mimeType: string, text: string) {
    downloadBlob(new Blob([text], { type: mimeType }), filename)
}

export function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function graphBounds(nodes: ExportableNode[]) {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const node of nodes) {
        const box = nodeBox(node)
        minX = Math.min(minX, node.position.x)
        minY = Math.min(minY, node.position.y)
        maxX = Math.max(maxX, node.position.x + box.width)
        maxY = Math.max(maxY, node.position.y + box.height)
    }
    return { minX, minY, maxX, maxY }
}

function nodeBox(node: ExportableNode) {
    return {
        width: node.width ?? 220,
        height: node.height ?? 112,
    }
}

function sanitizeNodeData(data: CardsFlowNode['data']) {
    return {
        kind: data.kind,
        label: data.label,
        subtitle: data.subtitle,
        detail: data.detail,
        accent: data.accent,
        metric: data.metric,
        mutedMetric: data.mutedMetric ?? null,
        eyebrow: data.eyebrow ?? null,
    }
}

function sanitizeEdgeData(data: CardsFlowEdge['data'] | undefined) {
    if (!data) return null
    return {
        kind: data.kind,
        relType: data.relType,
        scope: data.scope ?? null,
        sourceEntity: data.sourceEntity,
        targetEntity: data.targetEntity,
    }
}

function csvEscape(value: string): string {
    const normalized = normalizeSourcePath(value)
    if (/[",\n\r]/.test(normalized)) return `"${normalized.replace(/"/g, '""')}"`
    return normalized
}

function escapeXml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function round(value: number): number {
    return Math.round(value * 100) / 100
}
