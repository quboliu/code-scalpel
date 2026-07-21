import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Skill } from '@/lib/api'
import TackSkillsPage from '@/app/(dashboard)/tack/skills/page'

const mocks = vi.hoisted(() => ({ listSkills: vi.fn() }))
const nav = vi.hoisted(() => ({ replace: vi.fn(), search: '' }))

vi.mock('@/lib/api', () => ({ api: { agent: mocks } }))
vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: nav.replace }),
    useSearchParams: () => new URLSearchParams(nav.search),
}))
vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) => {
            const template = (
                {
                    'tack.skills.title': 'Skills',
                    'tack.skills.subtitle': 'Freeform agent capabilities.',
                    'tack.skills.loadErrorTitle': 'Failed to load skills',
                    'tack.skills.loadErrorDescription': 'The skill list could not be retrieved.',
                    'tack.skills.searchAriaLabel': 'Search skills',
                    'tack.skills.searchPlaceholder': 'Search skills…',
                    'tack.skills.searchClear': 'Clear search',
                    'tack.skills.modeHeading': 'Execution mode',
                    'tack.skills.modeAll': 'All',
                    'tack.skills.modeFreeform': 'Freeform',
                    'tack.skills.modeStrategy': 'Strategy',
                    'tack.skills.categoryHeading': 'Category',
                    'tack.skills.categoryAnalysis': 'Analysis',
                    'tack.skills.categoryExploration': 'Exploration',
                    'tack.skills.categoryGeneration': 'Generation',
                    'tack.skills.categoryCustom': 'Custom',
                    'tack.skills.namespaceHeading': 'Namespace',
                    'tack.skills.namespaceDoc': 'Docs',
                    'tack.skills.namespaceCommon': 'Common',
                    'tack.skills.namespaceCode': 'Code',
                    'tack.skills.namespaceDraw': 'Draw',
                    'tack.skills.namespaceSystem': 'System',
                    'tack.skills.sourceHeading': 'Source',
                    'tack.skills.sourceBuiltin': 'Built-in',
                    'tack.skills.sourceUser': 'User',
                    'tack.skills.clearFilters': 'Clear filters ({count})',
                    'tack.skills.countAll': '{count} freeform skills',
                    'tack.skills.countFiltered': '{shown} / {total} freeform skills',
                    'tack.skills.emptyNoneTitle': 'No freeform skills yet',
                    'tack.skills.emptyNoneDescription': 'Freeform skills include built-in and user-created skills.',
                    'tack.skills.emptyFilteredTitle': 'No freeform skills match these filters',
                    'tack.skills.emptyFilteredDescription': 'Adjust search, category, source, or namespace filters.',
                    'tack.skills.typeFreeform': 'Freeform skill',
                    'tack.skills.typeStrategy': 'Strategy workflow',
                    'tack.skills.builtinTag': 'Built-in',
                    'tack.skills.allowedToolsLabel': 'Allowed tools',
                    'tack.skills.allowedToolsHeading': 'Allowed tools ({count})',
                    'tack.skills.allowedToolsNone': 'No allow-list is set; all tools are available.',
                    'tack.skills.allowedToolsInvalid': 'The tool allow-list metadata is invalid and cannot be shown.',
                    'tack.skills.stepsHeading': 'Steps',
                    'tack.skills.stepsInvalid': 'The step metadata is invalid and cannot be shown.',
                    'tack.skills.promptHeading': 'Role prompt',
                    'tack.skills.promptAriaLabel': 'Role prompt for {name}',
                    'tack.skills.detailsToggle': 'Details',
                    'tack.skills.detailsRegion': 'Details for {name}',
                    'tack.skills.allTools': 'all',
                    'common.retry': 'Retry',
                } as Record<string, string>
            )[key] ?? key
            return template.replace(/\{(\w+)\}/g, (_, name) => String(vars?.[name] ?? `{${name}}`))
        },
    }),
}))

function makeSkill(overrides: Partial<Skill>): Skill {
    return {
        name: 'Skill',
        slug: 'skill',
        description: '',
        category: 'analysis',
        namespace: 'common',
        owner_id: 'user-1',
        execution_mode: 'freeform',
        allowed_tools: '[]',
        steps: '[]',
        prompt: '',
        status: 'active',
        ...overrides,
    } as unknown as Skill
}

const FREEFORM = makeSkill({ name: 'Alpha Freeform', slug: 'alpha-freeform', execution_mode: 'freeform' })
const STRATEGY = makeSkill({ name: 'Beta Strategy', slug: 'beta-strategy', execution_mode: 'strategy' })
const BUILTIN = makeSkill({ name: 'Gamma Builtin', slug: 'gamma-builtin', owner_id: '', category: 'generation' })

