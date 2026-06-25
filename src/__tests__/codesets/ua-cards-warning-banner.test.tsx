import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { CardsWarningBanner } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsWarningBanner'
import type { CardsGraphIssue } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('CardsWarningBanner', () => {
    it('does not render when there are no issues', () => {
        const { container } = render(<CardsWarningBanner issues={[]} locale={getCardsLocale('zh')} />)

        expect(container.querySelector('[data-testid="ua-cards-warning-banner"]')).toBeNull()
    })

    it('renders and expands real model diagnostics', () => {
        const issues: CardsGraphIssue[] = [
            {
                level: 'dropped',
                category: 'invalid-reference',
                message: 'relEdge "rel:missing" references missing target "sym:MissingTarget"; relation was dropped.',
            },
            {
                level: 'auto-corrected',
                category: 'missing-file-building',
                message: 'file "pkg/rag/context.go" has symbols but no building feature; a fallback file card was created.',
            },
        ]

        render(<CardsWarningBanner issues={issues} locale={getCardsLocale('zh')} />)

        expect(screen.getByTestId('ua-cards-warning-banner').textContent).toContain('图谱加载时发现')
        fireEvent.click(screen.getByTestId('ua-cards-warning-toggle'))

        expect(screen.getByTestId('ua-cards-warning-details').textContent).toContain('invalid-reference')
        expect(screen.getByTestId('ua-cards-warning-details').textContent).toContain('missing-file-building')
        expect(screen.getByTestId('ua-cards-warning-copy')).toBeTruthy()
    })

    it('escalates fatal diagnostics before recoverable warnings', () => {
        const issues: CardsGraphIssue[] = [
            {
                level: 'auto-corrected',
                category: 'fallback-card',
                message: 'created fallback card',
            },
            {
                level: 'fatal',
                category: 'layout-failed',
                message: 'ELK layout failed',
            },
        ]

        render(<CardsWarningBanner issues={issues} locale={getCardsLocale('en')} />)

        expect(screen.getByTestId('ua-cards-warning-banner').textContent).toContain('Cards rendering hit')
        fireEvent.click(screen.getByTestId('ua-cards-warning-toggle'))

        const details = screen.getByTestId('ua-cards-warning-details').textContent ?? ''
        expect(details.indexOf('Fatal')).toBeLessThan(details.indexOf('Auto-corrected'))
    })
})
