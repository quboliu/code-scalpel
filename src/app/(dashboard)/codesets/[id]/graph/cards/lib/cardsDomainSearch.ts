import Fuse, { type IFuseOptions } from 'fuse.js'

import {
    buildCardsDomainDetail,
    buildCardsDomainOverview,
    type CardsDomainFlowNode,
    type CardsDomainGraph,
} from './cardsDomainGraph'
import type { CardsGraphModel } from './cardsModel'
import type { CardsSearchResult, SearchMode } from './cardsViewTypes'
import type { CardsLocale } from './locales'
import { normalizeSourcePath } from './cardsViewUtils'
import {
    CARDS_PERFORMANCE_BUDGETS,
    checkCardsGraphBudget,
    type CardsPerformanceBudgetState,
} from './cardsPerformanceBudget'

export type CardsDomainSearchSource = {
    graph?: CardsDomainGraph | null
    model: CardsGraphModel
    locale: CardsLocale
}

type DomainSearchCandidate = {
    node: CardsDomainFlowNode
    nodeId: string
    revealNodeId: string
    label: string
    type: CardsDomainFlowNode['data']['kind']
    typeLabel: string
    detail: string
    tags: string[]
    summary: string
    directText: string
    semanticText: string
}

type DomainSearchScore = {
    matched: boolean
    relevance: number
}

const DOMAIN_FUSE_OPTIONS: IFuseOptions<DomainSearchCandidate> = {
    keys: [
        { name: 'label', weight: 0.42 },
        { name: 'tags', weight: 0.24 },
        { name: 'summary', weight: 0.22 },
        { name: 'detail', weight: 0.12 },
    ],
    threshold: 0.42,
    includeScore: true,
    ignoreLocation: true,
    useExtendedSearch: true,
}

export function buildCardsDomainSearchHits(
    source: CardsDomainSearchSource,
    query: string,
    mode: SearchMode = 'fuzzy',
    limit = 50,
): Set<string> {
    return new Set(searchDomainGraph(source, query, mode, limit).map((result) => result.candidate.nodeId))
}

export function buildCardsDomainSearchResults(
    source: CardsDomainSearchSource,
    query: string,
    mode: SearchMode = 'fuzzy',
    limit = 5,
): CardsSearchResult[] {
    const listSeparator = source.locale.common.listSeparator
    return searchDomainGraph(source, query, mode, limit)
        .map(({ candidate, score }) => ({
            nodeId: candidate.nodeId,
            revealNodeId: candidate.revealNodeId,
            label: candidate.label,
            type: candidate.typeLabel,
            detail: [candidate.detail, candidate.summary].filter(Boolean).join(listSeparator),
            relevance: score.relevance,
            scope: 'domain' as const,
            source: 'domain' as const,
        }))
}

export function getCardsDomainSearchBudgetState(source: CardsDomainSearchSource): CardsPerformanceBudgetState {
    if (source.graph && source.graph.stats.nodes > 0) {
        return checkCardsGraphBudget({
            nodes: source.graph.stats.nodes,
            edges: source.graph.stats.edges,
        }, CARDS_PERFORMANCE_BUDGETS.search)
    }

    return checkCardsGraphBudget({
        nodes: source.model.layers.length + source.model.packages.length + source.model.files.length,
        edges: source.model.relations.length,
    }, CARDS_PERFORMANCE_BUDGETS.search)
}

function searchDomainGraph(
    source: CardsDomainSearchSource,
    query: string,
    mode: SearchMode,
    limit: number,
): Array<{ candidate: DomainSearchCandidate; score: DomainSearchScore }> {
    const normalizedQuery = normalizeSearchText(query)
    if (!normalizedQuery) return []
    if (!getCardsDomainSearchBudgetState(source).allowed) return []

    const candidates = buildDomainSearchCandidates(source)
    const results = mode === 'fuzzy'
        ? searchFuseCandidates(candidates, normalizedQuery)
        : candidates
            .map((candidate) => ({ candidate, score: semanticScore(candidate, normalizedQuery) }))
            .filter((result) => result.score.matched)

    return results
        .sort((a, b) => (
            b.score.relevance - a.score.relevance
            || domainKindRank(a.candidate.type) - domainKindRank(b.candidate.type)
            || a.candidate.label.localeCompare(b.candidate.label)
            || a.candidate.nodeId.localeCompare(b.candidate.nodeId)
        ))
        .slice(0, limit)
}

function buildDomainSearchCandidates(source: CardsDomainSearchSource): DomainSearchCandidate[] {
    if (source.graph && source.graph.stats.nodes > 0) {
        return source.graph.nodes.map((node) => domainCandidate(node, source.locale, true))
    }

    const seen = new Set<string>()
    const nodes: CardsDomainFlowNode[] = []
    for (const node of buildCardsDomainOverview(source.model, source.locale).nodes) {
        pushUniqueDomainNode(nodes, seen, node)
    }
    for (const layer of source.model.layers) {
        for (const node of buildCardsDomainDetail(layer, source.locale).nodes) {
            pushUniqueDomainNode(nodes, seen, node)
        }
    }
    return nodes.map((node) => domainCandidate(node, source.locale, false))
}

function pushUniqueDomainNode(nodes: CardsDomainFlowNode[], seen: Set<string>, node: CardsDomainFlowNode) {
    if (seen.has(node.id)) return
    seen.add(node.id)
    nodes.push(node)
}

