import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CardsSidebar } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsSidebar'
import { CardsDomainInfoPanel } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsDomainInfoPanel'
import { buildCardsDomainInfo } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainInfo'
import {
    createCardsDomainGraph,
    type CardsDomainFlowEdge,
    type CardsDomainFlowNode,
    type CardsDomainGraph,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainGraph'
import {
    cardsKnowledgeEdgeVisual,
    createCardsKnowledgeGraph,
    type CardsKnowledgeEdge,
    type CardsKnowledgeGraph,
    type CardsKnowledgeNode,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph'
import type { CardsDiffOverlay } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDiffOverlay'
import type { CardsGraphModel } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('CardsDomainInfoPanel', () => {
    it('renders native domain metadata and navigable flow relationships', () => {
        const graph = domainGraphFixture()
        const onReveal = vi.fn()

        render(
            <CardsDomainInfoPanel
                node={graph.nodeById.get('domain:billing')!}
                graph={graph}
                locale={getCardsLocale('en')}
                onReveal={onReveal}
            />,
        )

        expect(screen.getByTestId('ua-cards-domain-info-panel').textContent).toContain('Billing')
        // entities / businessRules / crossDomainInteractions 已拆分为独立列表，不再在 metadata dl 中
        expect(screen.getByTestId('ua-cards-domain-detail-lists').textContent).toContain('Invoice')
        expect(screen.getByTestId('ua-cards-domain-detail-lists').textContent).toContain('Payment must be captured before fulfilment')
        expect(screen.getByTestId('ua-cards-domain-relations').textContent).toContain('Checkout flow')

        fireEvent.click(screen.getByTestId('ua-cards-domain-relation-outgoing-flow:checkout'))
        expect(onReveal).toHaveBeenCalledWith('flow:checkout')
    })

    it('renders domain entities as separate chips (not joined string)', () => {
        const graph = domainGraphFixture()

        render(
            <CardsDomainInfoPanel
                node={graph.nodeById.get('domain:billing')!}
                graph={graph}
                locale={getCardsLocale('en')}
            />,
        )

        const entityList = screen.getByTestId('ua-cards-domain-entity-list')
        // 每个实体是独立的 chip，不含 listSeparator
        expect(entityList.textContent).toContain('Invoice')
        expect(entityList.textContent).toContain('Payment')
        // 不应将数组 join 成单串
        expect(entityList.textContent).not.toContain('Invoice, Payment')
    })

    it('renders domain businessRules as independent list items', () => {
        const graph = domainGraphFixture()

        render(
            <CardsDomainInfoPanel
                node={graph.nodeById.get('domain:billing')!}
                graph={graph}
                locale={getCardsLocale('en')}
            />,
        )

        const rulesList = screen.getByTestId('ua-cards-domain-business-rules')
        expect(rulesList.textContent).toContain('Payment must be captured before fulfilment')
        // li 元素独立存在
        const items = rulesList.querySelectorAll('li')
        expect(items.length).toBe(1)
    })

    it('renders domain crossDomainInteractions as independent list items', () => {
        const graph = domainGraphFixture()

        render(
            <CardsDomainInfoPanel
                node={graph.nodeById.get('domain:billing')!}
                graph={graph}
                locale={getCardsLocale('en')}
            />,
        )

        const crossList = screen.getByTestId('ua-cards-domain-cross-domain')
        expect(crossList.textContent).toContain('Orders reserve inventory before capture')
        const items = crossList.querySelectorAll('li')
        expect(items.length).toBe(1)
    })

    it('renders flow entryPoint prominently and step cards that call onReveal when clicked', () => {
        const graph = domainGraphFixture()
        const onReveal = vi.fn()

        render(
            <CardsDomainInfoPanel
                node={graph.nodeById.get('flow:checkout')!}
                graph={graph}
                locale={getCardsLocale('en')}
                onReveal={onReveal}
            />,
        )

        // 入口点突出显示
        expect(screen.getByTestId('ua-cards-domain-entry-point').textContent).toContain('POST /checkout')

        // step 卡片逐项列出
        const stepsSection = screen.getByTestId('ua-cards-domain-flow-steps')
        expect(stepsSection.textContent).toContain('Capture payment')

        // 点击 step 卡片应调用 onReveal
        fireEvent.click(screen.getByTestId('ua-cards-domain-flow-step-step:capture-payment'))
        expect(onReveal).toHaveBeenCalledWith('step:capture-payment')
    })

    it('step cards are disabled (not clickable) when onReveal is not provided', () => {
        const graph = domainGraphFixture()

        render(
            <CardsDomainInfoPanel
                node={graph.nodeById.get('flow:checkout')!}
                graph={graph}
                locale={getCardsLocale('en')}
            />,
        )

        const stepBtn = screen.getByTestId('ua-cards-domain-flow-step-step:capture-payment') as HTMLButtonElement
        expect(stepBtn.disabled).toBe(true)
    })

    it('renders native step source without leaking absolute job paths', () => {
        const graph = domainGraphFixture()

        render(
            <CardsDomainInfoPanel
                node={graph.nodeById.get('step:capture-payment')!}
                graph={graph}
                locale={getCardsLocale('en')}
            />,
        )

        const sourceText = screen.getByTestId('ua-cards-domain-source').textContent ?? ''
        expect(sourceText).toContain('src/billing/capture.ts')
        expect(sourceText).toContain('L42-L73')
        expect(sourceText).not.toContain('/tmp/job-42/source')
    })

    it('builds stable metrics and relation groups for native flows', () => {
        const graph = domainGraphFixture()
        const info = buildCardsDomainInfo(graph.nodeById.get('flow:checkout')!, graph, getCardsLocale('en'))

        expect(info.metrics).toContainEqual(['Steps', 1])
        expect(info.incoming.map((relation) => relation.targetNodeId)).toEqual(['domain:billing'])
        expect(info.outgoing.map((relation) => relation.targetNodeId)).toEqual(['step:capture-payment'])
    })

    it('buildCardsDomainInfo exposes entityList, businessRuleList, crossDomainList as arrays', () => {
        const graph = domainGraphFixture()
        const info = buildCardsDomainInfo(graph.nodeById.get('domain:billing')!, graph, getCardsLocale('en'))

        expect(info.entityList).toEqual(['Invoice', 'Payment'])
        expect(info.businessRuleList).toEqual(['Payment must be captured before fulfilment'])
        expect(info.crossDomainList).toEqual(['Orders reserve inventory before capture'])
        // metadataRows 中不应再有 entities/businessRules/crossDomainInteractions
        const metaLabels = info.metadataRows.map(([label]) => label)
        expect(metaLabels).not.toContain('Entities')
        expect(metaLabels).not.toContain('Business rules')
        expect(metaLabels).not.toContain('Cross-domain interactions')
    })

    it('buildCardsDomainInfo exposes flowSteps with revealNodeId for flow nodes', () => {
        const graph = domainGraphFixture()
        const info = buildCardsDomainInfo(graph.nodeById.get('flow:checkout')!, graph, getCardsLocale('en'))

        expect(info.flowSteps).toHaveLength(1)
        expect(info.flowSteps[0].revealNodeId).toBe('step:capture-payment')
        expect(info.flowSteps[0].label).toBe('Capture payment')
        expect(info.flowSteps[0].sourcePath).toContain('src/billing/capture.ts')
        expect(info.flowSteps[0].lineRange).toBe('L42-L73')
    })
})

describe('CardsSidebar knowledge relation reveal', () => {
    it('uses knowledge reveal instead of structural reveal for knowledge panel relations', () => {
        const graph = knowledgeGraphFixture()
        const onReveal = vi.fn()
        const onKnowledgeReveal = vi.fn()

        render(
            <CardsSidebar
                model={emptyModel()}
                locale={getCardsLocale('en')}
                selection={null}
                knowledgeSelection={graph.nodeById.get('article:billing')!}
                knowledgeGraph={graph}
                tourSteps={[]}
                activeLayerId={null}
                navigationContext={{ graphViewMode: 'knowledge', activeLayerId: null, activePackageId: null, selectedNodeId: 'article:billing' }}
                navigationHistory={[]}
                diffOverlay={emptyDiffOverlay()}
                personaMode="overview"
                tourActive={false}
                tourIndex={0}
                trailItems={[]}
                onStartTour={vi.fn()}
                onTourStep={vi.fn()}
                onTourPrevious={vi.fn()}
                onTourNext={vi.fn()}
                onTourEnd={vi.fn()}
                onHistoryBack={vi.fn()}
                onHistoryPick={vi.fn()}
                onReveal={onReveal}
                onKnowledgeReveal={onKnowledgeReveal}
                onOpenCode={vi.fn()}
                onOpenPathFinder={vi.fn()}
                onOpenFilters={vi.fn()}
                focusedNodeId={null}
                onToggleFocus={vi.fn()}
                onClearTrail={vi.fn()}
            />,
        )

        fireEvent.click(screen.getByTestId('ua-cards-knowledge-relation-outgoing-topic:billing'))

        expect(onKnowledgeReveal).toHaveBeenCalledWith('topic:billing')
        expect(onReveal).not.toHaveBeenCalled()
    })
})

function domainGraphFixture(): CardsDomainGraph {
    return createCardsDomainGraph([
        domainNode('domain:billing', 'Billing', {
            entities: ['Invoice', 'Payment'],
            businessRules: ['Payment must be captured before fulfilment'],
            crossDomainInteractions: ['Orders reserve inventory before capture'],
        }),
        flowNode('flow:checkout', 'Checkout flow'),
        stepNode('step:capture-payment', 'Capture payment'),
    ], [
        edge('domain:billing', 'flow:checkout', 'contains_flow', 'Contains flow'),
        edge('flow:checkout', 'step:capture-payment', 'flow_step', 'Flow step'),
    ], [{
        id: 'domain:billing',
        name: 'Billing',
        description: 'Billing domain',
        nodeIds: ['domain:billing', 'flow:checkout', 'step:capture-payment'],
    }])
}

function domainNode(id: string, label: string, metadata: CardsDomainFlowNode['data']['metadata']): CardsDomainFlowNode {
    return {
        id,
        type: 'domain-cluster-card',
        position: { x: 0, y: 0 },
        data: {
            kind: 'domain',
            label,
            summary: 'Owns payment capture and invoicing.',
            metric: '1 flow',
            accent: '#d4a574',
            sourceNodeId: id,
            domainId: id,
            metadata,
            source: { sourceNodeId: id },
        },
    }
}

function flowNode(id: string, label: string): CardsDomainFlowNode {
    return {
        id,
        type: 'domain-flow-card',
        position: { x: 0, y: 0 },
        data: {
            kind: 'flow',
            label,
            summary: 'Captures payment during checkout.',
            metric: '1 step',
            accent: '#7ba4c9',
            sourceNodeId: id,
            domainId: 'domain:billing',
            flowId: id,
            entryPoint: 'POST /checkout',
            metadata: {
                entryPoint: 'POST /checkout',
                entryType: 'http',
                fileCount: 1,
            },
            source: { sourceNodeId: id, packageId: 'pkg/billing' },
        },
    }
}

function stepNode(id: string, label: string): CardsDomainFlowNode {
    return {
        id,
        type: 'domain-step-card',
        position: { x: 0, y: 0 },
        data: {
            kind: 'step',
            label,
            summary: 'Calls the payment provider and persists the receipt.',
            metric: 'capture.ts',
            accent: '#5a9e6f',
            sourceNodeId: 'src/billing/capture.ts',
            domainId: 'domain:billing',
            flowId: 'flow:checkout',
            fileId: 'src/billing/capture.ts',
            order: 1,
            metadata: {
                symbolCount: 3,
                loc: 88,
            },
            source: {
                path: '/tmp/job-42/source/src/billing/capture.ts',
                lineRange: [42, 73],
                fileId: 'src/billing/capture.ts',
                sourceNodeId: 'src/billing/capture.ts',
            },
        },
    }
}

function edge(source: string, target: string, relType: string, label: string): CardsDomainFlowEdge {
    return {
        id: `domain:${relType}:${source}:${target}`,
        source,
        target,
        type: 'smoothstep',
        data: { relType, label },
    }
}

function knowledgeGraphFixture(): CardsKnowledgeGraph {
    const article = knowledgeNode({
        id: 'article:billing',
        sourceNodeId: 'article:billing',
        kind: 'article',
        label: 'Billing Article',
        subtitle: 'article / Billing',
    })
    const topic = knowledgeNode({
        id: 'topic:billing',
        sourceNodeId: 'topic:billing',
        kind: 'topic',
        label: 'Billing Topic',
        subtitle: 'topic / Billing',
    })
    return createCardsKnowledgeGraph([article, topic], [
        knowledgeEdge('article:billing', 'topic:billing', 'mentions'),
    ])
}

function knowledgeNode(overrides: Partial<CardsKnowledgeNode>): CardsKnowledgeNode {
    return {
        id: 'article:fixture',
        sourceNodeId: 'article:fixture',
        kind: 'article',
        label: 'Fixture',
        subtitle: 'article / Fixture',
        detail: 'Fixture detail.',
        communityId: 'category:fixture',
        color: '#94a3b8',
        degree: 1,
        inDegree: 0,
        outDegree: 1,
        radius: 16,
        meta: {},
        tags: [],
        ...overrides,
    }
}

function knowledgeEdge(source: string, target: string, type: CardsKnowledgeEdge['type']): CardsKnowledgeEdge {
    return {
        id: `knowledge:${type}:${source}:${target}`,
        source,
        target,
        type,
        relType: type,
        label: type,
        weight: 1,
        directed: true,
        visual: cardsKnowledgeEdgeVisual(type, 1),
    }
}

function emptyModel(): CardsGraphModel {
    return {
        nodes: [],
        edges: [],
        overviewNodes: [],
        overviewEdges: [],
        packageOverviewByLayer: new Map(),
        layerByPackage: new Map(),
        detailByPackage: new Map(),
        layers: [],
        packages: [],
        files: [],
        symbols: [],
        relations: [],
        nodeToSelection: new Map(),
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 0,
            files: 0,
            symbols: 0,
            renderedSymbols: 0,
            hiddenSymbols: 0,
            relations: 0,
            renderedRelations: 0,
        },
        issues: [],
    }
}

function emptyDiffOverlay(): CardsDiffOverlay {
    return {
        changedFiles: [],
        mappedFiles: [],
        unmappedFiles: [],
        changedNodeIds: new Set(),
        affectedNodeIds: new Set(),
        impactedRelationIds: new Set(),
    }
}