function renderPage(search = '') {
    nav.search = search
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return {
        queryClient,
        ...render(
            <QueryClientProvider client={queryClient}>
                <TackSkillsPage />
            </QueryClientProvider>,
        ),
    }
}

beforeEach(() => {
    nav.replace.mockReset()
    mocks.listSkills.mockReset().mockResolvedValue({ skills: [FREEFORM, STRATEGY] })
})
afterEach(() => cleanup())

describe('TackSkillsPage query states', () => {
    it('shows a retryable error instead of a false empty state', async () => {
        mocks.listSkills.mockReset().mockRejectedValueOnce(new Error('skills exploded')).mockResolvedValueOnce({ skills: [] })
        const { queryClient } = renderPage()

        expect(await screen.findByRole('alert')).not.toBeNull()
        expect(screen.getByText('Failed to load skills')).not.toBeNull()
        expect(screen.queryByText('No freeform skills yet')).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        await waitFor(() => expect(mocks.listSkills).toHaveBeenCalledTimes(2))
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
        queryClient.clear()
    })

    it('renders the loading state without an error or a false empty state', () => {
        mocks.listSkills.mockReset().mockReturnValue(new Promise(() => {}))
        renderPage()
        expect(screen.queryByRole('alert')).toBeNull()
        expect(screen.queryByText('No freeform skills yet')).toBeNull()
        expect(screen.getByText('Skills')).not.toBeNull()
    })
})

describe('TackSkillsPage mode single source of truth', () => {
    it('defaults to all when mode is missing, showing both freeform and strategy skills', async () => {
        renderPage()
        expect(await screen.findByText('Alpha Freeform')).not.toBeNull()
        expect(screen.getByText('Beta Strategy')).not.toBeNull()
        expect(screen.getByRole('button', { name: /^All/ }).getAttribute('aria-pressed')).toBe('true')
    })

    it('falls back to all for an illegal mode value', async () => {
        renderPage('mode=bogus')
        expect(await screen.findByText('Alpha Freeform')).not.toBeNull()
        expect(screen.getByText('Beta Strategy')).not.toBeNull()
        expect(screen.getByRole('button', { name: /^All/ }).getAttribute('aria-pressed')).toBe('true')
    })

    it('shows only freeform skills with ?mode=freeform', async () => {
        renderPage('mode=freeform')
        expect(await screen.findByText('Alpha Freeform')).not.toBeNull()
        expect(screen.queryByText('Beta Strategy')).toBeNull()
        expect(screen.getByRole('button', { name: /^Freeform/ }).getAttribute('aria-pressed')).toBe('true')
    })

    it('shows only strategy skills with ?mode=strategy', async () => {
        renderPage('mode=strategy')
        expect(await screen.findByText('Beta Strategy')).not.toBeNull()
        expect(screen.queryByText('Alpha Freeform')).toBeNull()
        expect(screen.getByRole('button', { name: /^Strategy/ }).getAttribute('aria-pressed')).toBe('true')
    })

    it('clicking the strategy pill only calls router.replace with mode=strategy, preserving other params', async () => {
        renderPage('foo=bar&mode=freeform')
        await screen.findByText('Alpha Freeform')
        fireEvent.click(screen.getByRole('button', { name: /^Strategy/ }))
        expect(nav.replace).toHaveBeenCalledTimes(1)
        expect(nav.replace).toHaveBeenCalledWith('/tack/skills?foo=bar&mode=strategy', { scroll: false })
    })

    it('clicking the freeform pill replaces the URL with mode=freeform', async () => {
        renderPage()
        await screen.findByText('Alpha Freeform')
        fireEvent.click(screen.getByRole('button', { name: /^Freeform/ }))
        expect(nav.replace).toHaveBeenCalledWith('/tack/skills?mode=freeform', { scroll: false })
    })

    it('clicking the all pill removes the mode param but preserves other params', async () => {
        renderPage('foo=bar&mode=strategy')
        await screen.findByText('Beta Strategy')
        fireEvent.click(screen.getByRole('button', { name: /^All/ }))
        expect(nav.replace).toHaveBeenCalledWith('/tack/skills?foo=bar', { scroll: false })
    })

    it('clicking the all pill navigates to the bare path when mode was the only param', async () => {
        renderPage('mode=strategy')
        await screen.findByText('Beta Strategy')
        fireEvent.click(screen.getByRole('button', { name: /^All/ }))
        expect(nav.replace).toHaveBeenCalledWith('/tack/skills', { scroll: false })
    })

    it('does not auto-replace after render for an illegal mode (derivation only, no sync effect)', async () => {
        renderPage('mode=bogus')
        await screen.findByText('Alpha Freeform')
        expect(nav.replace).not.toHaveBeenCalled()
    })
})

