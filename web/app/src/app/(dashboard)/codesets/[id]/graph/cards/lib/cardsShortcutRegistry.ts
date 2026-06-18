import type { CardsLocale } from './locales'

export type CardsShortcutId = 'commandPalette' | 'search' | 'help' | 'escape'
export type CardsShortcutCategory = 'general' | 'navigation'

export interface CardsShortcutDefinition {
    id: CardsShortcutId
    key: string
    modifier?: 'primary'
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
        category: 'general',
        description: (locale) => locale.keyboardShortcuts.openHelp,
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

export function cardsShortcutMatches(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>, shortcut: CardsShortcutDefinition): boolean {
    if (event.key.toLowerCase() !== shortcut.key.toLowerCase()) return false
    if (shortcut.modifier === 'primary') {
        if (!event.ctrlKey && !event.metaKey) return false
    } else if (event.ctrlKey || event.metaKey) {
        return false
    }
    return !event.altKey
}

export function formatCardsShortcut(shortcut: CardsShortcutDefinition, platform = currentPlatform()): string {
    const keys: string[] = []
    if (shortcut.modifier === 'primary') keys.push(isMacPlatform(platform) ? '⌘' : 'Ctrl')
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
