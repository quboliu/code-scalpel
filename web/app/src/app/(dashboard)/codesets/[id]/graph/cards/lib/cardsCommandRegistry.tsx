import { Contrast, Download, Filter, HelpCircle, Home, Languages, Maximize2, Moon, Route, Search, Sun } from 'lucide-react'
import type { ReactNode } from 'react'

import type { CardsLocale, CardsLocaleCode } from './locales'
import { cardsShortcutById, formatCardsShortcut } from './cardsShortcutRegistry'

export type CardsCommandActionId =
    | 'search'
    | 'filter'
    | 'path'
    | 'export'
    | 'fit-view'
    | 'overview'
    | 'help'
    | 'language'
    | 'theme-dark'
    | 'theme-light'
    | 'theme-contrast'

export type CardsCommandTheme = 'dark' | 'light' | 'contrast'

export interface CardsCommandPaletteAction {
    id: CardsCommandActionId
    group: string
    title: string
    description: string
    icon: ReactNode
    shortcut?: string
    active?: boolean
    keywords?: string[]
    run: () => void
}

export interface CardsCommandActionContext {
    locale: CardsLocale
    localeCode: CardsLocaleCode
    theme: CardsCommandTheme
    openSearch: () => void
    openFilter: () => void
    openPathFinder: () => void
    openExportMenu: () => void
    fitCurrentView: () => void
    showOverview: () => void
    openHelp: () => void
    onLocaleChange: (localeCode: CardsLocaleCode) => void
    setTheme: (theme: CardsCommandTheme) => void
}

export function buildCardsCommandActions({
    locale,
    localeCode,
    theme,
    openSearch,
    openFilter,
    openPathFinder,
    openExportMenu,
    fitCurrentView,
    showOverview,
    openHelp,
    onLocaleChange,
    setTheme,
}: CardsCommandActionContext): CardsCommandPaletteAction[] {
    const groups = locale.commandPalette.groups
    return [
        {
            id: 'search',
            group: groups.tools,
            title: locale.commandPalette.actions.searchTitle,
            description: locale.commandPalette.actions.searchDescription,
            icon: <Search />,
            shortcut: formatCardsShortcut(cardsShortcutById.search),
            keywords: ['find', 'query', 'search'],
            run: openSearch,
        },
        {
            id: 'filter',
            group: groups.tools,
            title: locale.commandPalette.actions.filterTitle,
            description: locale.commandPalette.actions.filterDescription,
            icon: <Filter />,
            shortcut: formatCardsShortcut(cardsShortcutById.toggleFilter),
            keywords: ['node', 'edge', 'kind', 'type'],
            run: openFilter,
        },
        {
            id: 'path',
            group: groups.tools,
            title: locale.commandPalette.actions.pathTitle,
            description: locale.commandPalette.actions.pathDescription,
            icon: <Route />,
            shortcut: formatCardsShortcut(cardsShortcutById.openPathFinder),
            keywords: ['route', 'relationship', 'shortest'],
            run: openPathFinder,
        },
        {
            id: 'export',
            group: groups.tools,
            title: locale.commandPalette.actions.exportTitle,
            description: locale.commandPalette.actions.exportDescription,
            icon: <Download />,
            shortcut: formatCardsShortcut(cardsShortcutById.toggleExport),
            keywords: ['json', 'csv', 'download'],
            run: openExportMenu,
        },
        {
            id: 'fit-view',
            group: groups.view,
            title: locale.commandPalette.actions.fitTitle,
            description: locale.commandPalette.actions.fitDescription,
            icon: <Maximize2 />,
            keywords: ['zoom', 'viewport', 'canvas'],
            run: fitCurrentView,
        },
        {
            id: 'overview',
            group: groups.navigation,
            title: locale.commandPalette.actions.overviewTitle,
            description: locale.commandPalette.actions.overviewDescription,
            icon: <Home />,
            keywords: ['home', 'project', 'root'],
            run: showOverview,
        },
        {
            id: 'help',
            group: groups.tools,
            title: locale.commandPalette.actions.helpTitle,
            description: locale.commandPalette.actions.helpDescription,
            icon: <HelpCircle />,
            shortcut: formatCardsShortcut(cardsShortcutById.help),
            keywords: ['shortcuts', 'guide', 'tour'],
            run: openHelp,
        },
        {
            id: 'language',
            group: groups.preferences,
            title: locale.commandPalette.actions.languageTitle,
            description: locale.commandPalette.actions.languageDescription,
            icon: <Languages />,
            keywords: ['locale', 'i18n', '中文', 'english'],
            run: () => onLocaleChange(localeCode === 'zh' ? 'en' : 'zh'),
        },
        {
            id: 'theme-dark',
            group: groups.preferences,
            title: locale.commandPalette.actions.themeDarkTitle,
            description: locale.themeMenu.darkDescription,
            icon: <Moon />,
            active: theme === 'dark',
            keywords: ['theme', 'dark'],
            run: () => setTheme('dark'),
        },
        {
            id: 'theme-light',
            group: groups.preferences,
            title: locale.commandPalette.actions.themeLightTitle,
            description: locale.themeMenu.lightDescription,
            icon: <Sun />,
            active: theme === 'light',
            keywords: ['theme', 'light'],
            run: () => setTheme('light'),
        },
        {
            id: 'theme-contrast',
            group: groups.preferences,
            title: locale.commandPalette.actions.themeContrastTitle,
            description: locale.themeMenu.contrastDescription,
            icon: <Contrast />,
            active: theme === 'contrast',
            keywords: ['theme', 'contrast'],
            run: () => setTheme('contrast'),
        },
    ]
}
