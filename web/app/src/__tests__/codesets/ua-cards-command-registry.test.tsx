import { describe, expect, it, vi } from 'vitest'

import {
    buildCardsCommandActions,
    type CardsCommandActionContext,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsCommandRegistry'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('cardsCommandRegistry', () => {
    it('builds the command palette actions in the existing order', () => {
        const actions = buildCardsCommandActions(context())

        expect(actions.map((action) => action.id)).toEqual([
            'search',
            'filter',
            'path',
            'export',
            'tour',
            'fit-view',
            'overview',
            'view-structural',
            'view-domain',
            'view-knowledge',
            'help',
            'language',
            'theme-dark',
            'theme-light',
            'theme-contrast',
        ])
    })

    it('keeps localized groups, shortcuts, and active theme state in one builder', () => {
        const actions = buildCardsCommandActions(context({ theme: 'light' }))
        const byId = Object.fromEntries(actions.map((action) => [action.id, action]))

        expect(byId.search.group).toBe('工具')
        expect(byId.search.title).toBe('打开搜索 (结构)')
        expect(byId.search.shortcut).toBe('/')
        expect(byId.help.shortcut).toBe('?')
        expect(byId['fit-view'].group).toBe('视图')
        expect(byId.overview.group).toBe('导航')
        expect(byId.tour.group).toBe('导航')
        expect(byId['view-structural'].active).toBe(true)
        expect(byId['view-domain'].active).toBe(false)
        expect(byId['view-knowledge'].active).toBe(false)
        expect(byId.language.group).toBe('偏好')
        expect(byId['theme-dark'].active).toBe(false)
        expect(byId['theme-light'].active).toBe(true)
        expect(byId['theme-contrast'].active).toBe(false)
    })

    it('runs command callbacks through the action definitions', () => {
        const openSearch = vi.fn()
        const openFilter = vi.fn()
        const openPathFinder = vi.fn()
        const openExportMenu = vi.fn()
        const startCurrentTour = vi.fn()
        const fitCurrentView = vi.fn()
        const showOverview = vi.fn()
        const openHelp = vi.fn()
        const onLocaleChange = vi.fn()
        const setTheme = vi.fn()
        const setGraphViewMode = vi.fn()

        const actions = buildCardsCommandActions(context({
            localeCode: 'zh',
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
            setGraphViewMode,
        }))
        const run = (id: string) => actions.find((action) => action.id === id)?.run()

        run('search')
        run('filter')
        run('path')
        run('export')
        run('tour')
        run('fit-view')
        run('overview')
        run('view-domain')
        run('view-knowledge')
        run('help')
        run('language')
        run('theme-contrast')

        expect(openSearch).toHaveBeenCalledTimes(1)
        expect(openFilter).toHaveBeenCalledTimes(1)
        expect(openPathFinder).toHaveBeenCalledTimes(1)
        expect(openExportMenu).toHaveBeenCalledTimes(1)
        expect(startCurrentTour).toHaveBeenCalledTimes(1)
        expect(fitCurrentView).toHaveBeenCalledTimes(1)
        expect(showOverview).toHaveBeenCalledTimes(1)
        expect(setGraphViewMode).toHaveBeenCalledWith('domain')
        expect(setGraphViewMode).toHaveBeenCalledWith('knowledge')
        expect(openHelp).toHaveBeenCalledTimes(1)
        expect(onLocaleChange).toHaveBeenCalledWith('en')
        expect(setTheme).toHaveBeenCalledWith('contrast')
    })
})

function context(overrides: Partial<CardsCommandActionContext> = {}): CardsCommandActionContext {
    return {
        locale: getCardsLocale('zh'),
        localeCode: 'zh',
        theme: 'dark',
        activeView: 'structural',
        setGraphViewMode: vi.fn(),
        openSearch: vi.fn(),
        openFilter: vi.fn(),
        openPathFinder: vi.fn(),
        openExportMenu: vi.fn(),
        startCurrentTour: vi.fn(),
        fitCurrentView: vi.fn(),
        showOverview: vi.fn(),
        openHelp: vi.fn(),
        onLocaleChange: vi.fn(),
        setTheme: vi.fn(),
        ...overrides,
    }
}
