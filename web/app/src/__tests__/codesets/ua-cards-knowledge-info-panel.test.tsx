import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { CardsKnowledgeInfoPanel } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsKnowledgeInfoPanel'
import type { CardsKnowledgeNode } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('CardsKnowledgeInfoPanel', () => {
    it('renders native knowledge metadata for document nodes', () => {
        render(<CardsKnowledgeInfoPanel node={knowledgeNode()} locale={getCardsLocale('zh')} />)

        expect(screen.getByTestId('ua-cards-knowledge-info-panel')).toBeTruthy()
        expect(screen.getByText('Project Profile Card')).toBeTruthy()
        expect(screen.getByText('artifacts/current/profile/project-profile.md')).toBeTruthy()
        expect(screen.getByText('Profile document excerpt for the current project.')).toBeTruthy()
        expect(screen.getAllByText('profile_card').length).toBeGreaterThan(0)
    })
})

function knowledgeNode(): CardsKnowledgeNode {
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
            path: 'artifacts/current/profile/project-profile.md',
            excerpt: 'Profile document excerpt for the current project.',
            sourceKind: 'generated',
            locale: 'zh',
        },
    }
}
