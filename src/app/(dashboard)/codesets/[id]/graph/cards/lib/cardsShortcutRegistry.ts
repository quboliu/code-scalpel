import type { CardsLocale } from './locales'

export type CardsShortcutId =
    | 'commandPalette'
    | 'search'
    | 'help'
    | 'escape'
    | 'tourNext'
    | 'tourPrevious'
    | 'toggleDiff'
    | 'toggleFilter'
    | 'toggleExport'
    | 'openPathFinder'
export type CardsShortcutCategory = 'general' | 'navigation' | 'tour' | 'view'

export interface CardsShortcutDefinition {
    id: CardsShortcutId
    key: string
    modifier?: 'primary'
    shiftKey?: boolean
    category: CardsShortcutCategory
    allowInTextEntry?: boolean
    description: (locale: CardsLocale) => string
}

export interface CardsHelpShortcut {
    id: CardsShortcutId
    key: string
    description: string
    category: CardsShortcutCategory
}

export type CardsShortcutEvent = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'> & {
    target?: EventTarget | null
}

export const CARDS_SHORTCUTS: CardsShortcutDefinition[] = [
    {
        id: 'escape',
        key: 'Escape',
        category: 'general',
        allowInTextEntry: true,
        description: (locale) => locale.keyboardShortcuts.escape,
    },
    {
        id: 'commandPalette',
        key: 'k',
        modifier: 'primary',
        category: 'general',
        description: (locale) => locale.keyboardShortcuts.commandPalette,
    },
    {
        id: 'search',
        key: '/',
        category: 'navigation',
        description: (locale) => locale.keyboardShortcuts.focusSearch,
    },
    {
        id: 'help',
        key: '?',
        shiftKey: true,
        category: 'general',
        description: (locale) => locale.keyboardShortcuts.openHelp,
    },
    {
        id: 'tourNext',
        key: 'ArrowRight',
        category: 'tour',
        description: (locale) => locale.keyboardShortcuts.nextTourStep,
    },
    {
        id: 'tourPrevious',
        key: 'ArrowLeft',
        category: 'tour',
        description: (locale) => locale.keyboardShortcuts.previousTourStep,
    },
    {
        id: 'toggleDiff',
        key: 'd',
        category: 'view',
        description: (locale) => locale.keyboardShortcuts.toggleDiff,
    },
    {
        id: 'toggleFilter',
        key: 'f',
        category: 'view',
        description: (locale) => locale.keyboardShortcuts.toggleFilter,
    },
    {
        id: 'toggleExport',
        key: 'e',
        category: 'view',
        description: (locale) => locale.keyboardShortcuts.toggleExport,
    },
    {
        id: 'openPathFinder',
        key: 'p',
        category: 'view',
        description: (locale) => locale.keyboardShortcuts.openPathFinder,
    },
]

export const cardsShortcutById = Object.fromEntries(
    CARDS_SHORTCUTS.map((shortcut) => [shortcut.id, shortcut]),
) as Record<CardsShortcutId, CardsShortcutDefinition>

export function buildCardsHelpShortcuts(locale: CardsLocale, platform = currentPlatform()): CardsHelpShortcut[] {
    return CARDS_SHORTCUTS.map((shortcut) => ({
        id: shortcut.id,
        key: formatCardsShortcut(shortcut, platform),
        description: shortcut.description(locale),
        category: shortcut.category,
    }))
}

export function cardsShortcutMatches(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>, shortcut: CardsShortcutDefinition): boolean {
    if (!shortcutKeyMatches(event, shortcut)) return false
    if (shortcut.modifier === 'primary') {
        if (!event.ctrlKey && !event.metaKey) return false
    } else if (event.ctrlKey || event.metaKey) {
        return false
    }
    return !event.altKey
}

export function resolveCardsShortcut(
    event: CardsShortcutEvent,
    textEntry = isCardsTextEntryTarget(event.target ?? null),
    shortcuts: CardsShortcutDefinition[] = CARDS_SHORTCUTS,
): CardsShortcutId | null {
    const match = shortcuts.find((shortcut) => {
        if (textEntry && !shortcut.allowInTextEntry) return false
        return cardsShortcutMatches(event, shortcut)
    })
    return match?.id ?? null
}

function shortcutKeyMatches(event: Pick<KeyboardEvent, 'key' | 'shiftKey'>, shortcut: CardsShortcutDefinition): boolean {
    const keyMatches = event.key.toLowerCase() === shortcut.key.toLowerCase()
    const shiftedPunctuation = shortcut.shiftKey && shortcut.key.length === 1 && /[^a-zA-Z0-9]/.test(shortcut.key)
    if (shiftedPunctuation) {
        if (keyMatches) return true
        if (shortcut.key === '?' && event.key === '/' && event.shiftKey) return true
        return false
    }
    if (!keyMatches) return false
    return shortcut.shiftKey ? event.shiftKey : !event.shiftKey
}

export function formatCardsShortcut(shortcut: CardsShortcutDefinition, platform = currentPlatform()): string {
    const keys: string[] = []
    if (shortcut.modifier === 'primary') keys.push(isMacPlatform(platform) ? '⌘' : 'Ctrl')
    const shiftedPunctuation = shortcut.key.length === 1 && /[^a-zA-Z0-9]/.test(shortcut.key)
    if (shortcut.shiftKey && !shiftedPunctuation) keys.push('⇧')
    keys.push(shortcut.key.length === 1 ? shortcut.key.toUpperCase() : shortcut.key)
    return keys.join(' + ')
}

export function isCardsTextEntryTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false
    const tag = target.tagName.toLowerCase()
    return tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(target.isContentEditable)
}

function currentPlatform(): string {
    if (typeof navigator === 'undefined') return ''
    const candidate = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform
    return candidate || navigator.platform || ''
}

function isMacPlatform(platform: string): boolean {
    return /mac|iphone|ipad|ipod/i.test(platform)
}
