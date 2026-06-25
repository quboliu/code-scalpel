import { describe, expect, it } from 'vitest'

import { adaptCardsUaCodeGraph } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaCodeAdapter'
import type {
    CardsUaCodeEdgeType,
    CardsUaCodeGraph,
    CardsUaCodeMeta,
    CardsUaCodeNodeType,
    CardsUaGraphEdge,
    CardsUaGraphNode,
    CardsUaProjectMeta,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes'

describe('UA cards code native adapter', () => {
    it('projects a UA code graph onto the canonical structural CardsGraphModel', async () => {
        const result = await adaptCardsUaCodeGraph(codeGraphFixture())

        expect(result.diagnostics).toEqual([])
        expect(result.model).not.toBeNull()
        const model = result.model!

        expect(model.stats.packages).toBe(1)
        expect(model.stats.files).toBe(1)
        expect(model.stats.symbols).toBe(2)
        expect(model.packages.map((pkg) => pkg.id)).toEqual(['pkg:core'])
        expect(model.files.map((file) => file.id)).toEqual(['file:core/a.go'])
        expect(model.symbols.map((symbol) => symbol.id).sort()).toEqual(['sym:Alpha', 'sym:Beta'])

        // The single symbol<->symbol "calls" edge becomes a relation; the
        // file->symbol "contains" hierarchy edge is carried structurally and is
        // not duplicated as a relation.
        expect(model.relations.map((relation) => [relation.source, relation.target, relation.relType])).toEqual([
            ['sym:Alpha', 'sym:Beta', 'calls'],
        ])
        // CodeMeta.originalType drives the symbol palette / kind.
        expect(model.symbols.find((symbol) => symbol.id === 'sym:Alpha')?.kind).toBe('Function')
        expect(model.project?.name).toBe('Native Code Fixture')
    })

    it('fails closed for malformed UA code graph input without throwing', async () => {
        const result = await adaptCardsUaCodeGraph({ kind: 'workflow', nodes: [] })

        expect(result.model).toBeNull()
        expect(result.diagnostics).toEqual([{
            code: 'invalid_graph',
            message: 'Input is not a valid UA code graph.',
        }])
    })

    it('drops symbols with no fileId and records a diagnostic instead of throwing', async () => {
        const graph = codeGraphFixture()
        graph.nodes.push(codeNode('sym:Orphan', 'function', 'Orphan', { role: 'symbol', packageId: 'pkg:core', originalType: 'Function' }))

        const result = await adaptCardsUaCodeGraph(graph)

        expect(result.model).not.toBeNull()
        expect(result.model!.symbols.map((symbol) => symbol.id).sort()).toEqual(['sym:Alpha', 'sym:Beta'])
        expect(result.diagnostics).toEqual([
            expect.objectContaining({ code: 'unanchored_symbol', nodeId: 'sym:Orphan' }),
        ])
    })

    it('passes through tags and languageNotes from UA code node to CardsSymbol', async () => {
        const graph = codeGraphFixture()
        // Inject languageNotes and tags into the Alpha symbol node (index 2)
        graph.nodes[2] = {
            ...graph.nodes[2],
            languageNotes: 'In Go, a function is a first-class value that can be passed as an argument.',
            tags: ['go-function', 'http-handler'],
        }

        const result = await adaptCardsUaCodeGraph(graph)

        expect(result.model).not.toBeNull()
        const alpha = result.model!.symbols.find((s) => s.id === 'sym:Alpha')
        expect(alpha?.tags).toEqual(['go-function', 'http-handler'])
        expect(alpha?.languageNotes).toBe('In Go, a function is a first-class value that can be passed as an argument.')
    })

    it('omits tags and languageNotes from CardsSymbol when UA node has empty tags and no languageNotes', async () => {
        const result = await adaptCardsUaCodeGraph(codeGraphFixture())

        expect(result.model).not.toBeNull()
        const alpha = result.model!.symbols.find((s) => s.id === 'sym:Alpha')
        // Fixture nodes have tags=[] and no languageNotes — adapter should leave both undefined
        expect(alpha?.tags).toBeUndefined()
        expect(alpha?.languageNotes).toBeUndefined()
    })

    it('skips dangling relationship edges and records a diagnostic', async () => {
        const graph = codeGraphFixture()
        graph.edges.push(edge('sym:Alpha', 'sym:Missing', 'calls', 0.5))

        const result = await adaptCardsUaCodeGraph(graph)

        expect(result.model).not.toBeNull()
        expect(result.model!.relations).toHaveLength(1)
        expect(result.diagnostics).toEqual([
            expect.objectContaining({ code: 'dangling_edge', source: 'sym:Alpha', target: 'sym:Missing', missingEndpoint: 'target' }),
        ])
    })

    it('groups districts by the normalized codeMeta.packageId, not the raw package node id', async () => {
        // The package node id stays the raw "pkg:<import-path>"; codeMeta.packageId
        // carries the backend-normalized repo-relative path. The district must group
        // by the latter so it aggregates with the member file's building (which also
        // uses codeMeta.packageId) into a single package.
        const graph: CardsUaCodeGraph = {
            version: '1.0.0',
            kind: 'code',
            project: projectFixture(),
            nodes: [
                codeNode('pkg:github.com/org/repo/pkg/agent', 'module', 'agent', { role: 'package', packageId: 'pkg/agent' }),
                codeNode('file:github.com/org/repo/pkg/agent/agent.go', 'file', 'agent.go', { role: 'file', packageId: 'pkg/agent' }, 'pkg/agent/agent.go'),
            ],
            edges: [],
            layers: [],
            tour: [],
        }

        const result = await adaptCardsUaCodeGraph(graph)

        expect(result.model).not.toBeNull()
        const model = result.model!
        // One "pkg/agent" package (district + building merged), not a separate
        // "pkg:github.com/..." district that strands the file.
        expect(model.packages.map((pkg) => pkg.id)).toEqual(['pkg/agent'])
        expect(model.files.map((file) => file.packageId)).toEqual(['pkg/agent'])
    })

    it('collapses external packages (no files) into a single "External" package', async () => {
        const graph: CardsUaCodeGraph = {
            version: '1.0.0',
            kind: 'code',
            project: projectFixture(),
            nodes: [
                codeNode('pkg:go/ast', 'module', 'ast', { role: 'package', packageId: 'External' }),
                codeNode('pkg:sync/atomic', 'module', 'atomic', { role: 'package', packageId: 'External' }),
            ],
            edges: [],
            layers: [],
            tour: [],
        }

        const result = await adaptCardsUaCodeGraph(graph)

        expect(result.model).not.toBeNull()
        // Both external package districts share packageId "External" and merge into
        // one package — the single External layer the design calls for.
        expect(result.model!.packages.map((pkg) => pkg.id)).toEqual(['External'])
    })

    it('accepts inheritance + override edges and passes their relType through (task 202606202145)', async () => {
        // The backend maps EXTENDS -> "inherits" and OVERRIDES -> "overrides". Both must be
        // in the CARDS_UA_CODE_EDGE_TYPES contract, otherwise the whole native graph is
        // rejected (one out-of-contract edge type nulls parseCardsUaCodeGraph -> GeoJSON
        // fallback). This locks the contract acceptance + relType passthrough.
        const graph: CardsUaCodeGraph = {
            version: '1.0.0',
            kind: 'code',
            project: projectFixture(),
            nodes: [
                codeNode('pkg:app', 'module', 'app', { role: 'package', packageId: 'pkg:app' }),
                codeNode('file:app/x.java', 'file', 'x.java', { role: 'file', packageId: 'pkg:app' }, 'app/x.java'),
                codeNode('sym:Base', 'class', 'Base', { role: 'symbol', packageId: 'pkg:app', fileId: 'file:app/x.java', originalType: 'Class' }, 'app/x.java'),
                codeNode('sym:Derived', 'class', 'Derived', { role: 'symbol', packageId: 'pkg:app', fileId: 'file:app/x.java', originalType: 'Class' }, 'app/x.java'),
                codeNode('sym:Base.run', 'function', 'run', { role: 'symbol', packageId: 'pkg:app', fileId: 'file:app/x.java', originalType: 'Method' }, 'app/x.java'),
                codeNode('sym:Derived.run', 'function', 'run', { role: 'symbol', packageId: 'pkg:app', fileId: 'file:app/x.java', originalType: 'Method' }, 'app/x.java'),
            ],
            edges: [
                edge('sym:Derived', 'sym:Base', 'inherits', 0.85),
                edge('sym:Derived.run', 'sym:Base.run', 'overrides', 0.75),
            ],
            layers: [],
            tour: [],
        }

        const result = await adaptCardsUaCodeGraph(graph)

        // Contract accepted: graph is not nulled and produces no diagnostics.
        expect(result.diagnostics).toEqual([])
        expect(result.model).not.toBeNull()
        const relations = result.model!.relations
            .map((relation) => [relation.source, relation.target, relation.relType])
            .sort((a, b) => a[2].localeCompare(b[2]))
        expect(relations).toEqual([
            ['sym:Derived', 'sym:Base', 'inherits'],
            ['sym:Derived.run', 'sym:Base.run', 'overrides'],
        ])
    })
})

function codeGraphFixture(): CardsUaCodeGraph {
    return {
        version: '1.0.0',
        kind: 'code',
        project: projectFixture(),
        nodes: [
            codeNode('pkg:core', 'module', 'core', { role: 'package', packageId: 'pkg:core' }),
            codeNode('file:core/a.go', 'file', 'a.go', { role: 'file', packageId: 'pkg:core' }, 'core/a.go'),
            codeNode('sym:Alpha', 'function', 'Alpha', { role: 'symbol', packageId: 'pkg:core', fileId: 'file:core/a.go', originalType: 'Function', loc: 10, degree: 2 }, 'core/a.go'),
            codeNode('sym:Beta', 'class', 'Beta', { role: 'symbol', packageId: 'pkg:core', fileId: 'file:core/a.go', originalType: 'Class', loc: 20, degree: 1 }, 'core/a.go'),
        ],
        edges: [
            edge('sym:Alpha', 'sym:Beta', 'calls', 0.7),
            edge('file:core/a.go', 'sym:Alpha', 'contains', 1),
        ],
        layers: [],
        tour: [],
    }
}

function projectFixture(): CardsUaProjectMeta {
    return {
        name: 'Native Code Fixture',
        languages: ['go'],
        frameworks: [],
        description: 'Native CodeGraph fixture',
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

function edge(
    source: string,
    target: string,
    type: CardsUaCodeEdgeType,
    weight: number,
): CardsUaGraphEdge<CardsUaCodeEdgeType> {
    return {
        source,
        target,
        type,
        direction: 'forward',
        weight,
    }
}
