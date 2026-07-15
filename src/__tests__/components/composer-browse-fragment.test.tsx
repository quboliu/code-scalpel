import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
    Composer,
    type ComposerCommand,
    type ComposerReference,
    type ComposerRegistry,
} from '@/components/composer'

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => ({
            'composer.browseAll': 'Browse all',
            'composer.reference.empty': 'No references',
            'composer.loading': 'Loading',
            'composer.command.empty': 'No commands',
            'composer.paradigmPicker.title': 'Choose references',
            'composer.paradigmPicker.search': 'Search references',
            'composer.paradigmPicker.close': 'Close picker',
            'composer.paradigmPicker.emptyParadigms': 'No paradigms',
            'composer.paradigmPicker.emptyAssets': 'No assets',
        } as Record<string, string>)[key] ?? key,
    }),
}))

const referenceKinds: ComposerRegistry['referenceKinds'] = [
    {
        kind: 'paradigm',
        label: 'Paradigm',
        browseLabel: 'Paradigms',
        section: { key: 'p', label: 'Paradigms you own' },
        fetch: async () => ({ items: [] }),
    },
    {
        kind: 'asset',
        label: 'Asset',
        browseLabel: 'Assets',
        section: { key: 'a', label: 'Linked assets' },
        fetch: async () => ({ items: [] }),
    },
]

const registry: ComposerRegistry = {
    referenceKinds,
    referenceBrowser: { referenceKinds },
    commands: [],
}

function Harness() {
    const [value, setValue] = useState('')
    const [references, setReferences] = useState<ComposerReference[]>([])
    const [command, setCommand] = useState<ComposerCommand | null>(null)
    return (
        <Composer
            registry={registry}
            value={value}
            references={references}
            command={command}
            onChange={setValue}
            onReferencesChange={setReferences}
            onCommandChange={setCommand}
            onSubmit={vi.fn()}
            placeholder="Compose"
        />
    )
}

describe('Composer BrowseAll trigger handoff', () => {
    it('removes the @ fragment, focuses modal search, then restores the textarea on close', async () => {
        render(<Harness />)
        const textarea = screen.getByPlaceholderText('Compose')
        fireEvent.change(textarea, { target: { value: '@linked', selectionStart: 7 } })
        fireEvent.mouseDown(screen.getByRole('button', { name: 'Browse all' }))

        expect((textarea as HTMLTextAreaElement).value).toBe('')
        const search = screen.getByPlaceholderText('Search references')
        expect(document.activeElement).toBe(search)

        fireEvent.click(screen.getByRole('button', { name: 'Close picker' }))
        await waitFor(() => expect(document.activeElement).toBe(textarea))
    })
})
