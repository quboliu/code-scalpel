import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CardsCodeViewer } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsCodeViewer'
import type { CardsFile, CardsSymbol } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

const contentMock = vi.fn()

vi.mock('@/lib/api', () => ({
    api: {
        files: {
            content: (...args: unknown[]) => contentMock(...args),
        },
    },
}))

describe('CardsCodeViewer component', () => {
    it('renders source through the UA prism highlighter while keeping line metadata', async () => {
        contentMock.mockResolvedValueOnce({
            name: 'context.ts',
            extension: '.ts',
            path: 'pkg/rag/context.ts',
            content: 'export function Analyze() {\n  return true\n}',
            encoding: 'utf-8',
            size: 44,
            line_count: 3,
            truncated: false,
            is_binary: false,
        })

        renderCodeViewer()

        await waitFor(() => expect(screen.getByTestId('ua-cards-code-highlighted-source')).toBeTruthy())

        expect(screen.getByTestId('ua-cards-code-viewer').textContent).toContain('typescript')
        expect(screen.getByTestId('ua-cards-code-viewer').textContent).toContain('3 行')
        expect(screen.getByTestId('ua-cards-code-viewer').textContent).toContain('44 B')
        expect(screen.getByText('export')).toBeTruthy()
    })
})

function renderCodeViewer() {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: {
                retry: false,
            },
        },
    })
    const file: CardsFile = {
        id: 'pkg/rag/context.ts',
        nodeId: 'file:pkg/rag/context.ts',
        name: 'context.ts',
        packageId: 'pkg/rag',
        color: '#d4a574',
        loc: 3,
        symbolCount: 1,
        renderedSymbolCount: 1,
        hiddenSymbolCount: 0,
        symbols: [],
    }
    const symbol: CardsSymbol = {
        id: 'sym:Analyze',
        nodeId: 'sym:sym:Analyze',
        fileId: file.id,
        name: 'Analyze',
        kind: 'Function',
        loc: 3,
        degree: 1,
        startLine: 1,
        endLine: 2,
        rendered: true,
        incoming: [],
        outgoing: [],
    }
    return render(
        <QueryClientProvider client={queryClient}>
            <CardsCodeViewer
                projectId="project-1"
                selection={{ kind: 'symbol', symbol, file }}
                locale={getCardsLocale('zh')}
                onClose={vi.fn()}
            />
        </QueryClientProvider>,
    )
}
