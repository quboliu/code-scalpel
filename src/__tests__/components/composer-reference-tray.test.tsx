import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ReferenceTray } from '@/components/composer/ReferenceTray'
import type { ComposerReference, ReferenceKindConfig } from '@/components/composer'

describe('ReferenceTray', () => {
    it('renders selected reference chips through shared kind presentation and removes by reference', () => {
        const references: ComposerReference[] = [
            { kind: 'codeset', id: 'codeset-1', label: 'zod' },
            { kind: 'file', id: 'src/index.ts' },
        ]
        const referenceKinds: ReferenceKindConfig[] = [
            {
                kind: 'codeset',
                label: 'Codeset',
                icon: <span data-testid="codeset-icon" />,
                fetch: async () => ({ items: [] }),
            },
        ]
        const onRemove = vi.fn()

        const { container } = render(
            <ReferenceTray references={references} referenceKinds={referenceKinds} onRemove={onRemove} />,
        )

        expect(screen.getByText('zod')).toBeTruthy()
        expect(screen.getByTitle('src/index.ts')).toBeTruthy()
        expect(screen.getByTestId('codeset-icon')).toBeTruthy()
        expect(screen.getByText('zod').parentElement?.className).toContain('sky')
        expect(screen.getByTitle('src/index.ts').parentElement?.className).toContain('slate')
        expect(container.querySelector('svg.h-3.w-3')).toBeTruthy()

        fireEvent.click(screen.getAllByLabelText('移除引用')[0])
        expect(onRemove).toHaveBeenCalledWith(references[0])
    })
})
