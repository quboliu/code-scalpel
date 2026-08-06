import type { Edge, Node, Viewport } from '@xyflow/react'

import type { CardsFile, CardsFlowEdge, CardsFlowNode, CardsGraphModel, CardsNodeData, CardsPackage, CardsRelation, CardsSymbol } from './cardsModel'
import type { CardsDomainGraph } from './cardsDomainGraph'
import type { CardsKnowledgeGraph } from './cardsKnowledgeGraph'
import { memoizedCardsKnowledgeLayout } from './cardsKnowledgeForceLayout'
import type { CardsLocale } from './locales'
import { normalizeSourcePath } from './cardsViewUtils'
import type { CardsGraphViewMode } from './cardsViewTypes'
import {
    CARDS_PERFORMANCE_BUDGETS,
    checkCardsGraphBudget,
    checkCardsSvgPixelBudget,
    type CardsPerformanceBudgetState,
} from './cardsPerformanceBudget'

type ExportableNode = Pick<Node, 'id' | 'position' | 'width' | 'height' | 'type' | 'data'> & { hidden?: boolean }
type ExportableEdge = Pick<Edge, 'id' | 'source' | 'target' | 'type' | 'data'> & { hidden?: boolean }
export type CardsGraphExportSource = CardsGraphViewMode
export type CardsGraphExportScope = 'current-visible-graph' | 'full-graph'
export type CardsActiveGraphExportInput = {
    source: CardsGraphExportSource
    model: CardsGraphModel
    structuralNodes: CardsFlowNode[]
    structuralEdges: CardsFlowEdge[]
    viewport: Viewport
    knowledgeGraph?: CardsKnowledgeGraph | null
    domainGraph?: CardsDomainGraph | null
    exportedAt?: string
}
export type CardsActiveGraphSvgInput = {
    source: CardsGraphExportSource
    structuralNodes: CardsFlowNode[]
    structuralEdges: CardsFlowEdge[]
    knowledgeGraph?: CardsKnowledgeGraph | null
    domainGraph?: CardsDomainGraph | null
}
const GUIDE_FILE_LIMIT = 40
const GUIDE_HOTSPOT_LIMIT = 20
const GUIDE_RELATION_LIMIT = 40
const GUIDE_PACKAGES_PER_LAYER_LIMIT = 8
const KNOWLEDGE_EXPORT_NODE_BASE_WIDTH = 188
const KNOWLEDGE_EXPORT_NODE_BASE_HEIGHT = 76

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
        exportSource: 'structural' as const,
        exportScope: 'current-visible-graph' as const,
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

export function buildCardsKnowledgeGraphExport(
    graph: CardsKnowledgeGraph,
    exportedAt = new Date().toISOString(),
) {
    return {
        exportedAt,
        exportSource: 'knowledge' as const,
        exportScope: 'full-graph' as const,
        kind: 'knowledge',
        stats: graph.stats,
        communityIds: graph.communityIds,
        nodes: graph.nodes.map((node) => ({
            id: node.id,
            sourceNodeId: node.sourceNodeId,
            kind: node.kind,
            label: node.label,
            subtitle: node.subtitle,
            detail: node.detail,
            communityId: node.communityId,
            layerId: node.layerId ?? null,
            packageId: node.packageId ?? null,
            fileId: node.fileId ?? null,
            symbolId: node.symbolId ?? null,
            color: node.color,
            degree: node.degree,
            inDegree: node.inDegree,
            outDegree: node.outDegree,
            radius: node.radius,
            meta: node.meta ?? null,
            tags: node.tags ?? [],
        })),
        edges: graph.edges.map((edge) => ({
            id: edge.id,
            source: edge.source,
            target: edge.target,
            type: edge.type,
            relType: edge.relType,
            label: edge.label,
            weight: edge.weight,
            directed: edge.directed,
            aggregated: edge.aggregated ?? false,
            visual: edge.visual,
        })),
        tour: graph.tour.map((step) => ({
            order: step.order,
            title: step.title,
            description: step.description,
            nodeIds: step.nodeIds,
            languageLesson: step.languageLesson ?? null,
        })),
    }
}

