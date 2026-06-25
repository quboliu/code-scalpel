import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { CardsWarningBanner } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsWarningBanner'
import { adaptCardsUaCodeGraph } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaCodeAdapter'
import type { CardsFlowEdge, CardsGraphIssue } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import {
    parseCardsUaDependencyEdges,
    parseCardsUaDiagnostics,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphGuards'
import type {
    CardsUaCodeGraph,
    CardsUaCodeMeta,
    CardsUaCodeNodeType,
    CardsUaGraphNode,
    CardsUaProjectMeta,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('UA cards native CodeGraph projection (S-2)', () => {
    it('parses additive dependencyEdges and diagnostics without breaking the legacy contract', () => {
        const graph = projectionGraphFixture()

        const dependencies = parseCardsUaDependencyEdges(graph)
        expect(dependencies.map((dep) => [dep.source, dep.target, dep.relType, dep.count])).toEqual([
            ['pkg/agent', 'pkg/tool', 'imports', 3],
            ['pkg/agent', 'web/app', 'imports', 2],
        ])

        const diagnostics = parseCardsUaDiagnostics(graph)
        expect(diagnostics?.truncated).toBe(true)
        expect(diagnostics?.budget?.maxSymbolsTotal).toBe(10000)
        expect(diagnostics?.totals?.roles?.symbol).toEqual({ available: 50, returned: 12 })

        // Malformed new fields never reject the otherwise-valid graph; bad items drop.
        const malformed = { ...graph, dependencyEdges: [{ source: 'pkg/agent' }], diagnostics: 'nope' }
        expect(parseCardsUaDependencyEdges(malformed)).toEqual([])
        expect(parseCardsUaDiagnostics(malformed)).toBeUndefined()
    })

    it('passes the backend family colour onto package and file cards', async () => {
        const result = await adaptCardsUaCodeGraph(projectionGraphFixture())

        expect(result.model).not.toBeNull()
        const model = result.model!
        expect(model.packages.find((pkg) => pkg.id === 'pkg/agent')?.color).toBe('#3b82f6')
        expect(model.packages.find((pkg) => pkg.id === 'web/app')?.color).toBe('#f59e0b')
        expect(model.files.find((file) => file.packageId === 'pkg/agent')?.color).toBe('#3b82f6')
    })

    it('consumes real spread/cohesion/symbolCount instead of a constant 100% cohesion', async () => {
        const result = await adaptCardsUaCodeGraph(projectionGraphFixture())
        const model = result.model!

        const agent = model.packages.find((pkg) => pkg.id === 'pkg/agent')!
        expect(agent.spread).toBeCloseTo(0.23)
        expect(agent.cohesion).toBeCloseTo(0.77)
        expect(agent.symbolCount).toBe(40)

        // The package card metric must reflect the real cohesion (77%), not 100%.
        const agentNode = model.packageOverviewByLayer.get('Pkg')?.nodes.find((node) => node.id === 'pkg:pkg/agent')
        expect(agentNode?.data.metric).toBe('77% cohesion')
    })

    it('prefers displayDegree over the raw global degree for symbol link counts', async () => {
        const result = await adaptCardsUaCodeGraph(projectionGraphFixture())
        const model = result.model!

        expect(model.symbols.find((symbol) => symbol.id === 'sym:Agent')?.degree).toBe(9)
    })

    it('draws cross-layer dependencies as layer->layer arrows in the overview', async () => {
        const result = await adaptCardsUaCodeGraph(projectionGraphFixture())
        const model = result.model!

        const dependencyEdges = model.overviewEdges.filter((edge) => edge.data?.kind === 'dependency')
        // pkg/agent -> web/app is cross-layer (Pkg -> Web); pkg/agent -> pkg/tool is
        // intra-layer (Pkg -> Pkg) and must NOT appear at the overview/layer level.
        expect(dependencyEdges).toHaveLength(1)
        const [layerDep] = dependencyEdges
        expect(layerDep.source).toBe('layer:Pkg')
        expect(layerDep.target).toBe('layer:Web')
        expect(layerDep.label).toBe('2')
        expect(layerDep.data?.relType).toBe('imports')
        expect(layerDep.markerEnd).toBeTruthy()
    })

    it('draws intra-layer dependencies as package->package arrows inside the layer view', async () => {
        const result = await adaptCardsUaCodeGraph(projectionGraphFixture())
        const model = result.model!

        const layerSlice = model.packageOverviewByLayer.get('Pkg')
        const dependencyEdges = (layerSlice?.edges ?? []).filter((edge: CardsFlowEdge) => edge.data?.kind === 'dependency')
        expect(dependencyEdges).toHaveLength(1)
        const [pkgDep] = dependencyEdges
        expect(pkgDep.source).toBe('pkg:pkg/agent')
        expect(pkgDep.target).toBe('pkg:pkg/tool')
        expect(pkgDep.label).toBe('3')
    })

    it('raises a sampled-view issue (with budget numbers) when the projection is truncated', async () => {
        const result = await adaptCardsUaCodeGraph(projectionGraphFixture())
        const model = result.model!

        expect(model.diagnostics?.truncated).toBe(true)
        const sampled = model.issues.find((issue) => issue.category === 'sampled-view')
        expect(sampled).toBeTruthy()
        expect(sampled?.message).toContain('Sampled view')
        expect(sampled?.message).toContain('showing 12 of 50 symbols')
        expect(sampled?.message).toContain('maxSymbolsTotal=10000')
    })

    it('emits no sampled-view issue when the projection is complete (truncated=false)', async () => {
        const graph = projectionGraphFixture()
        graph.diagnostics = { truncated: false, budget: { maxSymbolsTotal: 10000 } }

        const result = await adaptCardsUaCodeGraph(graph)
        const model = result.model!

        expect(model.diagnostics?.truncated).toBe(false)
        expect(model.issues.some((issue) => issue.category === 'sampled-view')).toBe(false)
    })

    it('renders the sampled-view notice through the WarningBanner', () => {
        const issues: CardsGraphIssue[] = [{
            level: 'dropped',
            category: 'sampled-view',
            message: 'Sampled view: this code graph is a bounded projection, not the full structure (showing 12 of 50 symbols; budget maxSymbolsTotal=10000, maxSymbolsPerPackage=128). Some symbols are not shown.',
        }]

        render(<CardsWarningBanner issues={issues} locale={getCardsLocale('zh')} />)

        expect(screen.getByTestId('ua-cards-warning-banner')).toBeTruthy()
        fireEvent.click(screen.getByTestId('ua-cards-warning-toggle'))
        const details = screen.getByTestId('ua-cards-warning-details').textContent ?? ''
        expect(details).toContain('sampled-view')
        expect(details).toContain('Sampled view')
        expect(details).toContain('maxSymbolsTotal=10000')
    })
})

function projectionGraphFixture(): CardsUaCodeGraph {
    return {
        version: '1.0.0',
        kind: 'code',
        project: projectFixture(),
        nodes: [
            // pkg/agent and pkg/tool share the "Pkg" layer; web/app is the "Web" layer.
            codeNode('pkg:agent', 'module', 'agent', {
                role: 'package', packageId: 'pkg/agent', color: '#3b82f6',
                fileCount: 1, symbolCount: 40, spread: 0.23, cohesion: 0.77,
                internalEdges: 30, externalEdges: 9, selectionReason: 'all',
            }),
            codeNode('pkg:tool', 'module', 'tool', {
                role: 'package', packageId: 'pkg/tool', color: '#22c55e',
                fileCount: 1, symbolCount: 12, spread: 0.4, cohesion: 0.6,
            }),
            codeNode('pkg:web', 'module', 'app', {
                role: 'package', packageId: 'web/app', color: '#f59e0b',
                fileCount: 1, symbolCount: 8, spread: 0.1, cohesion: 0.9,
            }),
            codeNode('file:agent.go', 'file', 'agent.go', { role: 'file', packageId: 'pkg/agent', color: '#3b82f6' }, 'pkg/agent/agent.go'),
            codeNode('file:tool.go', 'file', 'tool.go', { role: 'file', packageId: 'pkg/tool', color: '#22c55e' }, 'pkg/tool/tool.go'),
            codeNode('file:page.tsx', 'file', 'page.tsx', { role: 'file', packageId: 'web/app', color: '#f59e0b' }, 'web/app/page.tsx'),
            codeNode('sym:Agent', 'function', 'Agent', {
                role: 'symbol', packageId: 'pkg/agent', fileId: 'file:agent.go',
                originalType: 'Function', loc: 12, degree: 2, displayDegree: 9, color: '#3b82f6', selectionReason: 'top_degree',
            }, 'pkg/agent/agent.go'),
            codeNode('sym:Tool', 'class', 'Tool', {
                role: 'symbol', packageId: 'pkg/tool', fileId: 'file:tool.go',
                originalType: 'Class', loc: 8, degree: 1, displayDegree: 4, color: '#22c55e',
            }, 'pkg/tool/tool.go'),
        ],
        edges: [
            edge('sym:Agent', 'sym:Tool', 'calls', 0.6),
        ],
        layers: [],
        tour: [],
        dependencyEdges: [
            { source: 'pkg/agent', target: 'pkg/tool', sourceRole: 'package', targetRole: 'package', relType: 'imports', count: 3 },
            { source: 'pkg/agent', target: 'web/app', sourceRole: 'package', targetRole: 'package', relType: 'imports', count: 2 },
        ],
        diagnostics: {
            truncated: true,
            budget: { maxSymbolsTotal: 10000, maxSymbolsPerPackage: 128, minSymbolsPerPackage: 20, policyVersion: 'v1' },
            totals: {
                roles: { symbol: { available: 50, returned: 12 }, package: { available: 3, returned: 3 } },
                edges: { dependency: { available: 2, returned: 2 } },
            },
        },
    }
}

function projectFixture(): CardsUaProjectMeta {
    return {
        name: 'Native Projection Fixture',
        languages: ['go', 'typescript'],
        frameworks: [],
        description: 'Native CodeGraph projection fixture',
        analyzedAt: '2026-06-20T00:00:00.000Z',
        gitCommitHash: 'abc123',
    }
}

function codeNode(
    id: string,
    type: CardsUaCodeNodeType,
    name: string,
    codeMeta: CardsUaCodeMeta,
    filePath?: string,
): CardsUaGraphNode<CardsUaCodeNodeType> {
    return {
        id,
        type,
        name,
        summary: `${name} summary`,
        tags: [],
        complexity: 'moderate',
        filePath,
        codeMeta,
    }
}

function edge(source: string, target: string, type: 'calls', weight: number) {
    return { source, target, type, direction: 'forward' as const, weight }
}
