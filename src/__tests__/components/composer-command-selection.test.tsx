import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
    builtinIdFromCommandRow,
    findBuiltinCommandConfig,
    skillSlugFromCommandRow,
    useCommandSelection,
    type CommandConfig,
    type ComposerCommand,
} from '@/components/composer'
import type { CommandRow } from '@/components/composer/commandGroups'

const builtinRow: CommandRow = {
    key: 'builtin:clear',
    name: 'clear',
    description: 'Clear current turn',
    source: 'builtin',
    groupKey: 'builtin',
    groupLabel: 'Built in',
}

const skillRow: CommandRow = {
    key: 'skill:auto_tag',
    name: 'auto_tag',
    description: 'Tag the document',
    source: 'skill',
    groupKey: 'analysis',
    groupLabel: 'Analysis',
}

function Probe({
    commandRows,
    commands,
    onCommandChange,
    onAfterSelect,
}: {
    commandRows: CommandRow[]
    commands: CommandConfig[]
    onCommandChange: (next: ComposerCommand | null) => void
    onAfterSelect?: () => void
}) {
    const { selectCommandRow } = useCommandSelection({
        commandRows,
        commands,
        onCommandChange,
        onAfterSelect,
    })

    return (
        <>
            <button type="button" onClick={() => selectCommandRow(0)}>
                select first
            </button>
            <button type="button" onClick={() => selectCommandRow(9)}>
                select missing
            </button>
        </>
    )
}

describe('composer command selection', () => {
    it('extracts command identities from command rows', () => {
        expect(builtinIdFromCommandRow(builtinRow)).toBe('clear')
        expect(skillSlugFromCommandRow(skillRow)).toBe('auto_tag')
        expect(skillSlugFromCommandRow(builtinRow)).toBeNull()
    })

    it('finds a builtin command config for a builtin command row', () => {
        const commands: CommandConfig[] = [
            { builtin: 'web', name: 'web' },
            { builtin: 'clear', name: 'clear' },
        ]

        expect(findBuiltinCommandConfig(commands, builtinRow)).toEqual({
            builtin: 'clear',
            name: 'clear',
        })
    })

    it('arms skill commands as the next turn command after selection cleanup', () => {
        const events: string[] = []
        const onCommandChange = vi.fn()

        render(
            <Probe
                commandRows={[skillRow]}
                commands={[]}
                onCommandChange={onCommandChange}
                onAfterSelect={() => events.push('after')}
            />,
        )

        fireEvent.click(screen.getByRole('button', { name: 'select first' }))

        expect(events).toEqual(['after'])
        expect(onCommandChange).toHaveBeenCalledWith({ skillSlug: 'auto_tag' })
    })

    it('runs consumed builtin commands without arming a command chip', () => {
        const events: string[] = []
        const run = vi.fn(() => {
            events.push('run')
            return true
        })
        const onCommandChange = vi.fn()

        render(
            <Probe
                commandRows={[builtinRow]}
                commands={[{ builtin: 'clear', name: 'clear', run }]}
                onCommandChange={onCommandChange}
                onAfterSelect={() => events.push('after')}
            />,
        )

        fireEvent.click(screen.getByRole('button', { name: 'select first' }))

        expect(events).toEqual(['after', 'run'])
        expect(run).toHaveBeenCalledTimes(1)
        expect(onCommandChange).not.toHaveBeenCalled()
    })

    it('arms unconsumed builtin commands as builtin command chips', () => {
        const events: string[] = []
        const run = vi.fn(() => {
            events.push('run')
            return false
        })
        const onCommandChange = vi.fn()

        render(
            <Probe
                commandRows={[builtinRow]}
                commands={[{ builtin: 'clear', name: 'clear', run }]}
                onCommandChange={onCommandChange}
                onAfterSelect={() => events.push('after')}
            />,
        )

        fireEvent.click(screen.getByRole('button', { name: 'select first' }))

        expect(events).toEqual(['after', 'run'])
        expect(onCommandChange).toHaveBeenCalledWith({ builtin: 'clear' })
    })

    it('ignores missing command indexes', () => {
        const onCommandChange = vi.fn()
        const onAfterSelect = vi.fn()

        render(
            <Probe
                commandRows={[]}
                commands={[]}
                onCommandChange={onCommandChange}
                onAfterSelect={onAfterSelect}
            />,
        )

        fireEvent.click(screen.getByRole('button', { name: 'select missing' }))

        expect(onAfterSelect).not.toHaveBeenCalled()
        expect(onCommandChange).not.toHaveBeenCalled()
    })
})
