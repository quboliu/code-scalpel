import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CardsKnowledgeInfoPanel } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsKnowledgeInfoPanel'
import {
    cardsKnowledgeEdgeVisual,
    createCardsKnowledgeGraph,
    type CardsKnowledgeEdge,
    type CardsKnowledgeGraph,
    type CardsKnowledgeNode,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph'
import { buildCardsKnowledgePanelRelations } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgePanelRelations'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('CardsKnowledgeInfoPanel', () => {
    it('renders native knowledge metadata for document nodes', () => {
        render(<CardsKnowledgeInfoPanel node={knowledgeNode()} locale={getCardsLocale('zh')} />)

        expect(screen.getByTestId('ua-cards-knowledge-info-panel')).toBeTruthy()
        expect(screen.getByText('Project Profile Card')).toBeTruthy()
        expect(screen.getByText('artifacts/current/profile/project-profile.md')).toBeTruthy()
        expect(screen.getByText('Profile document excerpt for pkg/profile/project.go.')).toBeTruthy()
        expect(screen.getAllByText('profile_card').length).toBeGreaterThan(0)
        expect(screen.getByTestId('ua-cards-knowledge-info-panel').textContent).not.toContain('/tmp/job-abc/source')
    })

    it('groups outgoing and incoming knowledge relations from graph edges and meta fallbacks', () => {
        const graph = knowledgeGraphFixture()
        const node = graph.nodeById.get('article:profile-card')!

        const relations = buildCardsKnowledgePanelRelations(node, graph)

        expect(relations.outgoing.map((relation) => [relation.targetLabel, relation.label, relation.targetNodeId])).toEqual([
            ['Profile Topic', 'mentions', 'topic:profile'],
            ['Unresolved Note', 'wikilink', undefined],
        ])
        expect(relations.incoming.map((relation) => [relation.targetLabel, relation.label, relation.targetNodeId])).toEqual([
            ['Generated Source', 'cites', 'source:generated'],
        ])
    })

    it('renders a stable empty state when no relationships are available', () => {
        render(<CardsKnowledgeInfoPanel node={knowledgeNode({ meta: {} })} locale={getCardsLocale('en')} />)

        expect(screen.getByTestId('ua-cards-knowledge-relations-empty').textContent).toContain(
            'No relationships are available for this knowledge node.',
        )
    })

    it('reveals the target knowledge node when a resolved relation is clicked', () => {
        const graph = knowledgeGraphFixture()
        const onReveal = vi.fn()

        render(
            <CardsKnowledgeInfoPanel
                node={graph.nodeById.get('article:profile-card')!}
                graph={graph}
                locale={getCardsLocale('en')}
                onReveal={onReveal}
            />,
        )

        fireEvent.click(screen.getByTestId('ua-cards-knowledge-relation-outgoing-topic:profile'))

        expect(onReveal).toHaveBeenCalledWith('topic:profile')
    })
})

function knowledgeGraphFixture(): CardsKnowledgeGraph {
    const article = knowledgeNode({
        id: 'article:profile-card',
        sourceNodeId: 'article:profile-card',
        kind: 'article',
        label: 'Project Profile Card',
        meta: {
            category: 'Profile Card',
            wikilinks: ['Profile Topic', 'Unresolved Note'],
            backlinks: ['source:generated'],
            excerpt: 'Profile document excerpt.',
        },
    })
    const topic = knowledgeNode({
        id: 'topic:profile',
        sourceNodeId: 'topic:profile',
        kind: 'topic',
        label: 'Profile Topic',
        subtitle: 'topic / Profile Card',
        detail: 'Profile topic summary.',
    })
    const source = knowledgeNode({
        id: 'source:generated',
        sourceNodeId: 'source:generated',
        kind: 'source',
        label: 'Generated Source',
        subtitle: 'source / generated',
        detail: 'Generated source summary.',
    })
    return createCardsKnowledgeGraph([article, topic, source], [
        edge('article:profile-card', 'topic:profile', 'mentions'),
        edge('source:generated', 'article:profile-card', 'cites'),
    ])
}

function edge(source: string, target: string, type: CardsKnowledgeEdge['type']): CardsKnowledgeEdge {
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

function knowledgeNode(overrides: Partial<CardsKnowledgeNode> = {}): CardsKnowledgeNode {
    return {
        id: 'source:profile-card:fixture',
        sourceNodeId: 'source:profile-card:fixture',
        kind: 'source',
        label: 'Project Profile Card',
        subtitle: 'source / Profile Card',
        detail: 'Project profile summary.',
        communityId: 'category:profile card',
        color: '#94a3b8',
        degree: 3,
        inDegree: 1,
        outDegree: 2,
        radius: 16,
        tags: ['space', 'profile_card'],
        meta: {
            assetKind: 'profile_card',
            category: 'Profile Card',
            path: '/tmp/job-abc/source/artifacts/current/profile/project-profile.md',
            excerpt: 'Profile document excerpt for /tmp/job-abc/source/pkg/profile/project.go.',
            sourceKind: 'generated',
            locale: 'zh',
        },
        ...overrides,
    }
}
