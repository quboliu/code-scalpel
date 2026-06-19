import type { CardsGraphModel, CardsLayer, CardsPackage } from './cardsModel'
import type { CardsDomainFlowNode, CardsDomainGraph } from './cardsDomainGraph'
import type { CardsKnowledgeGraph, CardsKnowledgeNode } from './cardsKnowledgeGraph'
import type { CardsLocale } from './locales'

export type CardsTourReference = {
    nodeId: string
    title: string
    subtitle: string
    kind: 'layer' | 'package' | 'knowledge' | 'domain'
}

export type CardsTourStep = {
    order: number
    title: string
    description: string
    languageLesson: string
    nodeIds: string[]
    references: CardsTourReference[]
    packageCount: number
    fileCount: number
    symbolCount: number
    metricLabel?: string
}

export function buildCardsTourSteps(model: CardsGraphModel, locale: CardsLocale): CardsTourStep[] {
    return model.layers.map((layer, index) => {
        const topPackages = topLayerPackages(layer, 3)
        return {
            order: index,
            title: layer.title,
            description: [
                layer.title,
                locale.learnPanel.layerDescriptionPrefix,
                `${layer.packageCount} ${locale.common.packages}${locale.common.listSeparator}`,
                `${layer.fileCount} ${locale.common.files}${locale.common.listSeparator}`,
                `${layer.symbolCount} ${locale.common.symbols}${locale.common.sentenceEnd}`,
                locale.learnPanel.layerDescriptionSuffix,
            ].join(' '),
            languageLesson: topPackages.length > 0
                ? `${locale.learnPanel.layerLessonPrefix} ${topPackages.map((pkg) => pkg.title).join(locale.common.listSeparator)}${locale.common.sentenceEnd}`
                : locale.learnPanel.layerLessonFallback,
            nodeIds: [layer.nodeId],
            references: [
                {
                    nodeId: layer.nodeId,
                    title: layer.title,
                    subtitle: `${layer.packageCount} ${locale.common.packages}`,
                    kind: 'layer',
                },
                ...topPackages.map((pkg) => ({
                    nodeId: pkg.nodeId,
                    title: pkg.title,
                    subtitle: `${pkg.fileCount} ${locale.common.files}`,
                    kind: 'package' as const,
                })),
            ],
            packageCount: layer.packageCount,
            fileCount: layer.fileCount,
            symbolCount: layer.symbolCount,
        }
    })
}

export function buildCardsKnowledgeTourSteps(graph: CardsKnowledgeGraph, locale: CardsLocale): CardsTourStep[] {
    const out: CardsTourStep[] = []
    graph.tour.forEach((step, index) => {
        const nodes = step.nodeIds
            .map((nodeId) => graph.nodeById.get(nodeId) ?? null)
            .filter((node): node is CardsKnowledgeNode => Boolean(node))
        if (nodes.length === 0) return
        const counts = knowledgeTourCounts(nodes)
        out.push({
            order: index,
            title: step.title,
            description: step.description,
            languageLesson: step.languageLesson || locale.learnPanel.layerLessonFallback,
            nodeIds: nodes.map((node) => node.id),
            references: nodes.slice(0, 8).map((node) => ({
                nodeId: node.id,
                title: node.label,
                subtitle: `${node.kind} · ${Math.round(node.degree)} ${locale.common.links}`,
                kind: 'knowledge' as const,
            })),
            packageCount: counts.topic,
            fileCount: counts.article + counts.source,
            symbolCount: counts.entity + counts.claim,
            metricLabel: `${nodes.length} ${locale.common.nodes}`,
        })
    })
    return out
}

export function buildCardsDomainTourSteps(graph: CardsDomainGraph, locale: CardsLocale): CardsTourStep[] {
    const out: CardsTourStep[] = []
    graph.tour.forEach((step, index) => {
        const nodes = step.nodeIds
            .map((nodeId) => graph.nodeById.get(nodeId) ?? null)
            .filter((node): node is CardsDomainFlowNode => Boolean(node))
        if (nodes.length === 0) return
        const counts = domainTourCounts(nodes)
        out.push({
            order: index,
            title: step.title,
            description: step.description,
            languageLesson: step.languageLesson || locale.learnPanel.layerLessonFallback,
            nodeIds: nodes.map((node) => node.id),
            references: nodes.slice(0, 8).map((node) => ({
                nodeId: node.id,
                title: node.data.label,
                subtitle: `${node.data.kind} · ${node.data.metric}`,
                kind: 'domain' as const,
            })),
            packageCount: counts.domain,
            fileCount: counts.flow,
            symbolCount: counts.step,
            metricLabel: `${nodes.length} ${locale.common.nodes}`,
        })
    })
    return out
}

function topLayerPackages(layer: CardsLayer, limit: number): CardsPackage[] {
    return [...layer.packages]
        .sort((a, b) => packageScore(b) - packageScore(a) || a.title.localeCompare(b.title))
        .slice(0, limit)
}

function packageScore(pkg: CardsPackage): number {
    const symbolCount = pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)
    return symbolCount + pkg.fileCount * 5 + pkg.islandCount * 2
}

function domainTourCounts(nodes: CardsDomainFlowNode[]): { domain: number; flow: number; step: number } {
    const counts = {
        domain: 0,
        flow: 0,
        step: 0,
    }
    for (const node of nodes) {
        if (node.data.kind === 'domain') counts.domain += 1
        else if (node.data.kind === 'flow') counts.flow += 1
        else if (node.data.kind === 'step') counts.step += 1
    }
    return counts
}

function knowledgeTourCounts(nodes: CardsKnowledgeNode[]): { article: number; entity: number; topic: number; claim: number; source: number } {
    const counts = {
        article: 0,
        entity: 0,
        topic: 0,
        claim: 0,
        source: 0,
    }
    for (const node of nodes) {
        if (node.kind === 'article') counts.article += 1
        else if (node.kind === 'entity') counts.entity += 1
        else if (node.kind === 'topic') counts.topic += 1
        else if (node.kind === 'claim') counts.claim += 1
        else if (node.kind === 'source') counts.source += 1
    }
    return counts
}
