import type { ReactNode } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import CodesetGraphLoading from '@/app/(dashboard)/codesets/[id]/graph/loading'
import { GraphLoadingShell, type GraphLoadingVariant } from '@/app/(dashboard)/codesets/[id]/graph/_components/GraphLoadingShell'
import '@/app/(dashboard)/codesets/[id]/graph/page'

const dynamicMocks = vi.hoisted(() => ({ loadings: [] as Array<() => ReactNode> }))

vi.mock('next/dynamic', () => ({
    default: (_loader: unknown, options: { loading: () => ReactNode }) => {
        dynamicMocks.loadings.push(options.loading)
        return () => null
    },
}))

vi.mock('next/navigation', () => ({ useParams: vi.fn(), useSearchParams: vi.fn() }))
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }))
vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => key === 'graph.loadingAriaLabel' ? 'Loading graph view.' : key,
    }),
}))

const variants: GraphLoadingVariant[] = ['shell', 'graph', 'map', 'cards']

afterEach(() => cleanup())

describe('GraphLoadingShell', () => {
    it.each(variants)('renders the %s variant in one accessible full-width shell', (variant) => {
        render(<GraphLoadingShell variant={variant} />)

        const root = screen.getByTestId('codeset-graph-loading')
        expect(root.getAttribute('data-loading-variant')).toBe(variant)
        expect(root.getAttribute('role')).toBe('status')
        expect(root.getAttribute('aria-busy')).toBe('true')
        expect(root.getAttribute('aria-label')).toBe('Loading graph view.')
        expect(root.querySelectorAll('aside')).toHaveLength(0)
        expect(root.innerHTML.includes('grid-cols-[280px_1fr]')).toBe(false)
        expect(root.innerHTML.includes('animate-spin')).toBe(false)
        expect(root.innerHTML.includes('dark-gold')).toBe(false)
        expect(root.innerHTML.includes('bg-gray-950')).toBe(false)

        const animated = Array.from(root.querySelectorAll('[class*="animate-pulse"]'))
        expect(animated.length).toBeGreaterThan(0)
        for (const element of animated) {
            expect(element.classList.contains('motion-safe:animate-pulse')).toBe(true)
            expect(element.classList.contains('animate-pulse')).toBe(false)
        }

        if (variant === 'graph' || variant === 'map') expect(root.querySelector('svg')).not.toBeNull()
        if (variant === 'cards') {
            const cardGrid = Array.from(root.querySelectorAll('div')).find((element) => element.classList.contains('grid-cols-2'))
            expect(cardGrid?.children).toHaveLength(6)
        }
    })

    it('keeps the route-level compatibility test id on the neutral shell', () => {
        render(<CodesetGraphLoading />)

        const root = screen.getByTestId('codeset-graph-loading')
        expect(root.getAttribute('data-loading-variant')).toBe('shell')
        expect(screen.getByRole('status')).not.toBeNull()
    })

    it('maps the three dynamic chunk fallbacks to map, cards, and graph variants', () => {
        expect(dynamicMocks.loadings).toHaveLength(3)

        const renderedVariants = dynamicMocks.loadings.map((loading) => {
            const view = render(<>{loading()}</>)
            const variant = screen.getByTestId('codeset-graph-loading').getAttribute('data-loading-variant')
            view.unmount()
            return variant
        })

        expect(renderedVariants).toEqual(['map', 'cards', 'graph'])
    })
})
