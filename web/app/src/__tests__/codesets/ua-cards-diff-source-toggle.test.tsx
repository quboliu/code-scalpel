import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CardsDiffToggle } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsDiffToggle'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('CardsDiffToggle source editor', () => {
    it('opens the editable diff source panel and applies changed file text', () => {
        const onApplyChangedFiles = vi.fn()
        renderDiffToggle({ onApplyChangedFiles })

        fireEvent.click(screen.getByTestId('ua-cards-diff-source-button'))

        const input = screen.getByTestId('ua-cards-diff-source-input') as HTMLTextAreaElement
        expect(input.value).toBe('pkg/agent/tool.go')

        fireEvent.change(input, { target: { value: './pkg/rag/context.go\npkg/api/server.go' } })
        fireEvent.click(screen.getByTestId('ua-cards-diff-source-apply'))

        expect(onApplyChangedFiles).toHaveBeenCalledWith('./pkg/rag/context.go\npkg/api/server.go')
        expect(screen.queryByTestId('ua-cards-diff-source-panel')).toBeNull()
    })

    it('clears the active diff source', () => {
        const onClearChangedFiles = vi.fn()
        renderDiffToggle({ onClearChangedFiles })

        fireEvent.click(screen.getByTestId('ua-cards-diff-source-button'))
        fireEvent.click(screen.getByTestId('ua-cards-diff-source-clear'))

        expect(onClearChangedFiles).toHaveBeenCalledTimes(1)
        expect(screen.queryByTestId('ua-cards-diff-source-panel')).toBeNull()
    })
})

function renderDiffToggle(overrides?: {
    onApplyChangedFiles?: (value: string) => void
    onClearChangedFiles?: () => void
}) {
    render(
        <CardsDiffToggle
            locale={getCardsLocale('zh')}
            diffMode={false}
            changedCount={3}
            affectedCount={5}
            changedFiles={['pkg/agent/tool.go']}
            onToggle={vi.fn()}
            onApplyChangedFiles={overrides?.onApplyChangedFiles ?? vi.fn()}
            onClearChangedFiles={overrides?.onClearChangedFiles ?? vi.fn()}
        />,
    )
}
