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
        expect(screen.getByText('Profile document excerpt for pkg/profile/project.go.')).toBeTruthy()
        expect(screen.getAllByText('profile_card').length).toBeGreaterThan(0)
        expect(screen.getByTestId('ua-cards-knowledge-info-panel').textContent).not.toContain('/tmp/job-abc/source')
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
            path: '/tmp/job-abc/source/artifacts/current/profile/project-profile.md',
            excerpt: 'Profile document excerpt for /tmp/job-abc/source/pkg/profile/project.go.',
            sourceKind: 'generated',
            locale: 'zh',
        },
    }
}
