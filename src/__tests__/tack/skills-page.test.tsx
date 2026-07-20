import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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
        t: (key: string) => ({
            'tack.skills.title': 'Skills',
            'tack.skills.loadErrorTitle': 'Failed to load skills',
            'tack.skills.loadErrorDescription': 'The skill list could not be retrieved.',
            'common.retry': 'Retry',
        } as Record<string, string>)[key] ?? key,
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
