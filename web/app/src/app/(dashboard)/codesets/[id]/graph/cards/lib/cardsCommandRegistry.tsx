import { BookOpen, Contrast, Download, Filter, HelpCircle, Home, Languages, Maximize2, Moon, Network, PlayCircle, Route, Search, Sun, Workflow } from 'lucide-react'
import type { ReactNode } from 'react'

import type { CardsLocale, CardsLocaleCode } from './locales'
import { cardsShortcutById, formatCardsShortcut } from './cardsShortcutRegistry'
import type { CardsGraphViewMode } from './cardsViewTypes'

export type CardsCommandActionId =
    | 'search'
    | 'filter'
    | 'path'
    | 'export'
    | 'tour'
    | 'fit-view'
    | 'overview'
    | 'view-structural'
    | 'view-domain'
    | 'view-knowledge'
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
    activeView: CardsGraphViewMode
    setGraphViewMode: (mode: CardsGraphViewMode) => void
    openSearch: () => void
    openFilter: () => void
    openPathFinder: () => void
    openExportMenu: () => void
    startCurrentTour: () => void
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
    activeView,
    setGraphViewMode,
    openSearch,
    openFilter,
    openPathFinder,
    openExportMenu,
    startCurrentTour,
    fitCurrentView,
    showOverview,
    openHelp,
    onLocaleChange,
    setTheme,
}: CardsCommandActionContext): CardsCommandPaletteAction[] {
    const groups = locale.commandPalette.groups
    const activeViewLabel = cardsCommandViewLabel(locale, activeView)
    return [
        {
            id: 'search',
            group: groups.tools,
            title: cardsSourceAwareTitle(locale.commandPalette.actions.searchTitle, activeViewLabel),
            description: cardsSourceAwareDescription(localeCode, locale.commandPalette.actions.searchDescription, activeViewLabel),
            icon: <Search />,
            shortcut: formatCardsShortcut(cardsShortcutById.search),
            keywords: ['find', 'query', 'search', activeView, activeViewLabel],
            run: openSearch,
        },
        {
            id: 'filter',
            group: groups.tools,
            title: cardsSourceAwareTitle(locale.commandPalette.actions.filterTitle, activeViewLabel),
            description: cardsSourceAwareDescription(localeCode, locale.commandPalette.actions.filterDescription, activeViewLabel),
            icon: <Filter />,
            shortcut: formatCardsShortcut(cardsShortcutById.toggleFilter),
            keywords: ['node', 'edge', 'kind', 'type', activeView, activeViewLabel],
            run: openFilter,
        },
        {
            id: 'path',
            group: groups.tools,
            title: cardsSourceAwareTitle(locale.commandPalette.actions.pathTitle, activeViewLabel),
            description: cardsSourceAwareDescription(localeCode, locale.commandPalette.actions.pathDescription, activeViewLabel),
            icon: <Route />,
            shortcut: formatCardsShortcut(cardsShortcutById.openPathFinder),
            keywords: ['route', 'relationship', 'shortest', activeView, activeViewLabel],
            run: openPathFinder,
        },
        {
            id: 'export',
            group: groups.tools,
            title: cardsSourceAwareTitle(locale.commandPalette.actions.exportTitle, activeViewLabel),
            description: cardsSourceAwareDescription(localeCode, locale.commandPalette.actions.exportDescription, activeViewLabel),
            icon: <Download />,
            shortcut: formatCardsShortcut(cardsShortcutById.toggleExport),
            keywords: ['json', 'csv', 'download', activeView, activeViewLabel],
            run: openExportMenu,
        },
        {
            id: 'tour',
            group: groups.navigation,
            title: cardsTourTitle(localeCode, activeViewLabel),
            description: cardsTourDescription(localeCode, activeViewLabel),
            icon: <PlayCircle />,
            keywords: ['guide', 'tour', 'walkthrough', activeView, activeViewLabel],
            run: startCurrentTour,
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
            id: 'view-structural',
            group: groups.view,
            title: cardsViewSwitchTitle(localeCode, locale.common.structural),
            description: cardsViewSwitchDescription(localeCode, locale.common.structural),
            icon: <Network />,
            active: activeView === 'structural',
            keywords: ['view', 'mode', 'graph', 'structural', locale.common.structural],
            run: () => setGraphViewMode('structural'),
        },
        {
            id: 'view-domain',
            group: groups.view,
            title: cardsViewSwitchTitle(localeCode, locale.common.domain),
            description: cardsViewSwitchDescription(localeCode, locale.common.domain),
            icon: <Workflow />,
            active: activeView === 'domain',
            keywords: ['view', 'mode', 'domain', 'flow', locale.common.domain],
            run: () => setGraphViewMode('domain'),
        },
        {
            id: 'view-knowledge',
            group: groups.view,
            title: cardsViewSwitchTitle(localeCode, locale.common.knowledge),
            description: cardsViewSwitchDescription(localeCode, locale.common.knowledge),
            icon: <BookOpen />,
            active: activeView === 'knowledge',
            keywords: ['view', 'mode', 'knowledge', 'article', locale.common.knowledge],
            run: () => setGraphViewMode('knowledge'),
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

function cardsCommandViewLabel(locale: CardsLocale, mode: CardsGraphViewMode): string {
    if (mode === 'domain') return locale.common.domain
    if (mode === 'knowledge') return locale.common.knowledge
    return locale.common.structural
}

function cardsSourceAwareTitle(title: string, sourceLabel: string): string {
    return `${title} (${sourceLabel})`
}

function cardsSourceAwareDescription(localeCode: CardsLocaleCode, description: string, sourceLabel: string): string {
    if (localeCode === 'zh') return `${description} 当前 source：${sourceLabel}。`
    return `${description} Current source: ${sourceLabel}.`
}

function cardsViewSwitchTitle(localeCode: CardsLocaleCode, viewLabel: string): string {
    return localeCode === 'zh' ? `切换到${viewLabel}视图` : `Switch to ${viewLabel} view`
}

function cardsViewSwitchDescription(localeCode: CardsLocaleCode, viewLabel: string): string {
    return localeCode === 'zh'
        ? `把 Cards 主画布切换到${viewLabel} source。`
        : `Switch the Cards canvas to the ${viewLabel} source.`
}

function cardsTourTitle(localeCode: CardsLocaleCode, sourceLabel: string): string {
    return localeCode === 'zh' ? `开始${sourceLabel}导览` : `Start ${sourceLabel} tour`
}

function cardsTourDescription(localeCode: CardsLocaleCode, sourceLabel: string): string {
    return localeCode === 'zh'
        ? `从当前 ${sourceLabel} source 的第一步开始导览。`
        : `Start the guided tour from the current ${sourceLabel} source.`
}
