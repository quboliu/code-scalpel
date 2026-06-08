import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCommands } from '@/components/composer/useCommands'
import type { ComposerCommand, ComposerRegistry } from '@/components/composer'
import { api } from '@/lib/api'

vi.mock('@/lib/api', () => ({
    api: {
        composer: {
            skillCommands: vi.fn(),
        },
    },
}))

const translate = (key: string) => key

function Probe({
    registry,
    query,
    command,
}: {
    registry: ComposerRegistry
    query: string | null
    command: ComposerCommand | null
}) {
    const result = useCommands({ registry, query, command, translate })
    return (
        <pre data-testid="state">
            {JSON.stringify({
                loading: result.loading,
                label: result.commandLabel,
                rows: result.commandRows.map((row) => ({
                    key: row.key,
                    name: row.name,
                    description: row.description,
                    groupKey: row.groupKey,
                    groupLabel: row.groupLabel,
                    source: row.source,
                })),
            })}
        </pre>
    )
}

function state() {
    return JSON.parse(screen.getByTestId('state').textContent || '{}')
}

describe('useCommands', () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it('fetches skill commands and builds grouped command rows', async () => {
        vi.mocked(api.composer.skillCommands).mockResolvedValue({
            skills: [
                {
                    slug: 'summarize',
                    name: 'Summarize',
                    description: 'Summarise document',
                    category: 'analysis',
                    target_type: 'document',
                },
            ],
        } as any)
        const registry: ComposerRegistry = {
            referenceKinds: [],
            commands: [{ builtin: 'clear', name: 'clear', description: 'Clear chat' }],
            skillCommandQuery: { targetType: 'document', engine: 'markdown' },
        }

        render(<Probe registry={registry} query="" command={{ skillSlug: 'summarize' }} />)

        await waitFor(() => {
            expect(state().label).toBe('summarize')
        })
        expect(api.composer.skillCommands).toHaveBeenCalledWith({
            target_type: 'document',
            engine: 'markdown',
            scope: 'available',
        })
        expect(state().rows).toEqual([
            {
                key: 'builtin:clear',
                name: 'clear',
                description: 'Clear chat',
                groupKey: 'builtin',
                groupLabel: 'composer.command.group.builtin',
                source: 'builtin',
            },
            {
                key: 'skill:summarize',
                name: 'summarize',
                description: 'Summarise document',
                groupKey: 'analysis',
                groupLabel: 'composer.command.group.analysis',
                source: 'skill',
            },
        ])
        expect(state().loading).toBe(false)
    })

    it('keeps rows closed without slash query while resolving armed builtin labels', async () => {
        vi.mocked(api.composer.skillCommands).mockResolvedValue({ skills: [] } as any)
        const registry: ComposerRegistry = {
            referenceKinds: [],
            commands: [{ builtin: 'clear', name: 'clear' }],
            skillCommandQuery: { targetType: 'document' },
        }

        render(<Probe registry={registry} query={null} command={{ builtin: 'clear' }} />)

        await waitFor(() => {
            expect(state().loading).toBe(false)
        })
        expect(state().label).toBe('clear')
        expect(state().rows).toEqual([])
    })

    it('falls back to empty rows when skill command fetch fails', async () => {
        vi.mocked(api.composer.skillCommands).mockRejectedValue(new Error('network down'))
        const registry: ComposerRegistry = {
            referenceKinds: [],
            commands: [],
            skillCommandQuery: { targetType: 'document' },
        }

        render(<Probe registry={registry} query="" command={{ skillSlug: 'missing' }} />)

        await waitFor(() => {
            expect(state().loading).toBe(false)
        })
        expect(state().label).toBe('missing')
        expect(state().rows).toEqual([])
    })
})