describe('TackSkillsPage source facet (owner_id)', () => {
    it('filters builtin vs user skills and cancels on a repeated click', async () => {
        mocks.listSkills.mockResolvedValue({ skills: [FREEFORM, BUILTIN] })
        renderPage()
        await screen.findByText('Alpha Freeform')

        const builtinPill = screen.getByRole('button', { name: /^Built-in/ })
        expect(builtinPill.textContent).toContain('1')
        expect(screen.getByRole('button', { name: /^User/ }).textContent).toContain('1')

        fireEvent.click(builtinPill)
        expect(builtinPill.getAttribute('aria-pressed')).toBe('true')
        expect(screen.getByText('Gamma Builtin')).not.toBeNull()
        expect(screen.queryByText('Alpha Freeform')).toBeNull()

        fireEvent.click(builtinPill)
        expect(builtinPill.getAttribute('aria-pressed')).toBe('false')
        expect(screen.getByText('Alpha Freeform')).not.toBeNull()
        expect(screen.getByText('Gamma Builtin')).not.toBeNull()
    })

    it('intersects with category filters and is reset by clear filters', async () => {
        mocks.listSkills.mockResolvedValue({ skills: [FREEFORM, BUILTIN] })
        renderPage()
        await screen.findByText('Alpha Freeform')

        fireEvent.click(screen.getByRole('button', { name: /^Built-in/ }))
        fireEvent.click(screen.getByRole('button', { name: /^Analysis/ }))
        // builtin(generation) ∩ analysis = ∅ —— 交集过滤，不并集。
        expect(screen.getByText('No freeform skills match these filters')).not.toBeNull()

        fireEvent.click(screen.getByRole('button', { name: /^Clear filters \(2\)/ }))
        expect(screen.getByText('Alpha Freeform')).not.toBeNull()
        expect(screen.getByText('Gamma Builtin')).not.toBeNull()
    })

    it('does not render a zero-count source pill', async () => {
        renderPage()
        await screen.findByText('Alpha Freeform')
        expect(screen.queryByRole('button', { name: /^Built-in/ })).toBeNull()
        expect(screen.getByRole('button', { name: /^User/ }).textContent).toContain('2')
    })

    it('counts reflect the current mode dataset', async () => {
        mocks.listSkills.mockResolvedValue({ skills: [FREEFORM, STRATEGY, BUILTIN] })
        renderPage('mode=freeform')
        await screen.findByText('Alpha Freeform')
        // mode=freeform 数据集为 Alpha(user) + Gamma(builtin)。
        expect(screen.getByRole('button', { name: /^Built-in/ }).textContent).toContain('1')
        expect(screen.getByRole('button', { name: /^User/ }).textContent).toContain('1')
    })
})

describe('TackSkillsPage details disclosure accessibility', () => {
    it('wires aria-expanded/aria-controls to a named region inside the card, with a focusable pre', async () => {
        mocks.listSkills.mockResolvedValue({
            skills: [makeSkill({ name: 'Alpha Freeform', slug: 'alpha-freeform', prompt: 'Line one\nLine two', allowed_tools: '["read_file"]' })],
        })
        renderPage()
        await screen.findByText('Alpha Freeform')

        const card = screen.getByRole('article')
        const toggle = within(card).getByRole('button', { name: 'Details' })
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        expect(toggle.getAttribute('aria-controls')).toBeNull()

        fireEvent.click(toggle)
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
        const region = within(card).getByRole('region', { name: 'Details for Alpha Freeform' })
        expect(toggle.getAttribute('aria-controls')).toBe(region.id)
        expect(region.id).toBe('skill-alpha-freeform-details')

        // 详情（含工具 Tag）渲染在同一张 <article> 内，不再有卡片外的并列面板。
        expect(within(region).getByText('read_file')).not.toBeNull()

        const pre = within(region).getByLabelText('Role prompt for Alpha Freeform')
        expect(pre.tagName).toBe('PRE')
        expect(pre.tabIndex).toBe(0)
        expect(pre.textContent).toContain('Line one')
        expect(pre.textContent).toContain('Line two')

        fireEvent.click(toggle)
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        expect(toggle.getAttribute('aria-controls')).toBeNull()
        expect(screen.queryByRole('region')).toBeNull()
    })
})