export function buildCardsDomainGraphExport(
    graph: CardsDomainGraph,
    exportedAt = new Date().toISOString(),
) {
    return {
        exportedAt,
        exportSource: 'domain' as const,
        exportScope: 'full-graph' as const,
        kind: 'domain',
        stats: graph.stats,
        layers: graph.layers.map((layer) => ({
            id: layer.id,
            name: layer.name,
            description: layer.description,
            nodeIds: layer.nodeIds,
        })),
        nodes: graph.nodes.map((node) => ({
            id: node.id,
            type: node.type ?? null,
            position: node.position,
            width: node.width ?? node.style?.width ?? null,
            height: node.height ?? node.style?.height ?? null,
            data: {
                kind: node.data.kind,
                label: node.data.label,
                summary: node.data.summary,
                metric: node.data.metric,
                accent: node.data.accent,
                sourceNodeId: node.data.sourceNodeId,
                layerId: node.data.layerId ?? null,
                packageId: node.data.packageId ?? null,
                fileId: node.data.fileId ?? null,
                domainId: node.data.domainId ?? null,
                flowId: node.data.flowId ?? null,
                entryPoint: node.data.entryPoint ?? null,
                order: node.data.order ?? null,
            },
        })),
        edges: graph.edges.map((edge) => ({
            id: edge.id,
            source: edge.source,
            target: edge.target,
            type: edge.type ?? null,
            label: edge.label ?? null,
            data: {
                label: edge.data?.label ?? null,
                relType: edge.data?.relType ?? null,
            },
        })),
        tour: graph.tour.map((step) => ({
            order: step.order,
            title: step.title,
            description: step.description,
            nodeIds: step.nodeIds,
            languageLesson: step.languageLesson ?? null,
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

export function buildCardsActiveGraphExport(input: CardsActiveGraphExportInput) {
    const exportedAt = input.exportedAt ?? new Date().toISOString()

    if (input.source === 'knowledge') {
        if (!input.knowledgeGraph || input.knowledgeGraph.stats.nodes === 0) return null
        return {
            source: 'knowledge' as const,
            scope: 'full-graph' as const,
            filename: cardsGraphExportFilename('knowledge', 'json'),
            payload: buildCardsKnowledgeGraphExport(input.knowledgeGraph, exportedAt),
        }
    }

    if (input.source === 'domain') {
        if (!input.domainGraph || input.domainGraph.stats.nodes === 0) return null
        return {
            source: 'domain' as const,
            scope: 'full-graph' as const,
            filename: cardsGraphExportFilename('domain', 'json'),
            payload: buildCardsDomainGraphExport(input.domainGraph, exportedAt),
        }
    }

    if (buildCardsVisibleGraph(input.structuralNodes, input.structuralEdges).nodes.length === 0) return null
    return {
        source: 'structural' as const,
        scope: 'current-visible-graph' as const,
        filename: cardsGraphExportFilename('structural', 'json'),
        payload: buildCardsCurrentGraphExport(
            input.model,
            input.structuralNodes,
            input.structuralEdges,
            input.viewport,
            exportedAt,
        ),
    }
}

export function buildCardsActiveGraphSvg(input: CardsActiveGraphSvgInput) {
    const graph = activeGraphSvgGraph(input)
    if (!graph) return null
    const result = buildCardsCleanSvg(graph.nodes, graph.edges)
    if (!result) return null
    return {
        source: graph.source,
        scope: graph.scope,
        filename: cardsGraphExportFilename(graph.source, 'svg'),
        ...result,
    }
}

export function getCardsActiveGraphSvgBudgetState(input: CardsActiveGraphSvgInput): CardsPerformanceBudgetState {
    if (input.source === 'knowledge') {
        return checkCardsGraphBudget({
            nodes: input.knowledgeGraph?.stats.nodes ?? 0,
            edges: input.knowledgeGraph?.stats.edges ?? 0,
        }, CARDS_PERFORMANCE_BUDGETS.svgExport)
    }

    if (input.source === 'domain') {
        return checkCardsGraphBudget({
            nodes: input.domainGraph?.stats.nodes ?? 0,
            edges: input.domainGraph?.stats.edges ?? 0,
        }, CARDS_PERFORMANCE_BUDGETS.svgExport)
    }

    const visibleGraph = buildCardsVisibleGraph(input.structuralNodes, input.structuralEdges)
    return checkCardsGraphBudget({
        nodes: visibleGraph.nodes.length,
        edges: visibleGraph.edges.length,
    }, CARDS_PERFORMANCE_BUDGETS.svgExport)
}

export function buildCardsOnboardingGuideMarkdown(
    model: CardsGraphModel,
    locale: CardsLocale,
    generatedAt = new Date().toISOString(),
    source: CardsGraphExportSource = 'structural',
): string {
    const labels = locale.onboardingGuide
    const lines: string[] = []
    const filesById = new Map(model.files.map((file) => [file.id, file]))
    const packagesById = new Map(model.packages.map((pkg) => [pkg.id, pkg]))
    const symbolsById = new Map(model.symbols.map((symbol) => [symbol.id, symbol]))

    lines.push(`# ${labels.title}`)
    lines.push('')
    lines.push(`> ${labels.intro}`)
    lines.push('')
    lines.push(`| ${labels.metric} | ${labels.value} |`)
    lines.push('|---|---|')
    lines.push(`| ${labels.generatedAt} | ${escapeTable(generatedAt)} |`)
    lines.push(`| Active source | ${source} |`)
    lines.push(`| ${locale.common.packages} | ${model.stats.packages} |`)
    lines.push(`| ${locale.common.files} | ${model.stats.files} |`)
    lines.push(`| ${locale.common.symbols} | ${model.stats.symbols} |`)
    lines.push(`| ${locale.common.edges} | ${model.stats.relations} |`)
    lines.push(`| ${locale.common.hiddenSymbols} | ${model.stats.hiddenSymbols} |`)
    lines.push('')

    lines.push(`## ${labels.architecture}`)
    lines.push('')
    if (model.layers.length === 0) {
        lines.push(labels.noLayers)
        lines.push('')
    } else {
        for (let index = 0; index < model.layers.length; index += 1) {
            const layer = model.layers[index]
            lines.push(`### ${index + 1}. ${escapeMarkdown(layer.title)}`)
            lines.push('')
            lines.push(`- ${locale.common.packages}: ${layer.packageCount}`)
            lines.push(`- ${locale.common.files}: ${layer.fileCount}`)
            lines.push(`- ${locale.common.symbols}: ${layer.symbolCount}`)
            const packageNames = layer.packages
                .slice(0, GUIDE_PACKAGES_PER_LAYER_LIMIT)
                .map((pkg) => pkg.title)
                .join(locale.common.listSeparator)
            if (packageNames) lines.push(`- ${labels.keyPackages}: ${escapeMarkdown(packageNames)}`)
            appendOmitted(lines, layer.packages.length, GUIDE_PACKAGES_PER_LAYER_LIMIT, labels.omitted)
            lines.push('')
        }
    }

    lines.push(`## ${labels.guidedTour}`)
    lines.push('')
    if (model.layers.length === 0) {
        lines.push(labels.noTour)
        lines.push('')
    } else {
        for (let index = 0; index < model.layers.length; index += 1) {
            const layer = model.layers[index]
            const leadPackages = layer.packages.slice(0, 3).map((pkg) => pkg.title).join(locale.common.listSeparator)
            lines.push(`### ${labels.step} ${index + 1}: ${escapeMarkdown(layer.title)}`)
            lines.push('')
            lines.push(`- ${labels.readFirst}: ${escapeMarkdown(leadPackages || layer.title)}`)
            lines.push(`- ${labels.why}: ${labels.layerReason
                .replace('{packages}', String(layer.packageCount))
                .replace('{files}', String(layer.fileCount))
                .replace('{symbols}', String(layer.symbolCount))}`)
            lines.push('')
        }
    }

    const fileRows = [...model.files]
        .sort((a, b) => b.loc - a.loc || b.symbolCount - a.symbolCount || a.id.localeCompare(b.id))
        .slice(0, GUIDE_FILE_LIMIT)
    lines.push(`## ${labels.fileMap}`)
    lines.push('')
    if (fileRows.length === 0) {
        lines.push(labels.noFiles)
        lines.push('')
    } else {
        lines.push(`| ${labels.file} | ${locale.common.packages} | ${locale.common.symbols} | LOC |`)
        lines.push('|---|---|---:|---:|')
        for (const file of fileRows) {
            const pkg = packagesById.get(file.packageId)
            lines.push(`| \`${escapeTable(normalizeSourcePath(file.id))}\` | ${escapeTable(pkg?.title ?? file.packageId)} | ${file.symbolCount} | ${file.loc} |`)
        }
        appendOmitted(lines, model.files.length, GUIDE_FILE_LIMIT, labels.omitted)
        lines.push('')
    }

    lines.push(`## ${labels.complexityHotspots}`)
    lines.push('')
    const allHotspots = buildGuideHotspots(model, filesById, packagesById, labels)
    const hotspots = allHotspots.slice(0, GUIDE_HOTSPOT_LIMIT)
    if (hotspots.length === 0) {
        lines.push(labels.noHotspots)
        lines.push('')
    } else {
        for (const hotspot of hotspots) {
            lines.push(`- **${escapeMarkdown(hotspot.name)}** (${escapeMarkdown(hotspot.kind)}): ${hotspot.detail}`)
        }
        appendOmitted(lines, allHotspots.length, GUIDE_HOTSPOT_LIMIT, labels.omitted)
        lines.push('')
    }

    lines.push(`## ${labels.relationshipSummary}`)
    lines.push('')
    const relationRows = [...model.relations]
        .sort(compareGuideRelations)
        .slice(0, GUIDE_RELATION_LIMIT)
    if (relationRows.length === 0) {
        lines.push(labels.noRelations)
        lines.push('')
    } else {
        for (const relation of relationRows) {
            lines.push(formatGuideRelation(relation, symbolsById, filesById, labels))
        }
        appendOmitted(lines, model.relations.length, GUIDE_RELATION_LIMIT, labels.omitted)
        lines.push('')
    }

    lines.push('---')
    lines.push('')
    lines.push(`*${labels.footer}*`)
    lines.push('')
    return lines.join('\n')
}

function activeGraphSvgGraph(input: CardsActiveGraphSvgInput): { source: CardsGraphExportSource; scope: CardsGraphExportScope; nodes: ExportableNode[]; edges: ExportableEdge[] } | null {
    if (!getCardsActiveGraphSvgBudgetState(input).allowed) return null

    if (input.source === 'knowledge') {
        if (!input.knowledgeGraph || input.knowledgeGraph.stats.nodes === 0) return null
        return {
            source: 'knowledge',
            scope: 'full-graph',
            nodes: knowledgeExportNodes(input.knowledgeGraph),
            edges: input.knowledgeGraph.edges.map((edge) => ({
                id: edge.id,
                source: edge.source,
                target: edge.target,
                type: 'knowledge-edge',
                data: {
                    kind: 'relation',
                    relType: edge.relType,
                    sourceEntity: edge.source,
                    targetEntity: edge.target,
                },
            })),
        }
    }

    if (input.source === 'domain') {
        if (!input.domainGraph || input.domainGraph.stats.nodes === 0) return null
        return {
            source: 'domain',
            scope: 'full-graph',
            nodes: input.domainGraph.nodes,
            edges: input.domainGraph.edges,
        }
    }

    return {
        source: 'structural',
        scope: 'current-visible-graph',
        nodes: input.structuralNodes,
        edges: input.structuralEdges,
    }
}

function knowledgeExportNodes(graph: CardsKnowledgeGraph): ExportableNode[] {
    return memoizedCardsKnowledgeLayout(graph).nodes.map((node) => {
        const dimensions = knowledgeExportNodeDimensions(node.degree)
        return {
            id: node.id,
            type: 'knowledge-card',
            position: {
                x: node.x - dimensions.width / 2,
                y: node.y - dimensions.height / 2,
            },
            width: dimensions.width,
            height: dimensions.height,
            data: {
                kind: node.kind,
                label: node.label,
                subtitle: node.subtitle || node.detail,
                detail: node.detail,
                accent: node.color,
                metric: `${node.degree} links`,
            },
        }
    })
}

function knowledgeExportNodeDimensions(degree: number): { width: number; height: number } {
    const scale = Math.min(1.35, Math.max(0.92, 0.92 + degree * 0.025))
    return {
        width: Math.round(KNOWLEDGE_EXPORT_NODE_BASE_WIDTH * scale),
        height: Math.round(KNOWLEDGE_EXPORT_NODE_BASE_HEIGHT * scale),
    }
}

function cardsGraphExportFilename(source: CardsGraphExportSource, extension: 'json' | 'svg' | 'png'): string {
    if (source === 'structural') return `code-scalpel-cards-graph.${extension}`
    return `code-scalpel-cards-${source}-graph.${extension}`
}

export function buildCardsCleanSvg(nodes: ExportableNode[], edges: ExportableEdge[]): { svgContent: string; width: number; height: number } | null {
    const visibleGraph = buildCardsVisibleGraph(nodes, edges)
    const visibleNodes = visibleGraph.nodes
    const visibleEdges = visibleGraph.edges
    if (visibleNodes.length === 0) return null
    const budget = checkCardsGraphBudget({
        nodes: visibleNodes.length,
        edges: visibleEdges.length,
    }, CARDS_PERFORMANCE_BUDGETS.svgExport)
    if (!budget.allowed) return null

    const bounds = graphBounds(visibleNodes)
    const padding = 56
    const width = Math.ceil(bounds.maxX - bounds.minX + padding * 2)
    const height = Math.ceil(bounds.maxY - bounds.minY + padding * 2)
    if (!checkCardsSvgPixelBudget(width, height).allowed) return null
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

function buildGuideHotspots(
    model: CardsGraphModel,
    filesById: Map<string, CardsFile>,
    packagesById: Map<string, CardsPackage>,
    labels: CardsLocale['onboardingGuide'],
): Array<{ name: string; kind: string; score: number; detail: string }> {
    const symbolHotspots = model.symbols
        .filter((symbol) => symbol.degree > 0 || symbol.loc > 0)
        .map((symbol) => {
            const file = filesById.get(symbol.fileId)
            const pkg = file ? packagesById.get(file.packageId) : undefined
            return {
                name: symbol.name,
                kind: symbol.kind,
                score: symbol.degree * 1000 + symbol.loc,
                detail: [
                    `${symbol.degree} ${labels.links}`,
                    `${symbol.loc} LOC`,
                    file ? `\`${normalizeSourcePath(file.id)}\`` : '',
                    pkg ? pkg.title : '',
                ].filter(Boolean).join(' · '),
            }
        })
    const fileHotspots = model.files
        .filter((file) => file.loc > 0 || file.symbolCount > 0)
        .map((file) => {
            const pkg = packagesById.get(file.packageId)
            return {
                name: normalizeSourcePath(file.id),
                kind: labels.file,
                score: file.loc * 10 + file.symbolCount,
                detail: [
                    `${file.loc} LOC`,
                    `${file.symbolCount} ${labels.symbolCount}`,
                    pkg ? pkg.title : '',
                ].filter(Boolean).join(' · '),
            }
        })
    return [...symbolHotspots, ...fileHotspots].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
}

function compareGuideRelations(a: CardsRelation, b: CardsRelation): number {
    if (a.aggregated !== b.aggregated) return a.aggregated ? 1 : -1
    return a.relType.localeCompare(b.relType) || a.source.localeCompare(b.source) || a.target.localeCompare(b.target)
}

function formatGuideRelation(
    relation: CardsRelation,
    symbolsById: Map<string, CardsSymbol>,
    filesById: Map<string, CardsFile>,
    labels: CardsLocale['onboardingGuide'],
): string {
    const source = guideEntityLabel(relation.source, symbolsById, filesById)
    const target = guideEntityLabel(relation.target, symbolsById, filesById)
    const parts = [
        `- ${escapeMarkdown(source)} --[${escapeMarkdown(relation.relType)}]--> ${escapeMarkdown(target)}`,
    ]
    if (relation.scope) parts.push(` (${escapeMarkdown(relation.scope)})`)
    if (relation.aggregated) parts.push(` - ${labels.aggregated}`)
    return parts.join('')
}

function guideEntityLabel(
    entityId: string,
    symbolsById: Map<string, CardsSymbol>,
    filesById: Map<string, CardsFile>,
): string {
    const symbol = symbolsById.get(entityId)
    if (symbol) {
        const file = filesById.get(symbol.fileId)
        return file ? `${symbol.name} (${normalizeSourcePath(file.id)})` : symbol.name
    }
    const file = filesById.get(entityId)
    if (file) return normalizeSourcePath(file.id)
    return entityId
}

function appendOmitted(lines: string[], total: number, limit: number, template: string) {
    if (total > limit) lines.push(template.replace('{count}', String(total - limit)))
}

function escapeMarkdown(value: string): string {
    return value.replace(/([\\`*_{}[\]()#+.!|-])/g, '\\$1')
}

function escapeTable(value: string): string {
    return escapeMarkdown(value).replace(/\|/g, '\\|').replace(/\n/g, ' ')
}

function escapeXml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function round(value: number): number {
    return Math.round(value * 100) / 100
}
