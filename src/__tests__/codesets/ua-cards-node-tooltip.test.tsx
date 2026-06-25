import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { CardsNodeTooltip, type CardsNodeTooltipState } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsNodeTooltip'
import type { CardsFlowNode } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('CardsNodeTooltip', () => {
    it('does not render without a hovered node', () => {
        const { container } = render(<CardsNodeTooltip tooltip={null} locale={getCardsLocale('zh')} />)

        expect(container.querySelector('[data-testid="ua-cards-node-tooltip"]')).toBeNull()
    })

    it('renders hovered node details and visible relation stats', () => {
        const node: CardsFlowNode = {
            id: 'sym:ContextAssembler',
            type: 'symbol-card',
            position: { x: 0, y: 0 },
            data: {
                kind: 'symbol',
                label: 'ContextAssembler',
                subtitle: 'Struct',
                detail: 'pkg/rag/context.go',
                accent: '#8b5cf6',
                metric: '8 links',
                mutedMetric: '12 LOC',
            },
        }
        const tooltip: CardsNodeTooltipState = {
            node,
            x: 120,
            y: 160,
            incomingCount: 2,
            outgoingCount: 3,
            tags: ['CALLS', 'IMPLEMENTS'],
        }

        render(<CardsNodeTooltip tooltip={tooltip} locale={getCardsLocale('zh')} />)

        const content = screen.getByTestId('ua-cards-node-tooltip').textContent ?? ''
        expect(content).toContain('ContextAssembler')
        expect(content).toContain('pkg/rag/context.go')
        expect(content).toContain('2 入')
        expect(content).toContain('3 出')
        expect(content).toContain('5 总计')
        expect(content).toContain('CALLS')
        expect(content).toContain('IMPLEMENTS')
    })
})
