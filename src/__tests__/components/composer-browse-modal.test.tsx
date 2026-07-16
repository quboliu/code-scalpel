import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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

    it('switches resource kinds from the sidebar and inserts the focused reference', async () => {
        const onPick = vi.fn()
        const onClose = vi.fn()
        const referenceKinds: ReferenceKindConfig[] = [
            {
                kind: 'codeset',
                label: 'Codeset',
                fetch: async () => ({
                    items: [{ id: 'codeset-1', name: 'zod', meta: { sub: 'typescript' } }],
                }),
            },
            {
                kind: 'diagram_set',
                label: 'Diagram set',
                fetch: async () => ({
                    items: [{ id: 'diagram-1', name: '架构图', meta: { engine: 'd2' } }],
                }),
            },
        ]

        render(
            <BrowseModal
                open
                onClose={onClose}
                referenceKinds={referenceKinds}
                onPick={onPick}
                title="Browse references"
                searchPlaceholder="Search..."
                emptyLabel="Empty"
                loadingLabel="Loading"
                previewEmptyLabel="Select an item"
                noPreviewLabel="No preview"
                insertLabel="Insert reference"
                wordsLabel="words"
            />,
        )

        // 列表项先渲染、预览面板晚一个 effect tick，findAllByText 会在首个匹配时就 resolve，
        // 长度断言必须放进 waitFor 的重试语义里，否则并发跑测时偶发只见 1 个。
        await waitFor(() => {
            expect(screen.getAllByText('zod')).toHaveLength(2)
        })
        fireEvent.click(screen.getByRole('button', { name: /Diagram set/i }))

        await screen.findByText('架构图')
        fireEvent.click(screen.getByRole('button', { name: /Insert reference/i }))

        expect(onPick).toHaveBeenCalledWith({
            kind: 'diagram_set',
            id: 'diagram-1',
            label: '架构图',
        })
        expect(onClose).toHaveBeenCalled()
    })
})
