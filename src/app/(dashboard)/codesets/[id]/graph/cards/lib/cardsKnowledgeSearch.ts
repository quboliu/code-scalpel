import Fuse, { type IFuseOptions } from 'fuse.js'

import type { CardsKnowledgeGraph, CardsKnowledgeNode } from './cardsKnowledgeGraph'
import type { CardsLocale } from './locales'
import type { CardsSearchResult, SearchMode } from './cardsViewTypes'
import { cleanCardsKnowledgeDisplayPath, cleanCardsKnowledgeDisplayText } from './cardsKnowledgeDisplay'
import {
    CARDS_PERFORMANCE_BUDGETS,
    checkCardsGraphBudget,
    type CardsPerformanceBudgetState,
} from './cardsPerformanceBudget'

type KnowledgeSearchCandidate = {
    node: CardsKnowledgeNode
    nodeId: string
    label: string
    type: string
    detail: string
    tags: string[]
    summary: string
    languageNotes: string
    directText: string
    semanticText: string
}

type KnowledgeSearchScore = {
    matched: boolean
    relevance: number
}

const KNOWLEDGE_FUSE_OPTIONS: IFuseOptions<KnowledgeSearchCandidate> = {
    keys: [
        { name: 'label', weight: 0.4 },
        { name: 'tags', weight: 0.22 },
        { name: 'summary', weight: 0.2 },
        { name: 'languageNotes', weight: 0.1 },
        { name: 'detail', weight: 0.08 },
    ],
    threshold: 0.42,
    includeScore: true,
    ignoreLocation: true,
    useExtendedSearch: true,
}

export function buildCardsKnowledgeSearchHits(
    graph: CardsKnowledgeGraph,
    query: string,
    mode: SearchMode = 'fuzzy',
    limit = 50,
): Set<string> {
    return new Set(searchKnowledgeGraph(graph, query, mode, limit).map((result) => result.candidate.nodeId))
}

export function buildCardsKnowledgeSearchResults(
    graph: CardsKnowledgeGraph,
    query: string,
    locale: CardsLocale,
    mode: SearchMode = 'fuzzy',
    limit = 5,
): CardsSearchResult[] {
    const listSeparator = locale.common.listSeparator
    return searchKnowledgeGraph(graph, query, mode, limit)
        .map(({ candidate, score }) => ({
            nodeId: candidate.nodeId,
            label: candidate.label,
            type: knowledgeResultType(candidate.node, locale),
            detail: [candidate.detail, candidate.summary].map(cleanCardsKnowledgeDisplayText).filter(Boolean).join(listSeparator),
            relevance: score.relevance,
            revealNodeId: candidate.nodeId,
            scope: 'knowledge' as const,
            source: 'knowledge' as const,
        }))
}

export function getCardsKnowledgeSearchBudgetState(graph: CardsKnowledgeGraph): CardsPerformanceBudgetState {
    return checkCardsGraphBudget({
        nodes: graph.stats.nodes,
        edges: graph.stats.edges,
    }, CARDS_PERFORMANCE_BUDGETS.search)
}

function searchKnowledgeGraph(
    graph: CardsKnowledgeGraph,
    query: string,
    mode: SearchMode,
    limit: number,
): Array<{ candidate: KnowledgeSearchCandidate; score: KnowledgeSearchScore }> {
    const normalizedQuery = normalizeSearchText(query)
    if (!normalizedQuery) return []
    if (!getCardsKnowledgeSearchBudgetState(graph).allowed) return []

    const candidates = graph.nodes.map(knowledgeCandidate)
    const results = mode === 'fuzzy'
        ? searchFuseCandidates(candidates, normalizedQuery)
        : candidates
            .map((candidate) => ({ candidate, score: semanticScore(candidate, normalizedQuery) }))
            .filter((result) => result.score.matched)

    return results
        .sort((a, b) => (
            b.score.relevance - a.score.relevance
            || knowledgeKindRank(a.candidate.node.kind) - knowledgeKindRank(b.candidate.node.kind)
            || a.candidate.label.localeCompare(b.candidate.label)
            || a.candidate.nodeId.localeCompare(b.candidate.nodeId)
        ))
        .slice(0, limit)
}

function knowledgeCandidate(node: CardsKnowledgeNode): KnowledgeSearchCandidate {
    const metaParts = knowledgeMetaParts(node)
    const tags = [
        node.kind,
        node.subtitle,
        node.packageId,
        node.fileId,
        node.symbolId,
        node.layerId,
        ...(node.tags ?? []),
        ...metaParts.tags,
    ].filter(Boolean) as string[]
    const summary = [node.subtitle, node.detail, ...metaParts.summary].filter(Boolean).join(' ')
    const directText = [
        node.id,
        node.sourceNodeId,
        node.label,
        node.kind,
        node.packageId,
        node.fileId,
        node.symbolId,
    ].filter(Boolean).join(' ')
    const semanticText = [
        directText,
        summary,
        tags.join(' '),
        ...metaParts.semantic,
    ].filter(Boolean).join(' ')

    return {
        node,
        nodeId: node.id,
        label: node.label,
        type: node.kind,
        detail: cleanCardsKnowledgeDisplayText(node.detail || node.subtitle),
        tags,
        summary: cleanCardsKnowledgeDisplayText(summary),
        languageNotes: metaParts.semantic.join(' '),
        directText,
        semanticText,
    }
}

