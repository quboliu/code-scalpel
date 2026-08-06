import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ReferenceTray } from '@/components/composer/ReferenceTray'
import type { ComposerReference, ReferenceKindConfig } from '@/components/composer'

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({ t: () => '移除引用' }),
}))

describe('ReferenceTray', () => {
    it('renders selected reference chips through shared kind presentation and removes by reference', () => {
        const references: ComposerReference[] = [
            { kind: 'codeset', id: 'codeset-1', label: 'zod' },
            { kind: 'file', id: 'src/index.ts' },
            {
                kind: 'asset',
                assetKind: 'document',
                id: 'document-1',
                label: '根因分析',
                paradigmCount: 3,
            },
        ]
        const referenceKinds: ReferenceKindConfig[] = [
            {
                kind: 'codeset',
                label: 'Codeset',
                icon: <span data-testid="codeset-icon" />,
                fetch: async () => ({ items: [] }),
            },
            {
                kind: 'asset',
                label: 'Asset',
                fetch: async () => ({ items: [] }),
                formatReferenceSubtitle: (reference) =>
                    reference.kind === 'asset' ? `combined ${reference.paradigmCount}` : undefined,
            },
        ]
        const onRemove = vi.fn()

        const { container } = render(
            <ReferenceTray references={references} referenceKinds={referenceKinds} onRemove={onRemove} />,
        )

        expect(screen.getByText('zod')).toBeTruthy()
        expect(screen.getByTitle('src/index.ts')).toBeTruthy()
        expect(screen.getByTestId('codeset-icon')).toBeTruthy()
        expect(screen.getByText('zod').closest('.inline-flex')?.className).toContain('sky')
        expect(screen.getByTitle('src/index.ts').closest('.inline-flex')?.className).toContain('slate')
        expect(screen.getByText('combined 3')).toBeTruthy()
        expect(container.querySelector('svg.h-3.w-3')).toBeTruthy()

        fireEvent.click(screen.getAllByLabelText('移除引用')[0])
        expect(onRemove).toHaveBeenCalledWith(references[0])
    })
})