describe('TackSkillsPage malformed metadata honesty', () => {
    it('flags malformed allowed_tools instead of pretending all tools are available', async () => {
        mocks.listSkills.mockResolvedValue({
            skills: [makeSkill({ name: 'Broken Tools', slug: 'broken-tools', allowed_tools: '{not json' })],
        })
        renderPage()
        await screen.findByText('Broken Tools')
        fireEvent.click(screen.getByRole('button', { name: 'Details' }))

        const status = screen.getByRole('status')
        expect(status.textContent).toBe('The tool allow-list metadata is invalid and cannot be shown.')
        expect(screen.queryByText('No allow-list is set; all tools are available.')).toBeNull()
        // footer 计数位也不允许伪装成 all。
        expect(screen.queryByText('all')).toBeNull()
    })

    it('keeps the all-tools semantics only for a valid empty allow-list', async () => {
        mocks.listSkills.mockResolvedValue({
            skills: [makeSkill({ name: 'Open Tools', slug: 'open-tools', allowed_tools: '[]' })],
        })
        renderPage()
        await screen.findByText('Open Tools')
        fireEvent.click(screen.getByRole('button', { name: 'Details' }))

        expect(screen.getByText('No allow-list is set; all tools are available.')).not.toBeNull()
        expect(screen.queryByRole('status')).toBeNull()
    })

    it('flags invalid strategy steps metadata instead of pretending zero steps', async () => {
        mocks.listSkills.mockResolvedValue({
            skills: [makeSkill({ name: 'Broken Steps', slug: 'broken-steps', execution_mode: 'strategy', steps: '{"not":"an array"}' })],
        })
        renderPage()
        await screen.findByText('Broken Steps')
        fireEvent.click(screen.getByRole('button', { name: 'Details' }))

        const status = screen.getByRole('status')
        expect(status.textContent).toBe('The step metadata is invalid and cannot be shown.')
        expect(screen.queryByRole('list')).toBeNull()
    })

    it('renders valid steps and omits the section entirely for a valid empty list', async () => {
        mocks.listSkills.mockResolvedValue({
            skills: [
                makeSkill({ name: 'Has Steps', slug: 'has-steps', execution_mode: 'strategy', steps: '["do x","do y"]' }),
                makeSkill({ name: 'No Steps', slug: 'no-steps', execution_mode: 'strategy', steps: '[]' }),
            ],
        })
        renderPage()
        await screen.findByText('Has Steps')

        const cards = screen.getAllByRole('article')
        fireEvent.click(within(cards[0]).getByRole('button', { name: 'Details' }))
        const items = within(cards[0]).getAllByRole('listitem')
        expect(items.map((item) => item.textContent)).toEqual(['1.do x', '2.do y'])

        fireEvent.click(within(cards[1]).getByRole('button', { name: 'Details' }))
        // 合法空步骤：不渲染步骤区，也不出现降级说明。
        expect(within(cards[1]).queryByText('Steps')).toBeNull()
        expect(within(cards[1]).queryByRole('status')).toBeNull()
    })
})

describe('TackSkillsPage SearchInput', () => {
    it('filters case-insensitively and restores immediately via the clear button', async () => {
        renderPage()
        await screen.findByText('Alpha Freeform')

        const box = screen.getByRole('searchbox', { name: 'Search skills' })
        fireEvent.change(box, { target: { value: 'ALPHA' } })
        expect(screen.getByText('Alpha Freeform')).not.toBeNull()
        expect(screen.queryByText('Beta Strategy')).toBeNull()

        fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
        expect(screen.getByText('Alpha Freeform')).not.toBeNull()
        expect(screen.getByText('Beta Strategy')).not.toBeNull()
    })
})

describe('TackSkillsPage existing filter semantics', () => {
    it('filters by category pill and restores on toggle off', async () => {
        renderPage()
        await screen.findByText('Alpha Freeform')

        const analysisPill = screen.getByRole('button', { name: /^Analysis/ })
        expect(analysisPill.textContent).toContain('2')
        fireEvent.click(analysisPill)
        expect(analysisPill.getAttribute('aria-pressed')).toBe('true')
        expect(screen.getByText('Alpha Freeform')).not.toBeNull()

        const generationPill = screen.queryByRole('button', { name: /^Generation/ })
        expect(generationPill).toBeNull()

        fireEvent.click(analysisPill)
        expect(analysisPill.getAttribute('aria-pressed')).toBe('false')
        expect(screen.getByText('Beta Strategy')).not.toBeNull()
    })
})
