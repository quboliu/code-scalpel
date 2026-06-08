import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
    clampComposerHighlight,
    moveComposerHighlight,
    useComposerKeyboardNavigation,
    type ComposerKeyboardMode,
} from '@/components/composer'

function Probe({
    mode,
    activeCount,
    onClose = vi.fn(),
    onSelectReference = vi.fn(),
    onSelectCommand = vi.fn(),
    onSubmit = vi.fn(),
}: {
    mode: ComposerKeyboardMode
    activeCount: number
    onClose?: () => void
    onSelectReference?: (index: number) => void
    onSelectCommand?: (index: number) => void
    onSubmit?: () => void
}) {
    const { highlight, handleKeyDown } = useComposerKeyboardNavigation({
        mode,
        activeCount,
        onClose,
        onSelectReference,
        onSelectCommand,
        onSubmit,
    })

    return <textarea data-testid="composer" data-highlight={highlight} onKeyDown={handleKeyDown} />
}

function composer() {
    return screen.getByTestId('composer')
}

function highlight() {
    return Number(composer().getAttribute('data-highlight'))
}

describe('composer keyboard navigation', () => {
    it('clamps and moves highlight indexes within the active count', () => {
        expect(clampComposerHighlight(-1, 3)).toBe(0)
        expect(clampComposerHighlight(4, 3)).toBe(2)
        expect(clampComposerHighlight(0, 0)).toBe(0)

        expect(moveComposerHighlight(0, 3, 1)).toBe(1)
        expect(moveComposerHighlight(2, 3, 1)).toBe(2)
        expect(moveComposerHighlight(0, 3, -1)).toBe(0)
        expect(moveComposerHighlight(0, 0, 1)).toBe(0)
    })

    it('moves highlight with arrow keys while a popover is open', () => {
        render(<Probe mode="@" activeCount={3} />)

        expect(highlight()).toBe(0)
        fireEvent.keyDown(composer(), { key: 'ArrowDown' })
        expect(highlight()).toBe(1)
        fireEvent.keyDown(composer(), { key: 'ArrowDown' })
        expect(highlight()).toBe(2)
        fireEvent.keyDown(composer(), { key: 'ArrowDown' })
        expect(highlight()).toBe(2)
        fireEvent.keyDown(composer(), { key: 'ArrowUp' })
        expect(highlight()).toBe(1)
    })

    it('clamps highlight when the active count shrinks', async () => {
        const { rerender } = render(<Probe mode="/" activeCount={5} />)

        fireEvent.keyDown(composer(), { key: 'ArrowDown' })
        fireEvent.keyDown(composer(), { key: 'ArrowDown' })
        fireEvent.keyDown(composer(), { key: 'ArrowDown' })
        expect(highlight()).toBe(3)

        rerender(<Probe mode="/" activeCount={2} />)

        await waitFor(() => {
            expect(highlight()).toBe(1)
        })
    })

    it('closes the active popover on Escape', () => {
        const onClose = vi.fn()
        render(<Probe mode="@" activeCount={2} onClose={onClose} />)

        fireEvent.keyDown(composer(), { key: 'Escape' })

        expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('selects reference candidates with Enter and command candidates with Tab', () => {
        const onSelectReference = vi.fn()
        const onSelectCommand = vi.fn()
        const { rerender } = render(
            <Probe mode="@" activeCount={3} onSelectReference={onSelectReference} />,
        )

        fireEvent.keyDown(composer(), { key: 'ArrowDown' })
        fireEvent.keyDown(composer(), { key: 'Enter' })
        expect(onSelectReference).toHaveBeenCalledWith(1)

        rerender(<Probe mode="/" activeCount={3} onSelectCommand={onSelectCommand} />)

        fireEvent.keyDown(composer(), { key: 'Tab' })
        expect(onSelectCommand).toHaveBeenCalledWith(1)
    })

    it('submits on plain Enter when no candidate selection consumes the key', () => {
        const onSubmit = vi.fn()
        const { rerender } = render(<Probe mode={null} activeCount={0} onSubmit={onSubmit} />)

        fireEvent.keyDown(composer(), { key: 'Enter' })
        expect(onSubmit).toHaveBeenCalledTimes(1)

        fireEvent.keyDown(composer(), { key: 'Enter', shiftKey: true })
        expect(onSubmit).toHaveBeenCalledTimes(1)

        rerender(<Probe mode="/" activeCount={0} onSubmit={onSubmit} />)
        fireEvent.keyDown(composer(), { key: 'Enter' })
        expect(onSubmit).toHaveBeenCalledTimes(2)
    })

    it('ignores keyboard handling while IME composition is active', () => {
        const onSubmit = vi.fn()
        const onSelectReference = vi.fn()
        render(
            <Probe
                mode="@"
                activeCount={2}
                onSubmit={onSubmit}
                onSelectReference={onSelectReference}
            />,
        )

        fireEvent.keyDown(composer(), { key: 'Enter', isComposing: true })

        expect(onSubmit).not.toHaveBeenCalled()
        expect(onSelectReference).not.toHaveBeenCalled()
    })
})