function domainCandidate(node: CardsDomainFlowNode, locale: CardsLocale, native: boolean): DomainSearchCandidate {
    const data = node.data
    const sourceNodeId = stringValue(data.sourceNodeId)
    const revealNodeId = native ? node.id : sourceNodeId || node.id
    const detail = domainDetail(node)
    const typeLabel = domainTypeLabel(data.kind, locale)
    const tags = [
        data.kind,
        typeLabel,
        data.layerId,
        data.packageId,
        data.fileId,
        data.domainId,
        data.flowId,
        data.entryPoint,
    ].filter(isNonEmptyString)
    const summary = [data.summary, data.metric].filter(isNonEmptyString).join(' ')
    const directText = [
        node.id,
        revealNodeId,
        sourceNodeId,
        data.label,
        data.kind,
        data.packageId,
        data.fileId,
        data.domainId,
        data.flowId,
    ].filter(isNonEmptyString).join(' ')
    const semanticText = [
        directText,
        summary,
        detail,
        data.entryPoint,
        tags.join(' '),
    ].filter(isNonEmptyString).join(' ')

    return {
        node,
        nodeId: node.id,
        revealNodeId,
        label: data.label,
        type: data.kind,
        typeLabel,
        detail,
        tags,
        summary,
        directText,
        semanticText,
    }
}

function domainDetail(node: CardsDomainFlowNode): string {
    const data = node.data
    if (data.fileId) return normalizeSourcePath(data.fileId)
    if (data.packageId) return normalizeSourcePath(data.packageId)
    if (data.entryPoint) return String(data.entryPoint)
    if (data.summary) return String(data.summary)
    return String(data.metric ?? '')
}

function searchFuseCandidates(candidates: DomainSearchCandidate[], query: string): Array<{ candidate: DomainSearchCandidate; score: DomainSearchScore }> {
    if (candidates.length === 0) return []
    const fuse = new Fuse(candidates, DOMAIN_FUSE_OPTIONS)
    return fuse.search(fuseExtendedQuery(query)).map((result) => ({
        candidate: result.item,
        score: {
            matched: true,
            relevance: scoreToRelevance(result.score ?? 0.5),
        },
    }))
}

function semanticScore(candidate: DomainSearchCandidate, query: string): DomainSearchScore {
    const direct = directTextScore(candidate, query)
    const tokens = tokenizeSearch(query)
    const queryParts = tokens.length > 0 ? tokens : [query]
    const semanticText = normalizeSearchText(candidate.semanticText)
    const label = normalizeSearchText(candidate.label)
    const detail = normalizeSearchText(candidate.detail)
    const type = normalizeSearchText(candidate.typeLabel)

    let weightedMatches = 0
    for (const token of queryParts) {
        if (label.includes(token)) weightedMatches += 1.15
        else if (detail.includes(token) || type.includes(token)) weightedMatches += 0.9
        else if (semanticText.includes(token)) weightedMatches += 0.62
    }

    const coverage = weightedMatches / queryParts.length
    const matched = direct.matched || coverage >= 0.5
    if (!matched) return { matched: false, relevance: 0 }

    const labelBoost = label.includes(query) ? 14 : queryParts.some((token) => label.includes(token)) ? 8 : 0
    const contextBoost = semanticText.includes(query) ? 8 : 0
    return {
        matched: true,
        relevance: clampRelevance(Math.round(Math.max(direct.relevance, 44 + coverage * 38 + labelBoost + contextBoost))),
    }
}

function directTextScore(candidate: DomainSearchCandidate, query: string): DomainSearchScore {
    const directText = normalizeSearchText(candidate.directText)
    const label = normalizeSearchText(candidate.label)
    const exact = label === query || normalizeSearchText(candidate.nodeId) === query || normalizeSearchText(candidate.revealNodeId) === query
    const starts = label.startsWith(query)
    const contains = directText.includes(query)
    if (!exact && !starts && !contains) return { matched: false, relevance: 0 }
    return {
        matched: true,
        relevance: exact ? 100 : starts ? 94 : 82,
    }
}

function domainTypeLabel(kind: CardsDomainFlowNode['data']['kind'], locale: CardsLocale): string {
    if (kind === 'domain') return locale.common.domain
    if (kind === 'flow') return locale.domainView.flows
    return locale.domainView.steps
}

function domainKindRank(kind: CardsDomainFlowNode['data']['kind']): number {
    if (kind === 'domain') return 0
    if (kind === 'flow') return 1
    return 2
}

function scoreToRelevance(score: number): number {
    return clampRelevance(Math.round((1 - Math.min(Math.max(score, 0), 1)) * 100))
}

function clampRelevance(value: number): number {
    return Math.max(1, Math.min(100, value))
}

function fuseExtendedQuery(query: string): string {
    return query.trim().split(/\s+/).filter(Boolean).join(' | ')
}

function normalizeSearchText(value: unknown): string {
    return String(value ?? '').toLowerCase().replace(/[_./:#-]+/g, ' ').replace(/\s+/g, ' ').trim()
}

function tokenizeSearch(value: string): string[] {
    const tokens = normalizeSearchText(value).split(/\s+/)
    return Array.from(new Set(tokens.filter((token) => token.length > 1)))
}

function stringValue(value: unknown): string {
    return typeof value === 'string' ? value : ''
}

function isNonEmptyString(value: unknown): value is string {
    return typeof value === 'string' && value.trim().length > 0
}
