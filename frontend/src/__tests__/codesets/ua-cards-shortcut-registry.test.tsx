import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { CardsHelpOverlay } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsHelpOverlay'
import {
    buildCardsHelpShortcuts,
    cardsShortcutById,
    cardsShortcutMatches,
    formatCardsShortcut,
    isCardsTextEntryTarget,
    resolveCardsShortcut,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsShortcutRegistry'
import { getCardsLocale } from './helpers/cardsLocale'

describe('cardsShortcutRegistry', () => {
    it('formats primary shortcuts by platform', () => {
        expect(formatCardsShortcut(cardsShortcutById.commandPalette, 'MacIntel')).toBe('⌘ + K')
        expect(formatCardsShortcut(cardsShortcutById.commandPalette, 'Linux x86_64')).toBe('Ctrl + K')
        expect(formatCardsShortcut(cardsShortcutById.search, 'MacIntel')).toBe('/')
    })

    it('matches keyboard events against the registry', () => {
        expect(cardsShortcutMatches(keyEvent('k', { metaKey: true }), cardsShortcutById.commandPalette)).toBe(true)
        expect(cardsShortcutMatches(keyEvent('k', { ctrlKey: true }), cardsShortcutById.commandPalette)).toBe(true)
        expect(cardsShortcutMatches(keyEvent('k'), cardsShortcutById.commandPalette)).toBe(false)
        expect(cardsShortcutMatches(keyEvent('/'), cardsShortcutById.search)).toBe(true)
        expect(cardsShortcutMatches(keyEvent('?'), cardsShortcutById.help)).toBe(true)
        expect(cardsShortcutMatches(keyEvent('/', { shiftKey: true }), cardsShortcutById.help)).toBe(true)
        expect(cardsShortcutMatches(keyEvent('?', { shiftKey: true }), cardsShortcutById.help)).toBe(true)
        expect(cardsShortcutMatches(keyEvent('Escape'), cardsShortcutById.escape)).toBe(true)
        expect(cardsShortcutMatches(keyEvent('d'), cardsShortcutById.toggleDiff)).toBe(true)
        expect(cardsShortcutMatches(keyEvent('D', { shiftKey: true }), cardsShortcutById.toggleDiff)).toBe(false)
        expect(cardsShortcutMatches(keyEvent('ArrowRight'), cardsShortcutById.tourNext)).toBe(true)
        expect(cardsShortcutMatches(keyEvent('ArrowLeft'), cardsShortcutById.tourPrevious)).toBe(true)
    })

    it('resolves shortcut ids with text-entry guards', () => {
        const input = document.createElement('input')

        expect(resolveCardsShortcut(shortcutEvent('f'))).toBe('toggleFilter')
        expect(resolveCardsShortcut(shortcutEvent('f', { target: input }))).toBeNull()
        expect(resolveCardsShortcut(shortcutEvent('Escape', { target: input }))).toBe('escape')
    })

    it('detects text entry targets for shortcut guards', () => {
        const input = document.createElement('input')
        const button = document.createElement('button')
        const editable = document.createElement('div')
        Object.defineProperty(editable, 'isContentEditable', { value: true })

        expect(isCardsTextEntryTarget(input)).toBe(true)
        expect(isCardsTextEntryTarget(editable)).toBe(true)
        expect(isCardsTextEntryTarget(button)).toBe(false)
    })

    it('builds localized help shortcuts from the registry', () => {
        const shortcuts = buildCardsHelpShortcuts(getCardsLocale('zh'), 'MacIntel')

        expect(shortcuts.map((shortcut) => shortcut.id)).toEqual([
            'escape',
            'commandPalette',
            'search',
            'help',
            'tourNext',
            'tourPrevious',
            'toggleDiff',
            'toggleFilter',
            'toggleExport',
            'openPathFinder',
        ])
        expect(shortcuts.map((shortcut) => shortcut.key)).toEqual(['Escape', '⌘ + K', '/', '?', 'ArrowRight', 'ArrowLeft', 'D', 'F', 'E', 'P'])
        expect(shortcuts[1].description).toBe('打开命令面板。')
        expect(shortcuts.find((shortcut) => shortcut.id === 'toggleFilter')?.description).toBe('切换筛选面板。')
    })
})

describe('CardsHelpOverlay shortcuts', () => {
    it('renders shortcut rows from the registry output', () => {
        const locale = getCardsLocale('en')
        render(
            <CardsHelpOverlay
                locale={locale}
                shortcuts={buildCardsHelpShortcuts(locale, 'Linux x86_64')}
                onClose={() => {}}
                onStartOnboarding={() => {}}
            />,
        )

        expect(screen.getByText('Ctrl + K')).toBeTruthy()
        expect(screen.getByText('Open the command palette.')).toBeTruthy()
        expect(screen.getByText('Focus the search box.')).toBeTruthy()
        expect(screen.getByText('Toggle the filter panel.')).toBeTruthy()
    })
})

function keyEvent(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
    return new KeyboardEvent('keydown', { key, ...init })
}

function shortcutEvent(key: string, init: Partial<KeyboardEvent> & { target?: EventTarget | null } = {}) {
    return {
        key,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        ...init,
    }
}
