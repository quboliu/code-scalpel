import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
    initialComposerOverlayState,
    reduceComposerOverlayState,
    useComposerOverlayState,
} from '@/components/composer'

function Probe() {
    const {
        trigger,
        browseOpen,
        refreshTrigger,
        closeTrigger,
        openBrowseAll,
        closeBrowseAll,
    } = useComposerOverlayState()

    return (
        <>
            <pre data-testid="state">{JSON.stringify({ trigger, browseOpen })}</pre>
            <button type="button" onClick={() => refreshTrigger('@doc', 4)}>
                refresh reference
            </button>
            <button type="button" onClick={() => refreshTrigger('foo@bar', 7)}>
                refresh invalid
            </button>
            <button type="button" onClick={closeTrigger}>
                close trigger
            </button>
            <button type="button" onClick={openBrowseAll}>
                open browse all
            </button>
            <button type="button" onClick={closeBrowseAll}>
                close browse all
            </button>
        </>
    )
}

function state() {
    return JSON.parse(screen.getByTestId('state').textContent || '{}')
}

describe('composer overlay state', () => {
    it('refreshes trigger state through the reducer', () => {
        expect(
            reduceComposerOverlayState(initialComposerOverlayState, {
                type: 'refresh-trigger',
                text: '@doc',
                caret: 4,
            }),
        ).toEqual({
            trigger: { type: '@', start: 0, query: 'doc' },
            browseOpen: false,
        })

        expect(
            reduceComposerOverlayState(initialComposerOverlayState, {
                type: 'refresh-trigger',
                text: 'foo@bar',
                caret: 7,
            }),
        ).toEqual(initialComposerOverlayState)
    })

    it('closes trigger and opens BrowseModal as one state transition', () => {
        const withTrigger = reduceComposerOverlayState(initialComposerOverlayState, {
            type: 'refresh-trigger',
            text: '@doc',
            caret: 4,
        })

        expect(reduceComposerOverlayState(withTrigger, { type: 'open-browse-all' })).toEqual({
            trigger: null,
            browseOpen: true,
        })
    })

    it('closes BrowseModal without changing trigger state', () => {
        const open = { trigger: null, browseOpen: true }

        expect(reduceComposerOverlayState(open, { type: 'close-browse-all' })).toEqual({
            trigger: null,
            browseOpen: false,
        })
    })

    it('exposes overlay actions through the hook', () => {
        render(<Probe />)

        expect(state()).toEqual({ trigger: null, browseOpen: false })

        fireEvent.click(screen.getByRole('button', { name: 'refresh reference' }))
        expect(state()).toEqual({
            trigger: { type: '@', start: 0, query: 'doc' },
            browseOpen: false,
        })

        fireEvent.click(screen.getByRole('button', { name: 'open browse all' }))
        expect(state()).toEqual({ trigger: null, browseOpen: true })

        fireEvent.click(screen.getByRole('button', { name: 'close browse all' }))
        expect(state()).toEqual({ trigger: null, browseOpen: false })
    })

    it('closes trigger through the hook', () => {
        render(<Probe />)

        fireEvent.click(screen.getByRole('button', { name: 'refresh reference' }))
        fireEvent.click(screen.getByRole('button', { name: 'close trigger' }))

        expect(state()).toEqual({ trigger: null, browseOpen: false })
    })

    it('clears invalid trigger refreshes through the hook', () => {
        render(<Probe />)

        fireEvent.click(screen.getByRole('button', { name: 'refresh reference' }))
        fireEvent.click(screen.getByRole('button', { name: 'refresh invalid' }))

        expect(state()).toEqual({ trigger: null, browseOpen: false })
    })
})