function knowledgeMetaParts(node: CardsKnowledgeNode): { tags: string[]; summary: string[]; semantic: string[] } {
    const meta = node.meta ?? {}
    const tags = [
        meta.category,
        meta.assetKind,
        meta.sourceKind,
        meta.locale,
        meta.revisionId,
    ].filter(isNonEmptyString)
    const summary = [
        cleanCardsKnowledgeDisplayPath(meta.path),
        cleanCardsKnowledgeDisplayText(meta.excerpt),
    ].filter(isNonEmptyString)
    const semantic = [
        meta.path,
        meta.excerpt,
        meta.content,
        meta.category,
        meta.assetKind,
        meta.sourceKind,
    ].filter(isNonEmptyString)
    return { tags, summary, semantic }
}

function searchFuseCandidates(candidates: KnowledgeSearchCandidate[], query: string): Array<{ candidate: KnowledgeSearchCandidate; score: KnowledgeSearchScore }> {
    const fuse = new Fuse(candidates, KNOWLEDGE_FUSE_OPTIONS)
    return fuse.search(fuseExtendedQuery(query)).map((result) => ({
        candidate: result.item,
        score: {
            matched: true,
            relevance: scoreToRelevance(result.score ?? 0.5),
        },
    }))
}

function semanticScore(candidate: KnowledgeSearchCandidate, query: string): KnowledgeSearchScore {
    const direct = directTextScore(candidate, query)
    const tokens = tokenizeSearch(query)
    const queryParts = tokens.length > 0 ? tokens : [query]
    const semanticText = normalizeSearchText(candidate.semanticText)
    const label = normalizeSearchText(candidate.label)
    const detail = normalizeSearchText(candidate.detail)
    const type = normalizeSearchText(candidate.type)

    let weightedMatches = 0
    for (const token of queryParts) {
        if (label.includes(token)) {
            weightedMatches += 1.2
        } else if (detail.includes(token) || type.includes(token)) {
            weightedMatches += 0.9
        } else if (semanticText.includes(token)) {
            weightedMatches += 0.65
        }
    }

    const coverage = weightedMatches / queryParts.length
    const matched = direct.matched || coverage >= 0.55
    if (!matched) return { matched: false, relevance: 0 }

    const labelBoost = label.includes(query) ? 14 : queryParts.some((token) => label.includes(token)) ? 8 : 0
    const contextBoost = semanticText.includes(query) ? 8 : 0
    return {
        matched: true,
        relevance: clampRelevance(Math.round(Math.max(direct.relevance, 45 + coverage * 36 + labelBoost + contextBoost))),
    }
}

function directTextScore(candidate: KnowledgeSearchCandidate, query: string): KnowledgeSearchScore {
    const directText = normalizeSearchText(candidate.directText)
    const label = normalizeSearchText(candidate.label)
    const exact = label === query || normalizeSearchText(candidate.nodeId) === query
    const starts = label.startsWith(query)
    const contains = directText.includes(query)
    if (!exact && !starts && !contains) return { matched: false, relevance: 0 }
    return {
        matched: true,
        relevance: exact ? 100 : starts ? 94 : 82,
    }
}

function knowledgeResultType(node: CardsKnowledgeNode, locale: CardsLocale): string {
    if (node.kind === 'package') return locale.nodeKinds.package
    if (node.kind === 'file') return locale.nodeKinds.file
    if (node.kind === 'symbol') return locale.nodeKinds.symbol
    if (node.kind === 'layer') return locale.nodeKinds.layer
    return node.kind
}

function knowledgeKindRank(kind: CardsKnowledgeNode['kind']): number {
    switch (kind) {
        case 'article':
            return 0
        case 'entity':
            return 1
        case 'file':
            return 2
        case 'symbol':
            return 3
        case 'package':
            return 4
        case 'topic':
            return 5
        case 'claim':
            return 6
        case 'source':
            return 7
        case 'layer':
        default:
            return 8
    }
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
    return String(value ?? '').toLowerCase().replace(/[_./:-]+/g, ' ').replace(/\s+/g, ' ').trim()
}

function tokenizeSearch(value: string): string[] {
    const tokens = normalizeSearchText(value).split(/\s+/)
    return Array.from(new Set(tokens.filter((token) => token.length > 1)))
}

function isNonEmptyString(value: unknown): value is string {
    return typeof value === 'string' && value.trim().length > 0
}
