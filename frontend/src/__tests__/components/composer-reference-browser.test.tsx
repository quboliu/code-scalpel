import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ReferenceBrowserModal } from '@/components/composer'
import type { ReferenceBrowserConfig } from '@/components/composer'

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) => {
            const labels: Record<string, string> = {
                'composer.paradigmPicker.title': 'Choose references',
                'composer.paradigmPicker.search': 'Search references',
                'composer.paradigmPicker.close': 'Close picker',
                'composer.paradigmPicker.emptyParadigms': 'No paradigms',
                'composer.paradigmPicker.emptyAssets': 'No assets',
                'composer.paradigmPicker.select': 'Use reference',
                'composer.loading': 'Loading',
                'paradigms.targetKind.document': 'Document',
            }
            if (key === 'composer.paradigmPicker.assetCount') return `✦${vars?.count} paradigms`
            return labels[key] ?? key
        },
    }),
}))

describe('S4b ReferenceBrowserModal', () => {
    it('renders two opt-in tabs and returns the structured asset reference', async () => {
        const onPick = vi.fn()
        const browser: ReferenceBrowserConfig = {
            referenceKinds: [
                {
                    kind: 'paradigm',
                    label: 'Paradigm',
                    browseLabel: 'Paradigms',
                    fetch: async () => ({ items: [] }),
                },
                {
                    kind: 'asset',
                    label: 'Asset',
                    browseLabel: 'Assets',
                    fetch: async () => ({
                        items: [{
                            id: 'document-1',
                            name: 'Root cause report',
                            reference: {
                                kind: 'asset',
                                assetKind: 'document',
                                id: 'document-1',
                                label: 'Root cause report',
                                paradigmCount: 2,
                            },
                        }],
                    }),
                },
            ],
        }

        render(
            <ReferenceBrowserModal
                open
                onClose={vi.fn()}
                browser={browser}
                onPick={onPick}
            />,
        )

        expect(screen.getByRole('tab', { name: 'Paradigms' })).toBeTruthy()
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Assets' }), {
            button: 0,
            ctrlKey: false,
        })
        fireEvent.click(await screen.findByRole('button', { name: /Root cause report/i }))

        expect(onPick).toHaveBeenCalledWith({
            kind: 'asset',
            assetKind: 'document',
            id: 'document-1',
            label: 'Root cause report',
            paradigmCount: 2,
        })
    })
})
