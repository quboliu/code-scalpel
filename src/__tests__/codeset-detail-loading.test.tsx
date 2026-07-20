import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CodesetDetailLoading from '@/app/(dashboard)/codesets/[id]/loading'
import ProjectDetailPage from '@/app/(dashboard)/codesets/[id]/page'
import { CodesetDetailLoadingShell } from '@/app/(dashboard)/codesets/[id]/_components/CodesetDetailLoadingShell'

const apiMocks = vi.hoisted(() => ({
    getProject: vi.fn(),
    getProfileCard: vi.fn(),
    rerunTrack: vi.fn(),
}))

vi.mock('@/lib/api', async () => {
    const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api')
    return {
        ...actual,
        api: {
            ...actual.api,
            projects: { ...actual.api.projects, get: apiMocks.getProject },
            space: { ...actual.api.space, profileCard: apiMocks.getProfileCard },
            artifacts: { ...actual.api.artifacts, rerunTrack: apiMocks.rerunTrack },
        },
    }
})

vi.mock('next/navigation', () => ({ useParams: () => ({ id: 'codeset-1' }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => ({
            'projectOverview.loadingAriaLabel': 'Loading codeset details.',
            'projectOverview.notFound': 'Project not found.',
        } as Record<string, string>)[key] ?? key,
    }),
}))

let queryClient: QueryClient | undefined

function renderClientLoadingPage() {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return render(
        <QueryClientProvider client={queryClient}>
            <ProjectDetailPage />
        </QueryClientProvider>,
    )
}

describe('Codeset detail loading shell', () => {
    beforeEach(() => {
        apiMocks.getProject.mockReset().mockImplementation(() => new Promise(() => undefined))
        apiMocks.getProfileCard.mockReset().mockImplementation(() => new Promise(() => undefined))
        apiMocks.rerunTrack.mockReset()
    })

    afterEach(() => {
        cleanup()
        queryClient?.clear()
        queryClient = undefined
    })

    it('matches the desktop three-rail reader and collapses to one base column', () => {
        render(<CodesetDetailLoadingShell />)

        const root = screen.getByTestId('codeset-detail-loading')
        expect(root.getAttribute('role')).toBe('status')
        expect(root.getAttribute('aria-busy')).toBe('true')
        expect(root.getAttribute('aria-label')).toBe('Loading codeset details.')

        const skeleton = root.querySelector('[aria-hidden="true"]')
        if (!(skeleton instanceof HTMLElement)) throw new Error('Missing decorative loading layout')
        expect(skeleton.classList.contains('grid-cols-[minmax(0,1fr)]')).toBe(true)
        expect(skeleton.classList.contains('lg:grid-cols-[260px_minmax(0,1fr)_320px]')).toBe(true)

        const rails = Array.from(skeleton.querySelectorAll('aside'))
        expect(rails).toHaveLength(2)
        for (const rail of rails) {
            expect(rail.classList.contains('hidden')).toBe(true)
            expect(rail.classList.contains('lg:flex')).toBe(true)
        }
        const articleColumn = Array.from(skeleton.querySelectorAll('div')).find((element) => element.classList.contains('max-w-[820px]'))
        expect(articleColumn).not.toBeUndefined()
        expect(root.innerHTML.includes('h-[720px]')).toBe(false)
        expect(root.innerHTML.includes('md:grid-cols-3')).toBe(false)

        const animated = Array.from(root.querySelectorAll('[class*="animate-pulse"]'))
        expect(animated.length).toBeGreaterThan(0)
        for (const element of animated) {
            expect(element.classList.contains('motion-safe:animate-pulse')).toBe(true)
            expect(element.classList.contains('animate-pulse')).toBe(false)
        }
    })

    it('keeps the route-level compatibility test id and accessible status', () => {
        render(<CodesetDetailLoading />)

        expect(screen.getByTestId('codeset-detail-loading').getAttribute('aria-label')).toBe('Loading codeset details.')
        expect(screen.getByRole('status')).not.toBeNull()
    })

    it('renders the exact same shell during the client project query', () => {
        const route = render(<CodesetDetailLoading />)
        const routeMarkup = route.container.innerHTML
        route.unmount()

        const page = renderClientLoadingPage()

        expect(screen.getByTestId('codeset-detail-loading')).not.toBeNull()
        expect(page.container.innerHTML).toBe(routeMarkup)
        expect(apiMocks.getProject).toHaveBeenCalledWith('codeset-1')
    })
})
