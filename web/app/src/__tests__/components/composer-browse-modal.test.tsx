import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { BrowseModal } from '@/components/composer/BrowseModal'
import type { ReferenceKindConfig } from '@/components/composer'

vi.mock('@/components/graph-renderer', () => ({
    GraphRenderer: ({ engine, source }: { engine: string; source: string }) => (
        <div data-testid="graph-preview" data-engine={engine}>
            {source}
        </div>
    ),
}))

describe('BrowseModal diagram preview', () => {
    it('renders diagram source with GraphRenderer instead of requesting stale thumbnails', async () => {
        const referenceKinds: ReferenceKindConfig[] = [
            {
                kind: 'diagram_set',
                label: 'Diagram set',
                fetch: async () => ({
                    items: [
                        {
                            id: 'diagram-1',
                            name: '未命名图',
                            meta: {
                                engine: 'mermaid',
                                thumbnail: '/diagrams/diagram-1/thumbnail?v=stale',
                                source: 'flowchart TD\nA --> B',
                            },
                        },
                    ],
                }),
            },
        ]

        render(
            <BrowseModal
                open
                onClose={vi.fn()}
                referenceKinds={referenceKinds}
                onPick={vi.fn()}
                title="Browse references"
                searchPlaceholder="Search..."
                emptyLabel="Empty"
                loadingLabel="Loading"
                previewEmptyLabel="Select an item"
                noPreviewLabel="No preview"
                insertLabel="Insert"
                wordsLabel="words"
            />,
        )

        const graphPreview = await screen.findByTestId('graph-preview')
        expect(graphPreview).toBeTruthy()
        expect(graphPreview.getAttribute('data-engine')).toBe('mermaid')
        expect(graphPreview.textContent).toContain('flowchart TD')

        await waitFor(() => {
            expect(document.querySelector('img[alt="未命名图"]')).toBeNull()
        })
    })
})
